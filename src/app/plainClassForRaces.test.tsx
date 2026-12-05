// @vitest-environment jsdom
// A plain class and kindred-only lists (cl-6, creation loop; spec creation-loop, seam 2), on a copy of the invented
// fixture pack scripts/fixtures/m5b-creation.fixture.json (the file itself isn't touched). Every name is invented.
// In the "Calling as kindred" path (the class is the race) a plain class has no kindred, so nothing limited to some
// kindreds by `forRaces` is offered to it: no kindred matches none. A kindred-class (the Mire Stalker, bound to bog
// folk) is offered what bog folk's `forRaces` names, as today.
//   A sheet field limited by `forRaces` on Who they are.
//   A trait-list step whose field is limited by `forRaces`.
//   Gear's kindred tables: a trinket table bound to bog folk by `forRaces`.
//   The first spells step: a roll a kindred grants.
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fixture from "../../scripts/fixtures/m5b-creation.fixture.json?raw";
import { forgetFileLinks } from "../core/files.ts";
import { createFakeDb, type FakeWorld } from "../testing/fakeDb.ts";
import { Root } from "./App.tsx";
import { forgetCampaignSetting } from "./campaignSetting.ts";

vi.mock("./services.ts", async () => {
  const { createAppRegistry } = await import("./commandRegistry.ts");
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  cleanup();
});

type LayoutField = {
  key: string;
  label: string;
  type: string;
  group?: string;
  fill?: string;
  choices?: string[];
  forRaces?: string[];
  from?: string;
};
const pack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
const template = pack.fieldTemplates![0]!;

/** A field for bog folk only, asked on Who they are. */
const MARK: LayoutField = {
  key: "reedMark",
  label: "Reed mark",
  type: "text",
  group: "Who they are",
  forRaces: ["bog-folk"],
};
/** The layout: the birth omen (a trait list's field) for bog folk only, and the reed mark. */
const layoutFields = [
  ...(template.fields as LayoutField[]).map((f) =>
    f.key === "omen" ? { ...f, forRaces: ["bog-folk"] } : f,
  ),
  MARK,
];
/** A trinket table bound to bog folk (G-203). */
const BOG_TRINKETS = {
  id: "bog-trinkets",
  name: "Bog folk trinkets",
  die: "d4",
  gmOnly: false,
  uses: ["creation.trinket"],
  forRaces: ["bog-folk"],
  rows: [1, 2, 3, 4].map((n) => ({
    min: n,
    max: n,
    result: `A bog keepsake ${n}`,
  })),
};
/** Bog folk grant a roll on First charms (cs-2). */
const BOG_GRANTS = {
  firstSpells: { rollTable: "first-charms", note: "A charm the bog folk hum." },
};

/** The patched setting on a campaign with the birth omens on; the creation path is the player's choice. */
function fenWorld() {
  const gm = world.addPerson("priya@lantern.example", "Priya");
  const me = world.addPerson("wren@lantern.example", "Sam");
  const campaign = world.addCampaign("The Ash Barrows", gm);
  world.addMember(campaign, me, "player");
  world.tables.packs.push({
    id: "pack-fen",
    owner_user_id: gm,
    campaign_id: null,
    name: "Fen sample",
    version: "0.1",
    kind: "setting",
    format_version: 2,
    source: "",
    notes: "",
    updated_at: "2026-10-18T12:00:00Z",
    extra_meta: { shortName: "Fen sample" },
  });
  const entry = (kind: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({
      id: `entry-${kind}-${String(data.id)}`,
      pack_id: "pack-fen",
      kind,
      pack_entry_id: String(data.id),
      name: String(data.name ?? data.id),
      data,
    });
  for (const r of pack.rulesSets!) entry("rulesSet", r);
  for (const r of pack.races!)
    entry("race", r.id === "bog-folk" ? { ...r, ...BOG_GRANTS } : r);
  for (const c of pack.classes!) entry("class", c);
  for (const o of pack.options!) entry("option", o);
  for (const s of pack.spells!) entry("spell", s);
  for (const l of pack.spellLists!) entry("spellList", l);
  for (const t of [...pack.tables!, BOG_TRINKETS]) entry("table", t);
  for (const i of pack.items!) entry("item", i);
  for (const k of pack.startingKits!) entry("startingKit", k);
  for (const l of pack.traitLists!) entry("traitList", l);
  entry("fieldTemplate", { ...template, fields: layoutFields });
  world.tables.campaign_packs.push({
    id: "link-fen",
    campaign_id: campaign,
    pack_id: "pack-fen",
    pack_name: "Fen sample",
    option_choices: { "fen-omens": "on" },
    overrides: {},
    priority: 1,
  });
  const asked = layoutFields.filter(
    (f) => !["background", "languages", "hp", "alignment"].includes(f.key),
  );
  asked.forEach((f, order) =>
    world.tables.field_definitions.push({
      id: `field-${f.key}`,
      campaign_id: campaign,
      applies_to: "pc",
      key: f.key,
      label: f.label,
      type: f.type,
      choices: f.choices ?? [],
      field_group: f.group ?? "",
      sort_order: order,
      show_on_card: false,
      hidden: false,
      fill: f.fill ?? null,
      required: false,
      from_list: f.key === "omen" ? "fen-omens" : null,
      created_at: "2026-10-18T12:00:00Z",
    }),
  );
  world.signInAs(me);
}

function openApp(): User {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  return user;
}

const next = (user: User) =>
  user.click(screen.getByRole("button", { name: "Next" }));
const pick = (user: User, name: string) =>
  user.click(screen.getByRole("checkbox", { name: `Pick ${name}` }));
const heading = () =>
  screen.getByRole("heading", { level: 1 }).textContent ?? "";

/** On the "Calling as kindred" path, picks the class and names the character, then records each step to the review (its heading and its words). */
async function stepsToReview(
  user: User,
  klass: string,
): Promise<{ heading: string; text: string }[]> {
  await user.click(
    await screen.findByRole("button", { name: /The Ash Barrows/ }),
  );
  await user.click(
    await screen.findByRole("button", { name: "Create your character" }),
  );
  await user.click(await screen.findByRole("button", { name: /^Guided/ }));
  await screen.findByRole("heading", { name: "How do you want to build?" });
  await pick(user, "Calling as kindred");
  await next(user);
  await screen.findByRole("heading", { name: /^Scores/ });
  await next(user);
  await screen.findByRole("heading", { name: "Class" });
  await pick(user, klass);
  if (heading() === "Class") await next(user);
  const seen: { heading: string; text: string }[] = [];
  const send = () => screen.queryByRole("button", { name: "Send to the GM" });
  for (let step = 0; step < 15; step++) {
    await waitFor(
      () =>
        expect(
          send() ?? screen.queryByRole("button", { name: "Next" }),
        ).toBeTruthy(),
      { timeout: 5000 },
    );
    if (send()) return seen;
    const now = heading();
    seen.push({ heading: now, text: document.body.textContent ?? "" });
    if (now === "Who they are")
      await user.type(screen.getByLabelText("Name"), "Tam");
    const coin = screen.queryByRole("textbox", { name: "Starting coin" });
    if (coin) {
      await user.clear(coin);
      await user.type(coin, "10");
    }
    const decideLater = screen.queryByRole("button", { name: "Decide later" });
    if (decideLater) await user.click(decideLater);
    else await next(user);
    await waitFor(
      () => expect(send() !== null || heading() !== now).toBe(true),
      { timeout: 5000 },
    );
  }
  throw new Error(
    `The review not reached: ${seen.map((s) => s.heading).join(" > ")}`,
  );
}

const on = (seen: { heading: string; text: string }[], name: string) =>
  seen.find((s) => s.heading === name);

describe('A plain class on the "Calling as kindred" path gets no kindred-only lists (cl-6)', () => {
  // Purpose: a sheet field limited to bog folk by `forRaces` is not asked of a Lantern Warden, who has no kindred.
  it.fails(
    "Who they are does not ask a plain class the bog folk’s field",
    async () => {
      fenWorld();
      const user = openApp();
      const seen = await stepsToReview(user, "Lantern Warden");
      expect(on(seen, "Who they are")).toBeTruthy();
      expect(on(seen, "Who they are")!.text).not.toContain("Reed mark");
    },
  );

  // Purpose: a trait list's step (the birth omen) whose field is limited to bog folk is not a step for a plain class.
  it.fails(
    "no birth omen step for a plain class when the omen is for bog folk only",
    async () => {
      fenWorld();
      const user = openApp();
      const seen = await stepsToReview(user, "Lantern Warden");
      expect(seen.map((s) => s.heading)).not.toContain("Birth omens");
      expect(seen.some((s) => s.text.includes("Heron at dawn"))).toBe(false);
    },
  );

  // Purpose: Gear's kindred tables offer a plain class no trinket table bound to bog folk.
  it("Gear offers a plain class no trinket table bound to bog folk", async () => {
    fenWorld();
    const user = openApp();
    const seen = await stepsToReview(user, "Lantern Warden");
    expect(on(seen, "Gear")!.text).not.toContain("Trinket");
  });

  // Purpose: the first spells step gives a plain caster no roll its kindred would grant (bog folk's First charms).
  it('a plain Reed Witch gets no "From your kindred" roll on the first spells step', async () => {
    fenWorld();
    const user = openApp();
    const seen = await stepsToReview(user, "Reed Witch");
    expect(seen.some((s) => s.text.includes("From your kindred"))).toBe(false);
    expect(seen.some((s) => s.text.includes("First charms"))).toBe(false);
  });
});

describe("A kindred-class keeps the lists its kindred’s `forRaces` names (cl-6, story 43)", () => {
  // Purpose: the Mire Stalker, bound to bog folk, is asked the bog folk’s field, rolls the birth omen and is offered the bog folk’s trinkets.
  it("the Mire Stalker is asked the reed mark, gets the birth omen step and the bog folk trinkets", async () => {
    fenWorld();
    const user = openApp();
    const seen = await stepsToReview(user, "Mire Stalker");
    expect(on(seen, "Who they are")!.text).toContain("Reed mark");
    expect(seen.some((s) => s.text.includes("Heron at dawn"))).toBe(true);
    expect(on(seen, "Gear")!.text).toContain(
      "TrinketOptional, from Fen sample",
    );
  });
});
