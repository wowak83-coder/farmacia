// Veterinari (F-33): nei Contatti di un animale c'è sempre "Cerca altri veterinari", che apre l'anagrafe FNOVI
// (link, nessun dato copiato). I partner, quando ci sono, restano sopra.
import { test, expect, elenco } from '../aiuti.mjs';

async function profiloAnimale(page) {
  await page.evaluate(() => { apriProfilo(); setTipoProfilo('animale'); setSpecie('Cane'); document.getElementById('pNome').value = 'Fido'; salvaProfiloNuovo(); });
  let id;
  for (let i = 0; i < 40 && !id; i++) {
    id = (await elenco(`users/${page.uid}/profili`)).find(p => p.campi.nome?.stringValue === 'Fido')?.id;
    if (!id) await page.waitForTimeout(500);
  }
  await page.evaluate(id => { switchProfilo(id); showPage('Contatti'); }, id);
  return id;
}
const LINK = 'https://www.struttureveterinarie.it/?q=ricercastruttureavanzata';

test('[VET-02] senza partner: "Cerca un veterinario" con il link all\'anagrafe FNOVI', async ({ utente: page }) => {
  await page.route('**/partner-veterinari.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ partner: [] }) }));
  await page.evaluate(() => { showPage('Contatti'); });
  await expect(page.locator('#pageContatti')).not.toContainText('Cerca un veterinario');   // profilo persona: niente
  await profiloAnimale(page);
  const card = page.locator('#vetPartnerCard');
  await expect(card).toContainText('Trova gli ambulatori veterinari');
  await expect(page.locator('#pageContatti')).toContainText('Cerca un veterinario');
  await expect(card).not.toContainText('Partner');
  await expect(page.locator('#vpFnovi')).toHaveAttribute('href', LINK);
  await expect(page.locator('#vpFnovi')).toHaveAttribute('target', '_blank');
  await expect(card).toContainText('FNOVI');
});

test('[VET-03] con i partner: partner sopra, poi "Cerca altri veterinari"', async ({ utente: page }) => {
  await page.route('**/partner-veterinari.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ partner: [
    { id: 'vicino', nome: 'Ambulatorio Vicino', comune: 'Milano', lat: 45.4645, lon: 9.1905, telefono: '02 7654321' }] }) }));
  await profiloAnimale(page);
  const card = page.locator('#vetPartnerCard');
  await expect(page.locator('#pageContatti')).toContainText('Veterinari partner vicino a te');
  const html = await card.innerHTML();
  expect(html.indexOf('vpCerca')).toBeGreaterThan(-1);
  expect(html.indexOf('vpCerca')).toBeLessThan(html.indexOf('vpFnovi'));
  await expect(page.locator('#vpFnovi')).toHaveAttribute('href', LINK);
});
