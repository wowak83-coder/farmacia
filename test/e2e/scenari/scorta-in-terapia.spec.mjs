// Nella terapia aperta, sotto ogni farmaco, la scorta rimasta e i giorni che copre.
import { test, expect } from '../aiuti.mjs';
import { aggiungiFarmaco, nuovaTerapia } from '../aiuti.mjs';

test('[TSC-01] la terapia aperta mostra la scorta del farmaco', async ({ utente: page }) => {
  const med = await aggiungiFarmaco(page, 'Pastiglia scorta', { quantita: 20, scadenza: '2030-06' });
  await nuovaTerapia(page, 'Terapia scorta', med);
  await page.evaluate(() => showPage('Terapie'));
  const card = page.locator('.therapy-card', { hasText: 'Terapia scorta' });
  await card.locator('.therapy-header').click();
  await expect(card.locator('.t-scorta')).toHaveText(/^Scorta: (19|20) \S+, circa (19|20) giorni$/);
});

test('[TSC-02] farmaco quasi finito: etichetta come nell\'Armadietto', async ({ utente: page }) => {
  const med = await aggiungiFarmaco(page, 'Pastiglia finisce', { quantita: 2, scadenza: '2030-06' });
  await nuovaTerapia(page, 'Terapia finisce', med);
  await page.evaluate(() => showPage('Terapie'));
  const card = page.locator('.therapy-card', { hasText: 'Terapia finisce' });
  await card.locator('.therapy-header').click();
  await expect(card.locator('.t-scorta .pill')).toBeVisible();
});
