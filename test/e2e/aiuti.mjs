// Funzioni comuni dei test e2e: emulatori, utente di prova, farmaci e terapie.
// Tutti i dati vivono negli emulatori del progetto finto "demo-cerottino": niente tocca Firebase vero.
import { test as base, expect } from '@playwright/test';

export const PROGETTO = 'demo-cerottino';
export const AUTH = 'http://127.0.0.1:9099';
export const FS = `http://127.0.0.1:8080/v1/projects/${PROGETTO}/databases/(default)/documents`;
export const PASSWORD = 'Girasole#2026x';
const ADMIN = { authorization: 'Bearer owner' };

// Svuota Firestore e Auth negli emulatori.
export async function azzera() {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROGETTO}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`${AUTH}/emulator/v1/projects/${PROGETTO}/accounts`, { method: 'DELETE' });
}

// Legge un documento o una raccolta Firestore scavalcando le regole (come amministratore).
export async function leggi(percorso) {
  return (await fetch(`${FS}/${percorso}`, { headers: ADMIN })).json();
}
export async function elenco(percorso) {
  return ((await leggi(percorso)).documents || []).map(d => ({ id: d.name.split('/').pop(), campi: d.fields || {} }));
}

// Crea un utente con email già verificata e fa l'accesso dall'interfaccia (login.html).
// Accetta il consenso al primo accesso e chiude la guida iniziale (il suo contatore resta in page.guida).
export async function accedi(page, { email = `prova${Date.now()}@example.test`, nome = 'Prova' } = {}) {
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, returnSecureToken: true, displayName: nome }),
  }).then(r => r.json());
  if (!r.localId) throw new Error('Utente non creato: ' + JSON.stringify(r));
  await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROGETTO}/accounts:update`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...ADMIN },
    body: JSON.stringify({ localId: r.localId, emailVerified: true, displayName: nome }),
  });
  await page.goto('/index.html');
  await page.waitForURL(/login\.html/);
  await page.click('#btnEmail');
  // Al primo caricamento la pagina può ridisegnare il modulo e svuotare i campi: si riempiono finché restano pieni.
  const campoEmail = page.locator('input[type=email]:visible'), campoPw = page.locator('input[type=password]:visible');
  for (let i = 0; i < 5; i++) {
    await campoEmail.fill(email); await campoPw.fill(PASSWORD);
    await page.waitForTimeout(400);
    if (await campoEmail.inputValue() === email && await campoPw.inputValue() === PASSWORD) break;
  }
  await page.click('#btnInvia');
  await page.waitForURL(/index\.html/, { timeout: 20_000 });
  const consenso = page.locator('#chkConsenso');
  const guida = page.locator('#modalGuida');
  // Dopo l'accesso compare il consenso (primo accesso) oppure direttamente l'app.
  await expect(consenso.or(page.locator('#headerProfileName:not(:has-text("Caricamento"))'))).toBeVisible({ timeout: 20_000 });
  if (await consenso.isVisible()) {
    await page.check('#chkConsenso'); await page.check('#chkTermini'); await page.click('#btnConsenso');
  }
  await expect(page.locator('#headerProfileName')).not.toHaveText(/Caricamento/, { timeout: 20_000 });
  await page.waitForTimeout(1500);
  page.guida = (await guida.isVisible()) ? await page.locator('#guidaConta').textContent() : null;
  await page.evaluate(() => window.chiudiGuida?.());
  page.uid = r.localId;
  page.profilo = await profiloAttivo(page);
  return page;
}

// Id del primo profilo dell'utente (quello creato al primo accesso).
export async function profiloAttivo(page) {
  for (let i = 0; i < 40; i++) {
    const p = await elenco(`users/${page.uid}/profili`);
    if (p.length) return p[0].id;
    await page.waitForTimeout(500);
  }
  throw new Error('Nessun profilo creato');
}

// Aggiunge un farmaco a mano e restituisce il suo id.
// Le attese sul database sono larghe (20 s): su un Mac lento il salvataggio può arrivare dopo più di 8 s.
export async function aggiungiFarmaco(page, nome, { quantita = 20, scadenza } = {}) {
  await page.evaluate(() => { apriAggiungi(); inserisciAMano(); });
  await compilaFarmaco(page, nome, quantita);
  if (scadenza) await page.evaluate(s => { document.getElementById('mScadenza').value = s; }, scadenza);
  await page.evaluate(() => salvaMedicinale());
  await expect(page.locator('#modalMed')).toBeHidden();
  await expect(page.locator('#modalMedSalvato')).toBeVisible();
  await page.evaluate(() => closeModal('modalMedSalvato'));
  return idFarmaco(page, nome);
}
// Il modulo del farmaco, appena aperto, porta il cursore su "Nome" dopo 300 ms (apriModulo). Su un Mac carico
// quel focus arrivava mentre si scriveva la quantità e il "20" finiva nel nome ("Pastiglia prova20", OGG-02
// il 30/12; probabilmente anche OGG-05/08 il 28/12). Si aspetta il focus e si controllano i valori.
export async function compilaFarmaco(page, nome, quantita) {
  await expect(page.locator('#mNome')).toBeFocused({ timeout: 3000 }).catch(() => {});
  for (let i = 0; i < 5; i++) {
    await page.fill('#mNome', nome);
    await page.fill('#mQuantita', String(quantita));
    const v = await page.evaluate(() => [document.getElementById('mNome').value, document.getElementById('mQuantita').value]);
    if (v[0] === nome && v[1] === String(quantita)) return;
    await page.waitForTimeout(300);
  }
  throw new Error('Il modulo del farmaco non tiene i valori scritti');
}
export async function idFarmaco(page, nome) {
  for (let i = 0; i < 50; i++) {
    const m = (await elenco(`users/${page.uid}/profili/${page.profilo}/medicinali`)).find(d => d.campi.nome?.stringValue === nome);
    if (m) return m.id;
    await page.waitForTimeout(400);
  }
  // Per capire dove è finito: tutti i profili dell'utente con i farmaci di ciascuno, e cosa mostra la pagina.
  const dove = [];
  for (const pr of await elenco(`users/${page.uid}/profili`)) {
    const meds = (await elenco(`users/${page.uid}/profili/${pr.id}/medicinali`)).map(d => d.campi.nome?.stringValue);
    dove.push(`${pr.campi.nome?.stringValue || '?'} (${pr.id}${pr.id === page.profilo ? ', quello del test' : ''}): ${JSON.stringify(meds)}`);
  }
  const app = await page.evaluate(() => ({ profilo: document.getElementById('headerProfileName')?.textContent,
    online: navigator.onLine, avviso: document.getElementById('syncToast')?.textContent || '' })).catch(e => ({ errore: e.message }));
  throw new Error(`Farmaco "${nome}" non trovato in Firestore. Profili: ${dove.join(' | ') || 'nessuno'}. ` +
    `App: ${JSON.stringify(app)}. Errori nella console: ${JSON.stringify((page.erroriConsole || []).slice(-5))}`);
}

// Crea una terapia che parte oggi con il farmaco e gli orari indicati.
export async function nuovaTerapia(page, nome, medId, orari = ['08:00']) {
  const oggi = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
  await page.evaluate(([nome, medId, orari, oggi]) => {
    showPage('Terapie'); apriNuovaTerapia();
    document.getElementById('tNome').value = nome;
    document.getElementById('tInizio').value = oggi;
    toggleMedInForm(medId);
    updateFormField(medId, 'qxDose', '1');
    updateFormAlarm(medId, 0, orari[0]);
    for (let i = 1; i < orari.length; i++) { addFormAlarm(medId); updateFormAlarm(medId, i, orari[i]); }
    avantiTerapiaV3(); avantiTerapiaV3();
    document.getElementById('tV3Confermato').checked=true; aggiornaConfermaTerapiaV3();
    confermaTerapiaV3();
  }, [nome, medId, orari, oggi]);
  await expect(page.locator('#modalTerapia')).toBeHidden();
}

export const visibile = (page, sel) => page.evaluate(s => {
  const el = document.querySelector(s);
  return !!el && el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden';
}, sel);

// Test con emulatori azzerati e un utente nuovo già dentro l'app.
// Gli errori JavaScript della pagina finiscono in page.errori e fanno fallire il test.
export const test = base.extend({
  page: async ({ page }, use) => {
    page.errori = [];
    page.on('pageerror', e => page.errori.push(e.message));
    page.on('dialog', d => d.accept().catch(() => {}));
    page.erroriConsole = [];
    page.on('console', m => { if (m.type() === 'error') page.erroriConsole.push(m.text().slice(0, 200)); });
    await use(page);
  },
  utente: async ({ page }, use) => {
    await azzera();
    await accedi(page);
    await use(page);
    expect(page.errori, 'errori JavaScript nella pagina').toEqual([]);
  },
});
export { expect };

