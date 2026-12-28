// Accesso con email e password: controlli e messaggi, senza Firebase (si provano con "npm test").
// Usato da login.html, azione.html (link nelle email) e index.html (pagina Account).

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

// Le password più usate in Italia e nel mondo: le rifiutiamo anche se sono lunghe 8 caratteri.
const COMUNI = new Set([
  'password', 'password1', 'password12', 'password123', 'passw0rd', 'qwerty123', 'qwertyuiop', '12345678', '123456789',
  '1234567890', '11111111', '00000000', '12341234', '87654321', 'abc12345', 'abcd1234', 'iloveyou', 'iloveyou1',
  'ciaociao', 'ciao1234', 'ciao12345', 'amore123', 'amoremio', 'tiamo123', 'juventus', 'juventus1', 'forzajuve',
  'forzainter', 'forzamilan', 'napoli123', 'roma1234', 'lazio123', 'francesco', 'giuseppe', 'alessandro',
  'cerottino', 'cerottino1', 'cerottino123', 'farmacia', 'farmacia1', 'qwerty12', 'asdfghjk', 'zxcvbnm1',
  'letmein1', 'welcome1', 'benvenuto', 'segreto1', 'admin123', 'changeme', 'sunshine', 'princess',
]);

export function normalizzaEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

// Controllo di forma, volutamente semplice: la verifica vera è l'email di conferma.
export function emailValida(email) {
  const e = normalizzaEmail(email);
  if (e.length < 6 || e.length > 254) return false;
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(e) && !e.includes('..');
}

// Regole della password. Restituisce l'elenco dei problemi (vuoto = va bene).
export function problemiPassword(password, email = '') {
  const p = String(password ?? '');
  const problemi = [];
  if (p.length < PASSWORD_MIN) problemi.push(`Almeno ${PASSWORD_MIN} caratteri`);
  if (p.length > PASSWORD_MAX) problemi.push(`Al massimo ${PASSWORD_MAX} caratteri`);
  if (!/\p{L}/u.test(p) || !/[\p{N}\p{P}\p{S}]/u.test(p)) problemi.push('Lettere e almeno un numero o un simbolo');
  if (/^\s|\s$/.test(p)) problemi.push('Niente spazi all\'inizio o alla fine');
  const minuscola = p.toLowerCase();
  if (COMUNI.has(minuscola) || /^(.)\1+$/.test(p)) problemi.push('È una password troppo comune');
  // mario.rossi+cerottino@ → anche "mariorossi" e "mario.rossi" non vanno bene come parte della password.
  const nome = normalizzaEmail(email).split('@')[0].split('+')[0];
  const soloLettere = s => s.replace(/[^\p{L}\p{N}]/gu, '');
  const nomePulito = soloLettere(nome);
  if ((nome.length >= 4 && minuscola.includes(nome)) || (nomePulito.length >= 4 && soloLettere(minuscola).includes(nomePulito)))
    problemi.push('Non usare il tuo indirizzo email');
  return problemi;
}

export function passwordValida(password, email = '') {
  return problemiPassword(password, email).length === 0;
}

// Indicazione di robustezza per la barra sotto il campo: 0 (vuota) … 4 (ottima).
export function forzaPassword(password, email = '') {
  const p = String(password ?? '');
  if (!p) return 0;
  if (!passwordValida(p, email)) return 1;
  let punti = 2;
  const tipi = [/[a-z]/, /[A-Z]/, /\p{N}/u, /[^\p{L}\p{N}]/u].filter(r => r.test(p)).length;
  if (p.length >= 12) punti++;
  if (tipi >= 3 || p.length >= 16) punti++;
  return Math.min(4, punti);
}
export const NOMI_FORZA = ['', 'Debole', 'Discreta', 'Buona', 'Ottima'];

// Messaggi in italiano per gli errori di Firebase Auth.
// Con la "protezione dall'enumerazione delle email" (attiva di base) Firebase non dice se
// un'email è registrata: per email o password sbagliate arriva sempre auth/invalid-credential.
const MESSAGGI = {
  'auth/invalid-email': 'L\'indirizzo email non è valido.',
  'auth/missing-email': 'Scrivi il tuo indirizzo email.',
  'auth/missing-password': 'Scrivi la password.',
  'auth/invalid-credential': 'Email o password non corretti. Se ti sei registrato con Google o Apple, usa quel pulsante.',
  'auth/wrong-password': 'Password non corretta.',
  'auth/user-not-found': 'Email o password non corretti.',
  'auth/invalid-login-credentials': 'Email o password non corretti.',
  'auth/email-already-in-use': 'Esiste già un account con questa email. Prova ad accedere, oppure usa "Password dimenticata".',
  'auth/weak-password': 'La password è troppo debole.',
  'auth/password-does-not-meet-requirements': 'La password non rispetta i requisiti.',
  'auth/too-many-requests': 'Troppi tentativi. Aspetta qualche minuto e riprova.',
  'auth/network-request-failed': 'Connessione assente. Controlla la rete e riprova.',
  'auth/user-disabled': 'Questo account è stato disattivato. Scrivi a info@cerottino.it.',
  'auth/operation-not-allowed': 'L\'accesso con email non è ancora attivo. Usa Google per ora.',
  'auth/requires-recent-login': 'Per sicurezza conferma di nuovo la tua identità e riprova.',
  'auth/expired-action-code': 'Il link è scaduto. Chiedine uno nuovo dall\'app.',
  'auth/invalid-action-code': 'Il link non è valido o è già stato usato. Chiedine uno nuovo dall\'app.',
  'auth/unauthorized-continue-uri': 'Configurazione del link non valida (dominio non autorizzato).',
  'auth/credential-already-in-use': 'Questo accesso è già collegato a un altro account.',
  'auth/account-exists-with-different-credential': 'Esiste già un account con questa email, creato con un altro metodo di accesso.',
  'auth/user-mismatch': 'Hai confermato con un account diverso da quello con cui sei dentro.',
  'auth/missing-continue-uri': 'Configurazione del link non valida.',
};
export function messaggioErrore(e) {
  const code = typeof e === 'string' ? e : e?.code;
  return MESSAGGI[code] || 'Qualcosa non ha funzionato. Riprova tra poco.';
}

// Nome leggibile di un metodo di accesso.
export function nomeMetodo(providerId) {
  return { 'password': 'Email e password', 'google.com': 'Google', 'apple.com': 'Apple' }[providerId] || providerId || '';
}

// Metodi collegati all'account (dai providerData di Firebase), senza doppioni, in ordine fisso.
export function metodiAccesso(providerData) {
  const ordine = ['password', 'google.com', 'apple.com'];
  const ids = [...new Set((providerData || []).map(p => p?.providerId).filter(Boolean))];
  return ids.sort((a, b) => (ordine.indexOf(a) + 1 || 99) - (ordine.indexOf(b) + 1 || 99));
}

// Con quale metodo chiedere di confermare l'identità (prima di eliminare l'account o cambiare
// password/email): quello usato per entrare, se è ancora collegato, altrimenti il primo.
export function metodoPerConferma(providerData, signInProvider) {
  const m = metodiAccesso(providerData);
  if (signInProvider && m.includes(signInProvider)) return signInProvider;
  return m[0] || '';
}

// Chi entra con email e password deve aver confermato l'email (lo controllano anche le regole).
export function serveVerifica(user) {
  if (!user) return false;
  const m = metodiAccesso(user.providerData);
  return m.length > 0 && m.every(id => id === 'password') && !user.emailVerified;
}

// Parametri dei link nelle email di Firebase: dopo il link si torna all'accesso di Cerottino.
export const URL_RITORNO = 'https://www.cerottino.it/login.html';
export function impostazioniLink(url = URL_RITORNO) {
  return { url, handleCodeInApp: false };
}

// F-07: le email dell'account partono dalla nostra funzione emailAccount (link su www.cerottino.it).
// Ritorna true se la funzione l'ha mandata; false se non è disponibile (non pubblicata, SMTP non
// configurato, rete) e allora si usa l'email standard di Firebase. "Troppe richieste" invece è un errore.
export const URL_EMAIL_ACCOUNT = 'https://europe-west1-farmacia-di-casa-eu.cloudfunctions.net/emailAccount';
export async function inviaEmailAccount(tipo, { utente = null, email = '', nuova = '' } = {}, fa = fetch) {
  if (typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return false;   // prove e emulatori
  try {
    const h = { 'Content-Type': 'application/json' };
    if (utente) h.Authorization = 'Bearer ' + await utente.getIdToken();
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = ctrl && setTimeout(() => ctrl.abort(), 12000);
    const r = await fa(URL_EMAIL_ACCOUNT, { method: 'POST', headers: h, body: JSON.stringify({ data: { tipo, email, nuova } }), signal: ctrl?.signal });
    if (t) clearTimeout(t);
    const j = await r.json().catch(() => ({}));
    if (r.ok && j?.result?.ok) return true;
    if (j?.error?.status === 'RESOURCE_EXHAUSTED') { const e = new Error('troppe'); e.code = 'auth/too-many-requests'; throw e; }
    return false;
  } catch (e) {
    if (e?.code === 'auth/too-many-requests') throw e;
    return false;
  }
}

// Modalità dei link nelle email (pagina azione.html, se impostata come "URL azione" in console).
export const AZIONI = ['resetPassword', 'verifyEmail', 'recoverEmail', 'verifyAndChangeEmail'];
export function leggiAzione(search) {
  const q = new URLSearchParams(search || '');
  const mode = q.get('mode');
  const oobCode = q.get('oobCode');
  if (!AZIONI.includes(mode) || !oobCode) return null;
  let continua = q.get('continueUrl') || '';
  // Si torna solo a pagine di Cerottino, mai a un sito esterno.
  try {
    const u = new URL(continua);
    if (!['www.cerottino.it', 'cerottino.it', 'wowak83-coder.github.io'].includes(u.hostname) || u.protocol !== 'https:') continua = '';
  } catch { continua = ''; }
  return { mode, oobCode, continua: continua || URL_RITORNO, lang: q.get('lang') || 'it' };
}
