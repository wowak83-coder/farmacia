// Promemoria del sito a sito chiuso (notifiche push web, push-web.js) e riquadro "Installa Cerottino" su Android.
// Nei test il service worker è bloccato: il servizio push del browser è finto (addInitScript), e si controlla
// cosa il sito salva in Firestore. L'invio vero lo prova test/push-web.emu.mjs con la Cloud Function.
import { test as base, expect } from '@playwright/test';
import { azzera, accedi, aggiungiFarmaco, nuovaTerapia, elenco } from '../aiuti.mjs';

const test = base.extend({
  page: async ({ page }, use) => {
    page.errori = [];
    page.on('pageerror', e => page.errori.push(e.message));
    page.on('dialog', d => d.accept().catch(() => {}));
    await use(page);
    expect(page.errori, 'errori JavaScript nella pagina').toEqual([]);
  },
});

// Servizio push finto: getSubscription/subscribe/unsubscribe come quelli del browser.
function pushFinto() {
  let iscritto = null;
  const sub = {
    endpoint: 'https://push.example.test/iscrizione-di-prova',
    toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } }; },
    unsubscribe: async () => { iscritto = null; window.__disiscritto = true; return true; },
  };
  const reg = {
    active: { postMessage: m => { window.__sveglie = m; } },
    pushManager: {
      getSubscription: async () => iscritto,
      subscribe: async o => { window.__chiaveByte = o.applicationServerKey?.length; iscritto = sub; return sub; },
    },
  };
  // Su GitHub i test girano sulla versione ridotta di Chromium, che nega sempre le notifiche: permesso finto.
  if (Notification.permission !== 'default') Object.defineProperty(Notification, 'permission', { configurable: true, get: () => 'granted' });
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true,
    value: { ready: Promise.resolve(reg), register: async () => reg, addEventListener() {}, controller: null } });
  window.PushManager ||= function () {};
}

const orariDi = d => (d?.campi.orari?.arrayValue?.values || []).map(v => v.stringValue);
async function iscrizioni(uid, cond = l => l.length > 0) {
  for (let i = 0; i < 40; i++) {
    const l = await elenco(`users/${uid}/pushWeb`);
    if (cond(l)) return l;
    await new Promise(r => setTimeout(r, 500));
  }
  return elenco(`users/${uid}/pushWeb`);
}

test('[PSH-01] [PSH-02] [PSH-03] il sito salva solo gli orari delle prossime dosi per i promemoria push', async ({ page }) => {
  await page.addInitScript(pushFinto);
  await azzera();
  await accedi(page);
  const med = await aggiungiFarmaco(page, 'Pastiglia push');
  // Un orario fra due minuti: è oggi in ogni caso (tranne a cavallo della mezzanotte, dove resta domani).
  const tra = new Date(Date.now() + 2 * 60000);
  const ora = tra.toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' });
  await nuovaTerapia(page, 'Terapia push', med, [ora]);

  // PSH-01: un documento con l'iscrizione del browser e gli orari; la prima voce è la dose fra due minuti.
  const [d] = await iscrizioni(page.uid, l => l.length && orariDi(l[0]).length > 0);
  expect(d, 'documento pushWeb').toBeTruthy();
  expect(d.id).toMatch(/^[0-9a-f]{40}$/);
  expect(d.campi.endpoint.stringValue).toBe('https://push.example.test/iscrizione-di-prova');
  const orari = orariDi(d);
  const giorno = tra.toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
  expect(orari[0]).toBe(`${giorno}T${ora}`);
  expect(orari.length).toBeGreaterThanOrEqual(13);   // la stessa dose ogni giorno, per 14 giorni
  expect(await page.evaluate(() => window.__chiaveByte)).toBe(65);

  // PSH-02: niente nomi nel documento (né del farmaco né della persona), e il service worker non suona da sé.
  expect(JSON.stringify(d.campi)).not.toMatch(/Pastiglia|Terapia push|Prova/);
  expect(Object.keys(d.campi).sort()).toEqual(['aggiornato', 'endpoint', 'keys', 'orari']);
  expect(await page.evaluate(() => window.__sveglie)).toEqual({ type: 'SET_ALARMS', sveglie: [] });

  // PSH-03: uscendo dall'account l'iscrizione si cancella.
  await page.evaluate(() => { setTimeout(() => esci(), 0); });
  // Non waitForURL: esci() può avviare due navigazioni di fila e Playwright segnala la prima come ERR_ABORTED
  // (CI della PR 198, 31/12). Basta che alla fine la pagina sia login.html.
  await expect.poll(() => page.url(), { timeout: 20_000 }).toMatch(/login\.html/);
  expect(await iscrizioni(page.uid, l => l.length === 0)).toEqual([]);
});

test('[PSH-08] anche i promemoria dell\'Agenda finiscono negli orari push, con la lettera G e senza nomi', async ({ page }) => {
  await page.addInitScript(pushFinto);
  await azzera();
  await accedi(page);
  const giorno = new Date(Date.now() + 10 * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
  const prima = new Date(Date.now() + 9 * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
  await page.evaluate(g => {
    showPage('Agenda'); apriNuovoAppuntamento();
    document.getElementById('appTitolo').value = 'Visita cardiologica segreta';
    document.getElementById('appData').value = g; document.getElementById('appOra').value = '10:00';
    salvaAppuntamento();
  }, giorno);
  const [d] = await iscrizioni(page.uid, l => l.length && orariDi(l[0]).some(o => o.startsWith('G')));
  const g = orariDi(d).filter(o => o.startsWith('G'));
  expect(g.length).toBeGreaterThan(0);
  expect(g.every(o => o.startsWith('G' + giorno) || o.startsWith('G' + prima))).toBe(true);
  expect(JSON.stringify(d.campi)).not.toMatch(/cardiologica|segreta/);
});

test('[PSH-09] tasto "Presa" della notifica push: Cerottino si apre e segna la dose di quel minuto', async ({ page }) => {
  await page.addInitScript(pushFinto);
  await azzera();
  await accedi(page);
  const med = await aggiungiFarmaco(page, 'Pastiglia presa');
  const tra = new Date(Date.now() + 3 * 60000);
  const ora = tra.toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' });
  const giorno = tra.toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
  await nuovaTerapia(page, 'Terapia presa', med, [ora, ora === '23:59' ? '23:58' : '23:59']);
  await iscrizioni(page.uid, l => l.length && orariDi(l[0]).length > 0);
  // Come il service worker dopo il tocco su "Presa" con Cerottino chiuso.
  await page.goto(`/index.html?presa=${giorno}T${ora}`);
  await expect(page.locator('#headerProfileName')).not.toHaveText(/Caricamento/, { timeout: 20_000 });
  let prese = [];
  for (let i = 0; i < 40 && !prese.length; i++) {
    const t = (await elenco(`users/${page.uid}/profili/${page.profilo}/terapie`))[0];
    prese = (t?.campi.prese?.mapValue?.fields?.[giorno]?.arrayValue?.values || []).map(v => v.stringValue);
    if (!prese.length) await page.waitForTimeout(500);
  }
  expect(prese).toEqual([`${med}@${ora}`]);                     // solo la dose di quel minuto, non l'altra
  expect(new URL(page.url()).search).toBe('');                  // il link non resta nella barra
});

test('[PSH-10] avviso di dose saltata attivabile anche dal sito, con i promemoria push', async ({ page }) => {
  await page.addInitScript(pushFinto);
  await azzera();
  await accedi(page);
  await page.evaluate(() => openModal('modalAvvisi'));
  await expect(page.locator('#avvSpiega')).toContainText('questo browser');
  const sw = page.locator('#avvP0');
  await expect(sw).toBeEnabled();
  await page.locator('label[for="avvP0"]').click();
  let s = [];
  for (let i = 0; i < 30 && !s.length; i++) { s = await elenco(`users/${page.uid}/sorveglia`); if (!s.length) await page.waitForTimeout(500); }
  expect(s.map(x => x.id)).toEqual([`${page.uid}_${page.profilo}`]);
});

test.describe('Android dal browser', () => {
  test.use({ userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36' });
  test('[PSH-04] [PSH-05] riquadro "Installa Cerottino": passi dal menu, "Non ora" lo nasconde', async ({ page }) => {
    await azzera();
    await accedi(page);
    const box = page.locator('#installaAndroid');
    await expect(box).toBeVisible();
    // PSH-04: senza la finestra di Chrome (qui non arriva) spiega i passi dal menu.
    await box.getByRole('button', { name: 'Installa' }).click();
    await expect(page.locator('#installaPassi')).toBeVisible();
    await expect(page.locator('#installaPassi')).toContainText('Aggiungi a schermata Home');
    // PSH-05: "Non ora" lo nasconde, anche dopo una ricarica.
    await box.getByRole('button', { name: 'Non ora' }).click();
    await expect(box).toBeHidden();
    await page.reload();
    await expect(page.locator('#headerProfileName')).not.toHaveText(/Caricamento/, { timeout: 20_000 });
    await expect(box).toBeHidden();
  });
});

test('[PSH-06] sul computer il riquadro "Installa Cerottino" non compare', async ({ page }) => {
  await azzera();
  await accedi(page);
  await expect(page.locator('#headerProfileName')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator('#installaAndroid')).toBeHidden();
});

test('[PSH-07] riquadro "Ricevi i promemoria delle dosi": chiede il permesso e sparisce', async ({ page }) => {
  // Permesso non ancora chiesto (nei test Playwright lo concede in anticipo): finto. Come Chrome, senza un tocco
  // dell'utente non chiede niente; dopo il tocco risponde "consenti".
  await page.addInitScript(() => {
    let stato = 'default';
    Object.defineProperty(Notification, 'permission', { configurable: true, get: () => stato });
    Notification.requestPermission = async () => {
      if (!navigator.userActivation?.isActive) return stato;
      window.__chiesto = true; return (stato = 'granted');
    };
  });
  await page.addInitScript(pushFinto);
  await azzera();
  await accedi(page);
  const box = page.locator('#attivaNotificheWeb');
  await expect(box).toBeVisible();
  await box.getByRole('button', { name: 'Attiva le notifiche' }).click();
  await expect(box).toBeHidden();
  expect(await page.evaluate(() => window.__chiesto)).toBe(true);
  // Con il permesso, il sito si iscrive ai promemoria push.
  expect((await iscrizioni(page.uid)).length).toBe(1);
});
