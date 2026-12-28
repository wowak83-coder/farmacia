// Novità della 1.0.5 non coperte da altri test: farmaco nuovo dalla terapia (PR 109), lista per la farmacia
// salvata (PR 111), profilo Animale (PR 118) e foto del profilo (PR 126).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, leggi, elenco, aggiungiFarmaco } from './aiuti.mjs';

const FOTO = path.join(path.dirname(fileURLToPath(import.meta.url)), 'scenari/file/foto.png');
const profilo = page => leggi(`users/${page.uid}/profili/${page.profilo}`);
// Aspetta che il documento del profilo soddisfi la condizione (i salvataggi arrivano dopo qualche istante).
async function aspettaProfilo(page, cond, msg) {
  for (let i = 0; i < 40; i++) {
    const d = await profilo(page);
    if (cond(d.fields || {})) return d.fields;
    await page.waitForTimeout(500);
  }
  throw new Error(msg);
}

test('[TER-32] "Inserisci un nuovo farmaco" dalla terapia torna alla terapia con il farmaco scelto', async ({ utente: page }) => {
  // Con l'armadietto vuoto "Nuova terapia" manda prima ad aggiungere un farmaco: ne serve già uno.
  await aggiungiFarmaco(page, 'Farmaco già presente');
  await page.evaluate(() => { showPage('Terapie'); apriNuovaTerapia(); });
  await page.click('#tNuovoFarmaco');
  await expect(page.locator('#modalTerapia')).toBeHidden();
  await page.evaluate(() => inserisciAMano());
  await page.fill('#mNome', 'Farmaco dalla terapia');
  await page.fill('#mQuantita', '10');
  await page.evaluate(() => salvaMedicinale());
  await expect(page.locator('#modalMed')).toBeHidden();
  await expect(page.locator('#modalTerapia')).toBeVisible();
  await expect(page.locator('#tMedDetails')).toContainText('Farmaco dalla terapia');
});

test('[CNT-20] la lista per la farmacia resta salvata, × toglie una voce', async ({ utente: page }) => {
  await page.evaluate(() => apriListaSpesa());
  for (const v of ['Garze sterili', 'Sciroppo per la tosse']) {
    await page.fill('#listaAltro', v);
    await page.evaluate(() => aggiungiAllaLista());
  }
  await aspettaProfilo(page, f => f.listaFarmacia?.mapValue?.fields?.voci?.arrayValue?.values?.length === 2, 'Lista non salvata nel profilo');
  await page.reload(); await page.waitForTimeout(2000);
  await page.evaluate(() => apriListaSpesa());
  await expect(page.locator('#listaVoci')).toContainText('Garze sterili');
  await expect(page.locator('#listaVoci')).toContainText('Sciroppo per la tosse');
  await page.evaluate(() => togliDallaLista(0));
  await aspettaProfilo(page, f => f.listaFarmacia?.mapValue?.fields?.voci?.arrayValue?.values?.length === 1, 'La voce tolta è rimasta nella lista salvata');
  await expect(page.locator('#listaVoci')).not.toContainText('Garze sterili');
});

test('[PRO-09] profilo nuovo di tipo Animale', async ({ utente: page }) => {
  await page.evaluate(() => apriProfilo(null));
  await page.click('#pTipoAnimale');
  await page.fill('#pNome', 'Fido');
  await page.evaluate(() => salvaProfiloNuovo());
  await expect(page.locator('#modalNuovoProfilo')).toBeHidden({ timeout: 60_000 });
  let fido;
  for (let i = 0; i < 40 && !fido; i++) {
    fido = (await elenco(`users/${page.uid}/profili`)).find(p => p.campi.nome?.stringValue === 'Fido');
    if (!fido) await page.waitForTimeout(500);
  }
  expect(fido?.campi.tipo?.stringValue).toBe('animale');
});

test('[PRO-10] foto del profilo: si aggiunge, resta dopo il ricaricamento, si toglie', async ({ utente: page }) => {
  await page.evaluate(id => apriProfilo(id), page.profilo);
  await page.setInputFiles('#pFotoFile', FOTO);
  await expect(page.locator('#pFotoTogli')).toBeVisible();
  await page.evaluate(() => salvaProfiloNuovo());
  await expect(page.locator('#modalNuovoProfilo')).toBeHidden({ timeout: 30_000 });
  const f = await aspettaProfilo(page, f => f.foto?.stringValue, 'Foto non salvata nel profilo');
  expect(f.foto.stringValue).toMatch(/^data:image\/jpeg;base64,/);
  expect(f.foto.stringValue.length).toBeLessThanOrEqual(60000);
  await page.reload(); await page.waitForTimeout(2000);
  await page.evaluate(id => apriProfilo(id), page.profilo);
  await expect(page.locator('#pFotoAnteprima img')).toHaveCount(1);
  await page.click('#pFotoTogli');
  await page.evaluate(() => salvaProfiloNuovo());
  await aspettaProfilo(page, f => !f.foto, 'La foto tolta è rimasta nel profilo');
});
