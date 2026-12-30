// Condivisione in famiglia (F-02): funzioni senza Firebase, così si provano con "npm test".
// Il proprietario di un profilo crea un invito (codice di 8 caratteri, vale 7 giorni, una volta sola);
// chi lo riceve lo scrive in Profili → "Ho un codice di invito" e da allora segue quel profilo.
// I dati restano nell'account del proprietario; le regole (firestore.rules, storage.rules) lo controllano.

// Niente I, O, 0 e 1: si confondono quando il codice si detta a voce o si ricopia.
export const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const LUNGHEZZA_CODICE = 8;
export const GIORNI_INVITO = 7;
export const RUOLI = {
  modifica: { nome: 'Può modificare', descrizione: 'vede e modifica terapie e documenti, e i farmaci delle sue terapie' },
  lettura: { nome: 'Solo da vedere', descrizione: 'vede terapie, documenti e i farmaci delle sue terapie, senza modificarli' },
};

export function nuovoCodice(casuali = n => crypto.getRandomValues(new Uint8Array(n))) {
  // 256 è multiplo di 32: ogni carattere ha la stessa probabilità.
  return [...casuali(LUNGHEZZA_CODICE)].map(b => ALFABETO[b % ALFABETO.length]).join('');
}

// Toglie spazi e trattini, maiuscole; null se non è un codice valido.
export function normalizzaCodice(s) {
  const c = String(s || '').toUpperCase().replace(/[\s-]+/g, '');
  return new RegExp(`^[${ALFABETO}]{${LUNGHEZZA_CODICE}}$`).test(c) ? c : null;
}

// Codice da un link https://www.cerottino.it/?invito=ABCD2345
export function codiceDaUrl(search) {
  try { return normalizzaCodice(new URLSearchParams(search).get('invito')); } catch { return null; }
}

export function linkInvito(codice) {
  return `https://www.cerottino.it/?invito=${codice}`;
}

export function testoInvito({ daNome, nomeProfilo, codice, ruolo }) {
  return `${daNome || 'Un familiare'} ti invita a seguire il profilo "${nomeProfilo}" su Cerottino `
    + `(${RUOLI[ruolo]?.descrizione || RUOLI.lettura.descrizione}).\n\n`
    + `Apri Cerottino → Profili → "Ho un codice di invito" e scrivi: ${codice}\n`
    + `Oppure apri ${linkInvito(codice)}\n\nIl codice vale ${GIORNI_INVITO} giorni e si usa una volta sola.`;
}

// "Invita in casa" (F-32 parte 4): chi vive in casa vede l'armadietto e tutti i profili, e li può modificare.
export function testoInvitoCasa({ daNome, codice }) {
  return `${daNome || 'Un familiare'} ti invita nella sua casa su Cerottino: vedrete lo stesso armadietto `
    + `e tutti i profili di casa, e le dosi di ognuno faranno calare le stesse scorte.\n\n`
    + `Apri Cerottino → Profili → "Ho un codice di invito" e scrivi: ${codice}\n`
    + `Oppure apri ${linkInvito(codice)}\n\nIl codice vale ${GIORNI_INVITO} giorni e si usa una volta sola.`;
}

// Profili di casa da allineare: per ogni profilo, i membri di casa che mancano (o non hanno 'modifica').
// membriCasa: [{ uid, nome }]. Restituisce [{ profiloId, campi }] con i campi da scrivere (membri.X, membriNomi.X).
export function allineaMembriCasa(profili = [], membriCasa = []) {
  const out = [];
  for (const p of profili) {
    const campi = {};
    for (const m of membriCasa) {
      if (!m?.uid) continue;
      if ((p.membri || {})[m.uid] !== 'modifica') campi[`membri.${m.uid}`] = 'modifica';
      const nome = String(m.nome || '').slice(0, 80);
      if (nome && (p.membriNomi || {})[m.uid] !== nome) campi[`membriNomi.${m.uid}`] = nome;
    }
    if (Object.keys(campi).length) out.push({ profiloId: p.id, campi });
  }
  return out;
}

// 'non-trovato' | 'tuo' | 'usato' | 'scaduto' | 'gia-membro' | 'ok'
export function statoInvito(inv, { uid, adessoMs = Date.now(), condivisi = [] } = {}) {
  if (!inv) return 'non-trovato';
  if (inv.owner === uid) return 'tuo';
  if (condivisi.some(c => c.owner === inv.owner && c.profiloId === inv.profiloId)) return 'gia-membro';
  if (inv.usato) return 'usato';
  const scade = typeof inv.scade?.toMillis === 'function' ? inv.scade.toMillis() : Number(inv.scade);
  if (!(scade > adessoMs)) return 'scaduto';
  return 'ok';
}

export const MESSAGGI_INVITO = {
  'non-trovato': 'Codice non trovato: controlla di averlo scritto bene.',
  tuo: 'Questo invito l\'hai creato tu: mandalo alla persona che vuoi invitare.',
  usato: 'Questo codice è già stato usato. Chiedi un invito nuovo.',
  scaduto: 'Questo codice è scaduto. Chiedi un invito nuovo.',
  'gia-membro': 'Segui già questo profilo.',
};

export function chiaveCondiviso(owner, profiloId) { return `${owner}_${profiloId}`; }

// Nome da mostrare agli altri: il nome dell'account, altrimenti la parte prima della @ dell'email.
export function nomeVisibile(user) {
  const n = String(user?.displayName || '').trim() || String(user?.email || '').split('@')[0];
  return (n || 'Un familiare').slice(0, 60);
}

// Membri di un profilo da mostrare al proprietario: [{ uid, nome, ruolo }], in ordine di nome.
export function elencoMembri(profilo) {
  const m = profilo?.membri || {}, nomi = profilo?.membriNomi || {};
  return Object.keys(m).map(u => ({ uid: u, nome: nomi[u] || 'Familiare', ruolo: m[u] }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
}

// Il proprietario toglie un membro da un profilo: va cancellato anche il segno users/{owner}/membri/{m}
// se il membro non segue più nessun altro profilo dello stesso proprietario.
export function restaMembro(profiliPropri, membro, profiloTolto) {
  return profiliPropri.some(p => p.id !== profiloTolto && (p.membri || {})[membro]);
}
