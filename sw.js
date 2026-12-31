const CACHE = 'farmacia-v151';
const ASSETS = ['./', './index.html', './manifest.json', './firebase-config.js', './firebase-init.js', './appcheck.js',
  './codici.js', './catalogo.js', './foglietti.js', './scanner.js', './documenti.js',
  './calcoli.js', './archivio.js', './pdf.js', './rapporto.js', './blocco.js', './spazio.js', './abbonamento.js', './credenziali.js', './esporta.js', './famiglia.js', './avvisi.js', './widget.js', './contatti.js', './farmacie.js', './visorepdf.js', './testo-ios.js', './dona.js', './agenda.js', './animali.js', './foto-profilo.js', './lettura.js', './assicurazione.js', './cripto.js', './protezione.js', './zipcifrato.js', './push-web.js', './lib/aesjs/aes.js'];

// Promemoria del sito: l'app manda ogni volta l'elenco completo (SET_ALARMS), che sostituisce il precedente.
// timers: gli id dei setTimeout/setInterval attivi, per poterli fermare.
let timers = [];
function fermaTutto() { timers.forEach(id => { clearTimeout(id); clearInterval(id); }); timers = []; }

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  // Le librerie di Firebase (copia in lib/firebase, servita dal sito) cambiano solo con un aggiornamento
  // di versione, che cambia anche CACHE: le teniamo in cache, così il sito si apre anche senza rete
  // (i dati arrivano quando torna la connessione).
  if (new URL(e.request.url).origin === location.origin && /\/lib\/firebase\/[\w-]+\.js$/.test(e.request.url)) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      if (res.ok) { const copia = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); }
      return res;
    })));
    return;
  }
  if (e.request.url.includes('googleapis.com') ||
      e.request.url.includes('gstatic.com') ||
      e.request.url.includes('accounts.google.com') ||
      e.request.url.includes('firebaseapp.com') ||
      e.request.url.startsWith('blob:')) return;
  // Catalogo AIFA e lettore codici: restano in cache e funzionano anche offline.
  if (/\/(catalogo\/(aifa|vet)\.json|lib\/zxing\/|farmacie\/[A-Za-z]+\.json)/.test(e.request.url)) {
    // Risponde subito con la copia salvata e intanto scarica quella nuova per la volta successiva.
    const aggiorna = caches.open(CACHE).then(async c => {
      const res = await fetch(e.request);
      if (res.ok) await c.put(e.request, res.clone());
      return res;
    });
    e.respondWith(caches.match(e.request).then(hit => {
      if (hit) { e.waitUntil(aggiorna.catch(() => {})); return hit; }
      return aggiorna;
    }));
    return;
  }
  e.respondWith(
    caches.match(e.request).then(cached => cached || fetch(e.request))
  );
});

// Ricevi messaggi dall'app per programmare i promemoria
self.addEventListener('message', e => {
  if (e.data?.type === 'SET_ALARMS') {
    fermaTutto();
    const visti = new Set();
    for (const { titolo, testo, ora, giorno } of e.data.sveglie || []) {
      if (!/^\d{2}:\d{2}$/.test(ora || '')) continue; // un orario vuoto non deve suonare subito
      const chiave = `${titolo}|${testo}|${ora}|${giorno || ''}`;
      if (visti.has(chiave)) continue;
      visti.add(chiave);
      // Terapie non quotidiane (F-29): una volta sola, quel giorno; le altre ogni giorno.
      if (giorno) scheduleOnce(titolo, giorno, ora, testo);
      else scheduleDaily(titolo, ora, testo);
    }
  }
  if (e.data?.type === 'CLEAR_ALARMS') fermaTutto();
});

function scheduleDaily(nome, time, dettaglio) {
  const now = new Date();
  const [h, m] = time.split(':').map(Number);
  const next = new Date();
  next.setHours(h, m, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  const delay = next - now;

  timers.push(setTimeout(() => {
    fireNotification(nome, dettaglio);
    // Ripeti ogni 24h
    timers.push(setInterval(() => fireNotification(nome, dettaglio), 24 * 60 * 60 * 1000));
  }, delay));
}

function scheduleOnce(nome, giorno, time, dettaglio) {
  const [y, mo, d] = giorno.split('-').map(Number);
  const [h, m] = time.split(':').map(Number);
  const delay = new Date(y, mo - 1, d, h, m) - new Date();
  if (delay > 0) timers.push(setTimeout(() => fireNotification(nome, dettaglio), delay));
}

function fireNotification(nome, dettaglio) {
  // Il titolo arriva già anonimo ("Cerottino") se l'utente non ha scelto di vedere i dettagli.
  self.registration.showNotification(nome, {
    body: dettaglio || 'È ora della tua terapia',
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: nome,
    renotify: true,
    // Nessun tasto "Preso": dal sito il promemoria non sa quali dosi segnare (BUG-48).
    // Toccandolo si apre Cerottino, dove la dose si segna in Oggi.
    requireInteraction: false
  });
}

// Promemoria push (push-web.js): arrivano dalla Cloud Function promemoriaWeb anche a sito chiuso,
// sempre anonimi. Il testo arriva cifrato per questo browser.
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch {}
  e.waitUntil(self.registration.showNotification(m.titolo || 'Cerottino', {
    body: m.testo || 'È ora della tua terapia. Apri Cerottino per i dettagli.',
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: m.tag || 'cerottino-dose',
    renotify: true,
    // Dose: tasto "Presa" (Chrome e Edge lo mostrano; altrove si tocca la notifica e si segna in Oggi).
    ...(m.minuto ? { actions: [{ action: 'presa', title: 'Presa' }], data: { minuto: m.minuto } } : {})
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const minuto = e.action === 'presa' ? e.notification.data?.minuto : null;
  e.waitUntil((async () => {
    // Sito già aperto: lo porta davanti (e con "Presa" gli dice quale dose segnare); altrimenti lo apre.
    const aperti = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = aperti.find(x => new URL(x.url).origin === location.origin);
    if (c) {
      if (minuto) c.postMessage({ type: 'PRESA', minuto });
      return c.focus().catch(() => clients.openWindow(minuto ? './?presa=' + encodeURIComponent(minuto) : './'));
    }
    return clients.openWindow(minuto ? './?presa=' + encodeURIComponent(minuto) : './');
  })());
});
