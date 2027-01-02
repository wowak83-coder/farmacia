// F-06: tema chiaro / scuro, per dispositivo (localStorage farm_tema).
import { test, expect } from './aiuti.mjs';

test('[ACT-26] tema scuro e chiaro da Account', async ({ utente: page }) => {
  const sfondo = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.evaluate(() => openModal('modalImpostazioni'));
  await page.click('#segTema button[data-tema="scuro"]');
  expect(await page.evaluate(() => [document.documentElement.dataset.tema, localStorage.getItem('farm_tema')])).toEqual(['scuro', 'scuro']);
  expect(await sfondo()).toBe('rgb(16, 25, 24)');
  // Resta scuro dopo aver ricaricato la pagina (lo applica lo script in testa, prima di disegnare).
  await page.reload(); await page.waitForTimeout(1500);
  expect(await page.evaluate(() => document.documentElement.dataset.tema)).toBe('scuro');
  await page.evaluate(() => scegliTema('chiaro'));
  expect(await sfondo()).toBe('rgb(244, 245, 240)');
  // Automatico segue il sistema.
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.evaluate(() => scegliTema('auto'));
  expect(await page.evaluate(() => [document.documentElement.dataset.tema, localStorage.getItem('farm_tema')])).toEqual(['scuro', null]);
  await page.emulateMedia({ colorScheme: 'light' }); await page.waitForTimeout(200);
  expect(await page.evaluate(() => document.documentElement.dataset.tema)).toBe('chiaro');
});
