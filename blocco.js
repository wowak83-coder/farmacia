// Blocco dell'app con Face ID / Touch ID / impronta (o codice del telefono): funzioni senza plugin,
// così si possono provare con "npm test". La parte nativa è in index.html.
//
// Impostazioni (solo su questo dispositivo, in localStorage):
//   farm_blocco         "1" se il blocco è attivo
//   farm_blocco_attesa  secondi in background prima di richiedere lo sblocco (0, 60, 300)

export const ATTESE = [
  { s: 0, nome: 'Subito' },
  { s: 60, nome: 'Dopo 1 minuto' },
  { s: 300, nome: 'Dopo 5 minuti' },
];
export const ATTESA_PREDEFINITA = 60;

export function leggiAttesa(valore) {
  const n = Number(valore);
  return ATTESE.some(a => a.s === n) && valore !== null && valore !== '' ? n : ATTESA_PREDEFINITA;
}

// L'app è rimasta in background da "nascostaDa" (ms) ad "adesso" (ms): va bloccata?
// Se non sappiamo quando è andata in background (null) blocchiamo per sicurezza.
export function deveBloccare({ attivo, nascostaDa, adesso, attesaS }) {
  if (!attivo) return false;
  if (nascostaDa == null || !Number.isFinite(nascostaDa)) return true;
  const trascorso = adesso - nascostaDa;
  if (trascorso < 0) return true;   // orologio spostato all'indietro: meglio chiedere
  return trascorso >= attesaS * 1000;
}

// Nome da mostrare per il tipo di sblocco offerto dal telefono.
// biometryType del plugin: 1 Touch ID, 2 Face ID (iPhone); 3 impronta, 4 volto, 5 iride,
// 6 più di uno (Android); 7 solo codice / PIN / sequenza del dispositivo.
export function nomeSblocco(biometryType) {
  if (biometryType === 2) return 'Face ID';
  if (biometryType === 1) return 'Touch ID';
  if (biometryType === 3) return 'impronta';
  if (biometryType === 4) return 'riconoscimento del volto';
  if (biometryType === 5) return 'riconoscimento dell\'iride';
  if (biometryType === 6) return 'impronta o volto';
  return 'codice del telefono';
}

// L'utente (o il sistema) ha annullato la richiesta? Non è un errore da mostrare.
// Codici del plugin: 11 annullato dall'app, 15 dal sistema, 16 dall'utente.
export function eAnnullato(err) {
  if (['11', '15', '16'].includes(String(err?.code ?? ''))) return true;
  return /cancel/i.test(String(err?.message ?? ''));
}

// ---- Sul sito: lo stesso blocco con l'impronta, il volto o il PIN del dispositivo (WebAuthn) ----
// Si crea una passkey "Cerottino" legata a questo dispositivo, che serve solo a chiedere al sistema
// "è il proprietario?". Niente va al server: l'id della passkey resta in localStorage (farm_blocco_web)
// e l'impronta o il volto non escono mai dal dispositivo. Come nell'app, è un velo sui dati di chi è
// già entrato, non una password in più.
export const CHIAVE_WEB = 'farm_blocco_web';

export async function webDisponibile(w = globalThis) {
  try {
    const P = w.PublicKeyCredential;
    return !!(P && w.navigator?.credentials && await P.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch { return false; }
}

const casuali = (w, n) => w.crypto.getRandomValues(new Uint8Array(n));
export const inBase64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const daBase64 = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

// Il sistema ha davvero verificato la persona (flag UV dei dati dell'autenticatore)?
export function verificatoDaiDati(dati) {
  const d = new Uint8Array(dati || []);
  return d.length > 32 && (d[32] & 0x04) !== 0;
}

// Crea la passkey del blocco e restituisce il suo id (da salvare in CHIAVE_WEB).
export async function webCrea(w = globalThis) {
  const c = await w.navigator.credentials.create({ publicKey: {
    challenge: casuali(w, 32),
    rp: { name: 'Cerottino' },
    user: { id: casuali(w, 16), name: 'Blocco di Cerottino', displayName: 'Blocco di Cerottino' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
    timeout: 60000, attestation: 'none',
  } });
  if (!c?.rawId) throw new Error('Passkey non creata');
  return inBase64(c.rawId);
}

// Chiede l'impronta, il volto o il PIN per la passkey del blocco. Va chiamata da un tocco (Safari lo vuole).
export async function webVerifica(id, w = globalThis) {
  const c = await w.navigator.credentials.get({ publicKey: {
    challenge: casuali(w, 32),
    allowCredentials: [{ type: 'public-key', id: daBase64(id) }],
    userVerification: 'required', timeout: 60000,
  } });
  if (!c || !verificatoDaiDati(c.response?.authenticatorData)) throw new Error('Verifica non riuscita');
  return true;
}

// Sul sito annullare (o lasciar scadere) la richiesta dà NotAllowedError: non è un errore da mostrare.
export function eAnnullatoWeb(err) { return err?.name === 'NotAllowedError' || err?.name === 'AbortError'; }
