import {expect, test} from '@playwright/test';

test.beforeEach(async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-11-29T12:00:00+09:00'));
  await page.goto('./');
  await page.evaluate(async () => {
    const {blankState, newSet, uid} = await import('./core.js');
    const state = blankState();
    state.workouts['2026-11-29'] = {
      title:'筋トレ', note:'',
      exercises:[{id:uid(), exerciseId:'barbell-bench', note:'', sets:[newSet(), newSet(25, 8)]}],
    };
    localStorage.setItem('repnote:mode', 'real');
    localStorage.setItem('repnote:v1:real', JSON.stringify(state));
  });
  await page.reload();
});

const savedSets = page => page.evaluate(() =>
  JSON.parse(localStorage.getItem('repnote:v1:real')).workouts['2026-11-29'].exercises[0].sets
    .map(({kg,reps,completed}) => ({kg,reps,completed})));

test('a set at its default zero weight can be completed as bodyweight and survives a unit change and reload', async ({page}) => {
  const first = page.locator('.set-row').first();
  await first.getByLabel('ベンチプレス セット1の回数').selectOption('12');
  await first.getByRole('button', {name:'ベンチプレス セット1を完了にする'}).click();
  await expect(first.getByRole('button', {name:'ベンチプレス セット1を未完了にする'})).toHaveAttribute('aria-pressed', 'true');

  const units = page.getByRole('group', {name:'ベンチプレスの重量表示単位'});
  await units.getByRole('button', {name:'lbs'}).click();
  await expect(units.getByRole('button', {name:'lbs'})).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(units.getByRole('button', {name:'lbs'})).toHaveAttribute('aria-pressed', 'true');
  await expect(first.getByLabel('ベンチプレス セット1の重量（lbs）').locator('option:checked')).toContainText('自重');
  await page.getByRole('button', {name:'ベンチプレス セット2を完了にする'}).click();
  await expect.poll(() => savedSets(page)).toEqual([
    {kg:0, reps:12, completed:true}, {kg:25, reps:8, completed:true},
  ]);
  const secondWeight=page.getByLabel('ベンチプレス セット2の重量（lbs）');
  await secondWeight.selectOption({label:'自重'});
  await expect.poll(() => savedSets(page)).toEqual([
    {kg:0, reps:12, completed:true}, {kg:0, reps:8, completed:true},
  ]);
});

test('a weighted set can be corrected to completed bodyweight from the details editor', async ({page}) => {
  await page.getByRole('button', {name:'ベンチプレス セット2の詳細を編集'}).click();
  const editor = page.getByRole('dialog', {name:'セットを訂正する'});
  await editor.getByLabel('重量の単位').selectOption('lbs');
  await editor.locator('input[name="kg"]').fill('0');
  await editor.getByLabel('回数', {exact:true}).fill('15');
  await editor.getByLabel('完了したセット').check();
  await editor.getByRole('button', {name:'訂正して保存'}).click();
  await expect(editor).toBeHidden();
  await page.reload();
  await expect(page.getByRole('button', {name:'ベンチプレス セット2を未完了にする'})).toHaveAttribute('aria-pressed', 'true');
  expect(await savedSets(page)).toEqual([
    {kg:0, reps:10, completed:false}, {kg:0, reps:15, completed:true},
  ]);
});
