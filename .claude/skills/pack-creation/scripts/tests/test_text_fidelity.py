"""Tests for the book-text fidelity tools, on invented text only.

Run from the repo root:
  py -E -m unittest discover -s .claude/skills/pack-creation/scripts/tests
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from text_fidelity import audit, is_verbatim, norm, strip_page_numbers  # noqa: E402

BOOK = norm("The Lantern Warden may kin­ dle a ward light once per day. It lasts until dawn. "
            "Bog lurkers fear it: they flee on sight. A warden who breaks the oath loses the light for a moon.")


class PageNumbers(unittest.TestCase):
    def test_a_page_number_at_the_bottom_edge_is_dropped(self):
        lines = ["Bog lurker", "It waits.", "", "42"]
        self.assertEqual(strip_page_numbers(lines, 44), ["Bog lurker", "It waits.", ""])

    def test_a_number_in_the_middle_of_a_page_is_table_data_and_stays(self):
        lines = ["Head", "a", "b", "c", "6", "d", "e", "f", "tail"]
        self.assertIn("6", strip_page_numbers(lines, 6))

    def test_a_number_at_the_edge_far_from_the_page_number_stays(self):
        lines = ["Rounds", "text", "more", "6"]
        self.assertEqual(strip_page_numbers(lines, 120), lines)


class Verbatim(unittest.TestCase):
    def test_soft_hyphens_and_curly_quotes_do_not_count_as_changes(self):
        self.assertTrue(is_verbatim("The Lantern Warden may kindle a ward light once per day.", BOOK))

    def test_a_link_and_a_bold_mark_read_as_their_words(self):
        self.assertTrue(is_verbatim("The [[mark:bu|[[npc:hamo|Lantern Warden]]]] may [[mark:i|kindle]] a "
                                    "[[spell:ward-light|ward light]] once per day.", BOOK))
        self.assertFalse(is_verbatim("The [[mark:b|Marsh Warden]] may kindle a ward light once per day.", BOOK))

    def test_a_reworded_rule_is_not_the_book_s_words(self):
        self.assertFalse(is_verbatim("Once a day the warden can make a ward light that lasts all night.", BOOK))

    def test_a_passage_joined_from_two_places_counts_when_every_sentence_is_in_the_book(self):
        self.assertTrue(is_verbatim("It lasts until dawn. A warden who breaks the oath loses the light for a moon.", BOOK))

    def test_one_invented_sentence_in_a_joined_passage_fails_it(self):
        self.assertFalse(is_verbatim("It lasts until dawn. The light also heals the warden.", BOOK))


class Audit(unittest.TestCase):
    def test_app_text_is_skipped_and_rules_text_is_counted(self):
        pack = {"classes": [{"id": "lantern-warden",
                             "blurb": "A keeper of lights who scares off things in the bog at night.",
                             "abilities": [{"name": "Ward light",
                                            "notes": "The Lantern Warden may kindle a ward light once per day."},
                                           {"name": "Oath",
                                            "notes": "Break the oath and you lose the light for about a month."}]}]}
        stats, misses = audit(pack, BOOK)
        self.assertEqual(sum(s[0] for s in stats.values()), 1)
        self.assertEqual([p for p, _ in misses], ["classes.0.abilities.1.notes"])

    def test_lookup_table_cells_are_checked_and_numbers_only_cells_are_not(self):
        pack = {"tables": [{"id": "ward-costs", "kind": "lookup", "columns": ["Light", "Cost"],
                            "rows": [{"key": "Ward light", "values": ["lasts until dawn", "10"]},
                                     {"key": "Moon lamp", "values": ["burns all week", "25"]}]}]}
        stats, misses = audit(pack, BOOK)
        self.assertEqual(sorted(p for p, _ in misses),
                         ["tables.0.columns.1", "tables.0.rows.1.key", "tables.0.rows.1.values.0"])

    def test_rules_text_under_any_key_is_checked(self):
        pack = {"rulesSets": [{"saveRule": "Roll a die and hope the bog lurker looks away from you tonight."}]}
        self.assertEqual(len(audit(pack, BOOK)[1]), 1)


class PlaceBookText(unittest.TestCase):
    MARKED, PLAIN = "locations.gm.text (marked)", "locations.gm.text (no mark)"

    def place(self, *blocks):
        return {"locations": [{"id": "mf-1", "gm": {"text": {"blocks": list(blocks)}}}]}

    def test_marked_and_unmarked_blocks_are_counted_apart_one_a_block(self):
        # A block with a mark counts once under "marked", whatever its length and however many strings it holds; one
        # without counts under "no mark"; the source line and a table named by its id count nowhere.
        stats, misses = audit(self.place(
            {"id": "mf-ward", "lead": "Ward light", "text": "It lasts until dawn."},
            {"box": [{"p": "Bog lurkers fear it."}, {"statLine": "they flee on sight", "statBlockId": "mf-lurker"}],
             "title": "Bog lurkers", "tap": {"fight": ["mf-lurker"]}},
            {"p": "A warden who breaks the oath loses the light for a moon."},
            {"tableRef": "mf-omens"}, {"source": "p. 4"}), BOOK)
        self.assertEqual(dict(stats), {self.MARKED: [2, 0], self.PLAIN: [1, 0]})
        self.assertEqual(misses, [])

    def test_a_reworded_marked_block_is_a_miss_with_the_path_of_its_words(self):
        # One reworded string, inside a box or a list too, makes its block a miss and is listed by its path.
        stats, misses = audit(self.place(
            {"id": "mf-a", "list": ["It lasts until dawn.", "It hums."]},
            {"box": [{"p": "The lurkers run away."}], "tap": {"npc": "mf-npc"}}), BOOK)
        self.assertEqual(dict(stats), {self.MARKED: [0, 2]})
        self.assertEqual([p for p, _ in misses], ["locations.0.gm.text.blocks.0.list.1",
                                                  "locations.0.gm.text.blocks.1.box.0.p"])

    def test_a_picture_in_the_text_counts_nowhere(self):
        # A picture block holds an image's id, not the book's words (07 §2, A picture in a place's text).
        stats, misses = audit(self.place({"p": "Bog lurkers fear it."}, {"picture": "mf-art-lurker"}), BOOK)
        self.assertEqual(dict(stats), {self.PLAIN: [1, 0]})
        self.assertEqual(misses, [])

    def test_a_link_is_read_as_its_label(self):
        # The book prints a link's label, never its mark.
        stats, _ = audit(self.place({"id": "mf-a", "p": "[[statBlock:mf-lurker|Bog lurkers]] fear it."}), BOOK)
        self.assertEqual(stats[self.MARKED], [1, 0])

    def test_book_text_in_plain_words_counts_as_one_block_with_no_mark(self):
        # An old place's gm.text is a plain string; a place with none counts nowhere.
        stats, _ = audit({"locations": [{"id": "a", "gm": {"text": "It lasts until dawn."}}, {"id": "b"}]}, BOOK)
        self.assertEqual(dict(stats), {self.PLAIN: [1, 0]})


if __name__ == "__main__":
    unittest.main()
