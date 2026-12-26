// The Pack's give in the speed runs (perf-run.mjs, perf-feel.mjs; #1672, page 97, 97-G27): the item, Give in its
// pop-up (#1875; its spoken name says the item), a person in the Give sheet, then Give sends it.

/**
 * On the Pack, opens `item` and its Give sheet and picks the first person: gives the sheet's Give button. Call it
 * before the timed step, which starts at Give's own tap.
 */
export async function readyToGive(page, item) {
  await page.getByRole('button', { name: new RegExp(`^${item}`) }).first().click();
  await page.getByRole('button', { name: `Give ${item}`, exact: true }).click();
  const sheet = page.getByRole('dialog', { name: `Give the ${item}` });
  await sheet.getByRole('radio').first().click();
  return sheet.getByRole('button', { name: 'Give', exact: true });
}
