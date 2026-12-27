// Percorsi di base, validi con qualsiasi struttura delle schede.
// Il codice tra parentesi quadre è quello del test plan (foglio Google "Cerottino - test plan").
import { test, expect, aggiungiFarmaco, nuovaTerapia, elenco } from './aiuti.mjs';

test('[GUI-01] primo accesso: consenso e guida breve di 6 passi sul web', async ({ utente: page }) => {
  expect(page.guida).toMatch(/^1 di 6$/);
  await expect(page.locator('#modalGuida')).toBeHidden();
});

test('[ARM-01] aggiungere un farmaco a mano', async ({ utente: page }) => {
  await aggiungiFarmaco(page, 'Farmaco di prova', { quantita: 12 });
  await page.evaluate(() => showPage('Armadietto'));
  await expect(page.locator('#listaMedicinali')).toContainText('Farmaco di prova');
  const med = await elenco(`users/${page.uid}/profili/${page.profilo}/medicinali`);
  expect(med).toHaveLength(1);
});

test('[TER-01] creare una terapia con due orari', async ({ utente: page }) => {
  const id = await aggiungiFarmaco(page, 'Antibiotico prova');
  await nuovaTerapia(page, 'Ciclo prova', id, ['08:00', '20:00']);
  await page.evaluate(() => showPage('Terapie'));
  await expect(page.locator('#listaTerapie')).toContainText('Ciclo prova');
  const ter = await elenco(`users/${page.uid}/profili/${page.profilo}/terapie`);
  expect(ter).toHaveLength(1);
});
