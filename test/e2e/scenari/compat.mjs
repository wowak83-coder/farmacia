// Funzioni per gli "scenari": percorsi lunghi che provano molti casi del test plan uno dopo l'altro
// sullo stesso utente (come farebbe una persona in una sessione). Ogni caso è un passo (test.step) con il suo codice,
// e ogni verifica è "morbida": un caso fallito non ferma gli altri, ma il test finisce rosso e il resoconto dice quale.
import { test as base, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { azzera, PASSWORD } from '../aiuti.mjs';

export { fs, execSync, expect };
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cerottino-e2e-'));
export const BASE = 'http://127.0.0.1:8765';
export const PW = PASSWORD;
export const fsx = 'http://127.0.0.1:8080/v1/projects/demo-cerottino/databases/(default)/documents';
export const leggi = async p => (await fetch(`${fsx}/${p}`, { headers: { authorization: 'Bearer owner' } })).json();
export const ids = async p => ((await leggi(p)).documents || []).map(d => d.name.split('/').pop());
export const reset = azzera;
export const oob = async () => (await (await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-cerottino/oobCodes')).json()).oobCodes || [];
export const link = c => BASE + '/azione.html?mode=' + c.requestType.replace('VERIFY_EMAIL', 'verifyEmail').replace('PASSWORD_RESET', 'resetPassword').replace('VERIFY_AND_CHANGE_EMAIL', 'verifyAndChangeEmail').replace('RECOVER_EMAIL', 'recoverEmail') + '&oobCode=' + c.oobCode + '&continueUrl=' + encodeURIComponent(BASE + '/login.html');

// Esiti dei casi, anche per riportarli sul foglio (scritti in e2e-risultati/esiti-<scenario>.json).
export const RIS = [];
export function ok(cod, c, msg) {
  RIS.push({ cod, ok: !!c, msg });
  expect.soft(!!c, `${cod}: ${msg}`).toBe(true);
}
// Un caso del test plan: un passo con il suo codice. Un errore imprevisto conta come caso fallito, poi si va avanti.
export const T = (cod, f) => base.step(`[${cod}]`, async () => {
  const t0 = Date.now();
  try { await f(); } catch (e) { ok(cod, false, 'errore: ' + String(e.message).split('\n')[0]); }
  // Su GitHub il registro dice quanto dura ogni caso: utile se uno scenario supera il tempo massimo.
  if (process.env.CI) console.log(`  [${cod}] ${Math.round((Date.now() - t0) / 1000)} s`);
});

let browserAttuale = null, conServiceWorker = false;
// Gli scenari usano "browser" come oggetto globale: punta al browser di Playwright del test in corso.
export const browser = new Proxy({}, { get: (_, k) => { const v = browserAttuale[k]; return typeof v === 'function' ? v.bind(browserAttuale) : v; } });

const opzioniContesto = {
  viewport: { width: 1200, height: 900 }, locale: 'it-IT', timezoneId: 'Europe/Rome',
  permissions: ['notifications', 'clipboard-read', 'clipboard-write'], acceptDownloads: true,
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};
export async function nuovaPagina() {
  // Il service worker resta spento (si aggiorna e ricarica la pagina a metà prova) tranne negli scenari che lo provano.
  const ctx = await browserAttuale.newContext({ ...opzioniContesto, serviceWorkers: conServiceWorker ? 'allow' : 'block' });
  // Firebase dalla copia locale anche per le richieste che passano dal service worker.
  await ctx.route(/https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/(firebase-[a-z-]+\.js)/, r => {
    const f = r.request().url().match(/(firebase-[a-z-]+\.js)$/)[1];
    r.fulfill({ status: 200, contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(ROOT, 'lib/firebase', f)) });
  });
  const page = await ctx.newPage();
  page.log = []; page.on('console', m => { if (m.type() === 'error') page.log.push(m.text()); });
  page.on('pageerror', e => page.log.push('PAGEERROR ' + e.message));
  page.dialogs = []; page.rifiuta = false;
  page.on('dialog', d => { page.dialogs.push(d.message()); if (page.rifiuta) { page.rifiuta = false; d.dismiss().catch(() => {}); } else d.accept().catch(() => {}); });
  return page;
}
// Crea l'utente negli emulatori (email verificata) e fa l'accesso in una finestra nuova.
export async function utente(email, { url = '/index.html', nome } = {}) {
  const r = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW, returnSecureToken: true, displayName: nome }) }).then(r => r.json());
  if (r.localId) await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-cerottino/accounts:update', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer owner' }, body: JSON.stringify({ localId: r.localId, emailVerified: true, displayName: nome }) });
  const page = await nuovaPagina();
  await page.goto(BASE + url); await page.waitForURL(/login\.html/, { timeout: 15000 });
  await page.click('#btnEmail');
  const campoEmail = page.locator('input[type=email]:visible'), campoPw = page.locator('input[type=password]:visible');
  for (let i = 0; i < 5; i++) {
    await campoEmail.fill(email); await campoPw.fill(PW); await page.waitForTimeout(400);
    if (await campoEmail.inputValue() === email && await campoPw.inputValue() === PW) break;
  }
  await page.click('#btnInvia');
  await page.waitForURL(/index\.html/, { timeout: 30000 }); await page.waitForTimeout(2500);
  if (await page.$('#chkConsenso:visible')) { await page.check('#chkConsenso'); await page.check('#chkTermini'); await page.click('#btnConsenso'); await page.waitForTimeout(2500); }
  await page.waitForTimeout(1500);
  page.guida = await page.evaluate(() => { const g = document.getElementById('modalGuida'); return g && g.style.display !== 'none' ? document.getElementById('guidaConta').textContent : null; });
  await page.evaluate(() => window.chiudiGuida?.());
  page.uid = r.localId || (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW, returnSecureToken: true }) }).then(r => r.json())).localId;
  // Al primo accesso l'app crea il profilo "Io": si aspetta che ci sia prima di andare avanti.
  for (let i = 0; i < 40 && !(await ids(`users/${page.uid}/profili`)).length; i++) await page.waitForTimeout(500);
  return page;
}
export const E = (p, f, ...a) => p.evaluate(f, ...a);
export const toast = async p => { await p.waitForTimeout(300); return E(p, () => document.getElementById('syncToast').textContent); };
export const testo = (p, sel) => E(p, s => document.querySelector(s)?.innerText || '', sel);
export async function aggiungiFarmaco(p, nome, qta) {
  await E(p, () => { apriAggiungi(); inserisciAMano(); });
  await p.waitForTimeout(300);
  await E(p, ([n, q]) => { document.getElementById('mNome').value = n; document.getElementById('mQuantita').value = q; salvaMedicinale(); }, [nome, qta]);
  await p.waitForFunction(() => document.getElementById('modalMed').style.display === 'none', { timeout: 30000 });
  await E(p, () => closeModal('modalMedSalvato'));
  await p.waitForTimeout(1200);
}
export async function nuovoProfilo(p, nome) {
  await E(p, n => { apriProfilo(); document.getElementById('pNome').value = n; salvaProfiloNuovo(); }, nome);
  await p.waitForFunction(() => document.getElementById('modalNuovoProfilo').style.display === 'none', { timeout: 30000 });
  await p.waitForTimeout(800);
}
export async function vaiProfilo(p, id) { await E(p, id => switchProfilo(id), id); await p.waitForTimeout(1500); }

// Uno scenario: emulatori azzerati, poi il percorso intero. Gli esiti finiscono anche in un file JSON.
export function scenario(nome, corpo, { minuti = 15, serviceWorker = false } = {}) {
  base(nome, async ({ browser: b }, info) => {
    base.setTimeout(minuti * 60_000);
    browserAttuale = b; conServiceWorker = serviceWorker; RIS.length = 0;
    await azzera();
    try { await corpo(); }
    finally {
      fs.mkdirSync(info.project.outputDir, { recursive: true });
      fs.writeFileSync(path.join(info.project.outputDir, `esiti-${nome.split(' ')[0]}.json`), JSON.stringify(RIS, null, 1));
    }
  });
}
// File di prova fissi (PDF di testo, ZIP non validi) usati da alcuni scenari.
export const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'file');
// Esporta i dati senza password (dalla PR 69 l'esportazione chiede prima se proteggere lo ZIP).
export async function esportaZip(P) {
  E(P, () => esportaDati()).catch(() => {});
  await P.waitForSelector('#modalPasswordZip', { state: 'visible', timeout: 10000 });
  await E(P, () => { document.getElementById('pzUsa').checked = false; aggiornaPasswordZip(); rispostaPasswordZip(true); });
}
// Un PDF valido di n byte (creato al bisogno nella cartella temporanea).
export function pdfProva(n) {
  const p = path.join(TMP, `f${n}.pdf`);
  if (!fs.existsSync(p)) {
    const head = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n');
    const tail = Buffer.from('\ntrailer<</Root 1 0 R>>\n%%EOF\n');
    fs.writeFileSync(p, Buffer.concat([head, Buffer.alloc(Math.max(0, n - head.length - tail.length), 32), tail]));
  }
  return p;
}
