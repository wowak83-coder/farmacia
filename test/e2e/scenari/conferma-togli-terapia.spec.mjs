// Le "x" dentro la terapia aperta (togli farmaco, togli orario) chiedono conferma prima di cancellare.
import { test, expect } from '../aiuti.mjs';
import { aggiungiFarmaco, nuovaTerapia } from '../aiuti.mjs';

async function apriTerapia(page, nome) {
  await page.evaluate(() => showPage('Terapie'));
  const card = page.locator('.therapy-card', { hasText: nome });
  if (!(await card.getAttribute('class')).includes('open')) await card.locator('.therapy-header').click();
  return card;
}

test('[TCF-01] togliere un orario chiede conferma; "Annulla" lo lascia', async ({ utente: page }) => {
  const med = await aggiungiFarmaco(page, 'Pastiglia orari', { scadenza: '2030-06' });
  await nuovaTerapia(page, 'Terapia orari', med, ['08:00', '20:00']);
  const card = await apriTerapia(page, 'Terapia orari');
  // La conferma risponde "Annulla" e si legge il testo; poi torna quella vera (che la fixture accetta).
  await page.evaluate(() => { window.__conferma = window.confirm; window.confirm = m => { window.__chiesto = m; return false; }; });
  await card.locator('.alarm-chip', { hasText: '20:00' }).locator('button').click();
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => window.__chiesto)).toContain('20:00');
  await expect(card.locator('.alarm-chip', { hasText: '20:00' })).toBeVisible();
  await page.evaluate(() => { window.confirm = window.__conferma; });
  await card.locator('.alarm-chip', { hasText: '20:00' }).locator('button').click();
  await expect(card.locator('.alarm-chip', { hasText: '20:00' })).toHaveCount(0);
});

test('[TCF-02] togliere un farmaco dalla terapia chiede conferma', async ({ utente: page }) => {
  const med = await aggiungiFarmaco(page, 'Pastiglia togli', { scadenza: '2030-06' });
  await nuovaTerapia(page, 'Terapia togli', med);
  const card = await apriTerapia(page, 'Terapia togli');
  await page.evaluate(() => { window.confirm = m => { window.__chiesto = m; return false; }; });
  await card.locator('.t-med-row .btn-x').click();
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => window.__chiesto)).toContain('Pastiglia togli');
  await expect(card.locator('.t-med-row')).toHaveCount(1);
});
