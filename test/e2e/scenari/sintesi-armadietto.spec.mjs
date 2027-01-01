// Sintesi in cima all'Armadietto: riquadri che filtrano l'elenco, riga calma quando è tutto in ordine.
import { test, expect } from '../aiuti.mjs';
import { aggiungiFarmaco } from '../aiuti.mjs';

const apri = page => page.evaluate(() => showPage('Armadietto'));
const riquadro = (page, f) => page.locator(`#armSintesi .t[data-f="${f}"]`);

test('[ARS-01] armadietto vuoto: nessuna sintesi', async ({ utente: page }) => {
  await apri(page);
  await expect(page.locator('#armSintesi')).toBeHidden();
  await expect(page.locator('#armFilters')).toBeHidden();
});

test('[ARS-02] tutto in ordine: una riga calma, senza riquadri', async ({ utente: page }) => {
  await aggiungiFarmaco(page, 'Collirio prova', { scadenza: '2030-06' });
  await apri(page);
  await expect(page.locator('#sintesiCalma')).toContainText('Tutto in ordine');
  await expect(page.locator('#sintesiCalma')).toContainText('1 farmaco');
  await expect(page.locator('#armSintesi .t')).toHaveCount(0);
});

test('[ARS-03] i riquadri contano e filtrano, un secondo tocco torna a tutto', async ({ utente: page }) => {
  await aggiungiFarmaco(page, 'Scaduto prova', { scadenza: '2024-01' });
  await aggiungiFarmaco(page, 'Buono prova', { scadenza: '2030-06' });
  await apri(page);
  await expect(riquadro(page, 'tutti').locator('.n')).toHaveText('2');
  await expect(riquadro(page, 'exp').locator('.n')).toHaveText('1');
  await expect(riquadro(page, 'exp')).toHaveClass(/\bd\b/);
  await expect(riquadro(page, 'warn')).toHaveClass(/zero/);
  await riquadro(page, 'exp').click();
  await expect(riquadro(page, 'exp')).toHaveClass(/active/);
  await expect(page.locator('#armSintesi')).toContainText('Tocca di nuovo per vedere tutto');
  await expect(page.locator('#listaMedicinali')).toContainText('Scaduto prova');
  await expect(page.locator('#listaMedicinali')).not.toContainText('Buono prova');
  await riquadro(page, 'exp').click();
  await expect(riquadro(page, 'tutti')).toHaveClass(/active/);
  await expect(page.locator('#listaMedicinali')).toContainText('Buono prova');
});
