// Esportazione completa dei dati (diritto alla portabilità, art. 20 GDPR): un file ZIP con
// tutti i profili, farmaci, terapie (con lo storico delle dosi), documenti e i loro allegati.
// Gratis per tutti. Funzioni senza Firebase, così si provano con "npm test".

import { volteAlGiorno, maxGiornoDi, descriviFrequenza } from './calcoli.js';
import { normalizza as normalizzaAppuntamento } from './agenda.js';
import { cifraVoce, decifraVoce, EXTRA_AES } from './zipcifrato.js';

// Riga "Farmaci e dosi" del CSV: al bisogno, a scalare (fase per fase) o a orari fissi.
export function descriviDose(m) {
  const nome = m.nome || m.medId;
  if (m.bisogno) return `${nome}: al bisogno x ${m.posQxDose}, ${maxGiornoDi(m) ? `max ${maxGiornoDi(m)} in 24 ore` : 'senza massimo'}${parseFloat(m.intervalloOre) > 0 ? `, ogni ${m.intervalloOre} ore` : ''}`;
  if (m.fasi?.length) return `${nome}: a scalare ` + m.fasi.map((f, i) => {
    const orari = Array.isArray(f.orari) ? f.orari : m.alarms || [];
    return `fase ${i + 1} ${parseInt(f.giorni) || 1} gg ${orari.length}/giorno x ${f.q}${orari.length ? ' ore ' + orari.join(' ') : ''}`;
  }).join('; ');
  return `${nome}: ${volteAlGiorno(m)}/giorno x ${m.posQxDose}${(m.alarms || []).length ? ' ore ' + m.alarms.join(' ') : ''}`;
}

// ---- ZIP (senza compressione: foto e PDF sono già compressi) ----
const TABELLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(dati) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < dati.length; i++) c = TABELLA_CRC[(c ^ dati[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
const testoInByte = s => new TextEncoder().encode(s);

// file: [{ nome: 'cartella/file.ext', dati: Uint8Array | string }] → Uint8Array del file .zip
export function creaZip(file, data = new Date()) {
  const ora = (data.getHours() << 11) | (data.getMinutes() << 5) | (data.getSeconds() >> 1);
  const giorno = ((data.getFullYear() - 1980) << 9) | ((data.getMonth() + 1) << 5) | data.getDate();
  const locali = [], centrali = [];
  let offset = 0;
  for (const f of file) {
    const nome = testoInByte(f.nome);
    const dati = typeof f.dati === 'string' ? testoInByte(f.dati) : f.dati;
    // Voce già cifrata con AES (cifraVoce): metodo 99, CRC 0 (AE-2), campo extra AES, bit "cifrato".
    const aes = !!f.aes, extra = aes ? EXTRA_AES : new Uint8Array(0);
    const crc = aes ? 0 : crc32(dati), metodo = aes ? 99 : 0, flag = 0x0800 | (aes ? 1 : 0), versione = aes ? 51 : 20;
    const reale = aes ? f.originali : dati.length;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, versione, true); h.setUint16(6, flag, true);   // UTF-8
    h.setUint16(8, metodo, true); h.setUint16(10, ora, true); h.setUint16(12, giorno, true);
    h.setUint32(14, crc, true); h.setUint32(18, dati.length, true); h.setUint32(22, reale, true);
    h.setUint16(26, nome.length, true); h.setUint16(28, extra.length, true);
    locali.push(new Uint8Array(h.buffer), nome, extra, dati);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, versione, true); c.setUint16(6, versione, true); c.setUint16(8, flag, true);
    c.setUint16(10, metodo, true); c.setUint16(12, ora, true); c.setUint16(14, giorno, true);
    c.setUint32(16, crc, true); c.setUint32(20, dati.length, true); c.setUint32(24, reale, true);
    c.setUint16(28, nome.length, true); c.setUint16(30, extra.length, true); c.setUint32(42, offset, true);
    centrali.push(new Uint8Array(c.buffer), nome, extra);
    offset += 30 + nome.length + extra.length + dati.length;
  }
  const dimCentrale = centrali.reduce((s, b) => s + b.length, 0);
  const fine = new DataView(new ArrayBuffer(22));
  fine.setUint32(0, 0x06054b50, true);
  fine.setUint16(8, file.length, true); fine.setUint16(10, file.length, true);
  fine.setUint32(12, dimCentrale, true); fine.setUint32(16, offset, true);
  const parti = [...locali, ...centrali, new Uint8Array(fine.buffer)];
  const out = new Uint8Array(parti.reduce((s, b) => s + b.length, 0));
  let p = 0;
  for (const b of parti) { out.set(b, p); p += b.length; }
  return out;
}

// ZIP protetto da password (AES-256): tutto lo ZIP normale dentro un unico file cifrato, così
// senza password non si vedono nemmeno i nomi dei profili e dei documenti.
export const NOME_INTERNO = 'cerottino-dati.zip';
export async function creaZipProtetto(file, password, data = new Date()) {
  const interno = creaZip(file, data);
  return creaZip([{ nome: NOME_INTERNO, dati: await cifraVoce(interno, password), aes: true, originali: interno.length }], data);
}

// ---- CSV (separatore ";" e BOM, così Excel in italiano lo apre bene) ----
export function csv(righe, colonne) {
  const cella = v => {
    const s = v == null ? '' : Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v);
    // Una cella che inizia con = + - @ (o tab/a capo) diventerebbe una formula in Excel (LIM-071): apostrofo davanti.
    const t = typeof v !== 'number' && /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
    return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return '﻿' + [colonne.map(c => c[1]).join(';'), ...righe.map(r => colonne.map(c => cella(r[c[0]])).join(';'))].join('\r\n') + '\r\n';
}

// Nome sicuro per un file o una cartella (niente barre, caratteri strani o nomi troppo lunghi).
export function nomeSicuro(s, riserva = 'senza-nome') {
  const n = String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 _.-]+/g, ' ').trim().replace(/\s+/g, '-').replace(/^[.-]+/, '').slice(0, 60);
  return n || riserva;
}

// Nome della cartella di ogni profilo nello ZIP (unico, nello stesso ordine dei profili).
export function cartelleProfili(profili) {
  const usati = new Set();
  return profili.map(p => {
    let base = nomeSicuro(p.nome, 'profilo'), n = base, i = 2;
    while (usati.has(n)) n = `${base}-${i++}`;
    usati.add(n);
    return n;
  });
}

// Nome nello ZIP di ogni file allegato: <cartella>/documenti/<data>-<titolo>[-2].<pdf|jpg>.
// esiste (facoltativo) serve solo per leggere le esportazioni di prima del 18/12/2026, che non
// scrivevano il nome nel JSON e saltavano i file non scaricati senza "consumare" il nome.
export function nomiAllegati(profili, esiste = null) {
  const dirs = cartelleProfili(profili.map(p => p.profilo));
  const usati = new Set();
  const out = [];
  profili.forEach(({ profilo, documenti = [] }, i) => {
    for (const doc of documenti) {
      (doc.allegati || []).forEach((a, indice) => {
        if (!a?.path && !a?.file) return;
        const base = `${dirs[i]}/documenti/${doc.data || 'senza-data'}-${nomeSicuro(doc.titolo, 'documento')}`;
        const ext = a.tipo === 'pdf' ? 'pdf' : 'jpg';
        let k = 1, finale = base;
        while (usati.has(finale)) finale = `${base}-${++k}`;
        const nome = `${finale}.${ext}`;
        if (esiste && !esiste(nome)) return;
        usati.add(finale);
        out.push({ profiloId: profilo.id, docId: doc.id, indice, allegato: a, nome });
      });
    }
  });
  return out;
}

// profili: [{ profilo, medicinali, terapie, documenti }] → [{ nome, dati }] (senza gli allegati)
// allegati: dove mettere ogni file allegato nello ZIP (il JSON lo riporta in allegati[].file).
export function fileEsportazione(profili, { account = {}, adesso = new Date() } = {}) {
  const file = [];
  const dirs = cartelleProfili(profili.map(p => p.profilo));
  const allegati = nomiAllegati(profili);
  const nomeDi = new Map(allegati.map(x => [`${x.profiloId}/${x.docId}/${x.indice}`, x.nome]));
  profili = profili.map(p => ({ ...p, documenti: (p.documenti || []).map(d => ({ ...d,
    allegati: (d.allegati || []).map((a, i) => { const n = nomeDi.get(`${p.profilo.id}/${d.id}/${i}`); return n ? { ...a, file: n } : a; }) })) }));
  const indice = [];
  for (const [i, { profilo, medicinali = [], terapie = [], documenti = [], appuntamenti = [] }] of profili.entries()) {
    const dir = dirs[i];
    indice.push({ dir, profilo });
    file.push({ nome: `${dir}/farmaci.csv`, dati: csv(medicinali, [['nome', 'Nome'], ['principio', 'Principio attivo'], ['confezione', 'Confezione'],
      ['aic', 'AIC'], ['quantita', 'Quantità'], ['unita', 'Unità'], ['scadenza', 'Scadenza'], ['lotto', 'Lotto'], ['ricetta', 'Con ricetta'], ['note', 'Note']]) });
    file.push({ nome: `${dir}/terapie.csv`, dati: csv(terapie.map(t => ({ ...t,
      farmaci: (t.medicinali || []).map(descriviDose).join(' | '), quando: descriviFrequenza(t.frequenza) })),
      [['nome', 'Nome'], ['inizio', 'Inizio'], ['fine', 'Fine'], ['cronica', 'Continuativa'], ['quando', 'Quando'], ['attiva', 'Attiva'], ['farmaci', 'Farmaci e dosi'], ['note', 'Note']]) });
    file.push({ nome: `${dir}/documenti.csv`, dati: csv(documenti.map(d => ({ ...d, file: (d.allegati || []).length })),
      [['tipo', 'Tipo'], ['titolo', 'Titolo'], ['data', 'Data'], ['medico', 'Medico o struttura'], ['validoFino', 'Valido fino al'], ['note', 'Note'], ['file', 'File allegati']]) });
    // Agenda (F-12): solo se c'è qualcosa, così le copie di chi non la usa restano come prima.
    if (appuntamenti.length) file.push({ nome: `${dir}/agenda.csv`, dati: csv(appuntamenti.map(a => ({ ...a,
      portare: [...(a.portare || []), ...(a.digiuno ? ['digiuno'] : [])].join(', '),
      domande: (a.domande || []).map(q => (q.fatta ? '[x] ' : '[ ] ') + q.testo + (q.risposta ? ' → ' + q.risposta : '')).join(' | ') })),
      [['data', 'Data'], ['ora', 'Ora'], ['tipo', 'Tipo'], ['titolo', 'Titolo'], ['luogo', 'Luogo'], ['medico', 'Medico o struttura'],
        ['portare', 'Da portare'], ['domande', 'Domande'], ['esito', "Com'è andata"], ['note', 'Note']]) });
  }
  file.unshift({ nome: 'cerottino-dati.json', dati: JSON.stringify({
    formato: 'cerottino-esportazione', versione: 1, creato: adesso.toISOString(), account,
    profili: profili.map(({ profilo, medicinali, terapie, documenti, appuntamenti }) => ({ ...senzaFamiglia(profilo), medicinali, terapie, documenti,
      ...(appuntamenti?.length ? { appuntamenti } : {}) })),
  }, null, 2) });
  file.unshift({ nome: 'LEGGIMI.txt', dati: [
    'Esportazione dei dati di Cerottino',
    `Creata il ${adesso.toLocaleString('it-IT')}`,
    '',
    'cerottino-dati.json  tutti i dati, completi (anche lo storico delle dosi), in formato leggibile da altri programmi',
    ...indice.map(({ dir, profilo }) => `${dir}/  profilo "${profilo.nome}": farmaci.csv, terapie.csv, documenti.csv e i file allegati in documenti/`),
    '',
    'I file .csv si aprono con Excel, Numbers o Fogli Google.',
    'Attenzione: questo file contiene dati sanitari. Conservalo in un posto sicuro.',
  ].join('\r\n') });
  return { file, allegati, cartellaDi: Object.fromEntries(indice.map(({ dir, profilo }) => [profilo.id, dir])) };
}

// ---- IMPORTAZIONE ----

// Legge uno ZIP: quelli fatti da Cerottino (senza compressione) e quelli ricompressi da
// Finder, Esplora risorse o Android (deflate). → Map nome → Uint8Array
// Con password: legge anche gli ZIP AES-256 (i nostri e quelli di 7-Zip o Keka, senza compressione o deflate).
// Senza password su uno ZIP cifrato: errore con code 'password-richiesta'.
// Se lo ZIP contiene solo lo ZIP interno dell'esportazione protetta, restituisce il contenuto di quello.
export async function leggiZip(bytes, password = null) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let fine = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) { fine = i; break; }
  }
  if (fine < 0) throw new Error('non è un file ZIP');
  const quanti = v.getUint16(fine + 10, true);
  let p = v.getUint32(fine + 16, true);
  const dec = new TextDecoder();
  const out = new Map();
  for (let n = 0; n < quanti; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('ZIP danneggiato');
    const flag = v.getUint16(p + 8, true);
    let metodo = v.getUint16(p + 10, true);
    const compresso = v.getUint32(p + 20, true);
    const lNome = v.getUint16(p + 28, true), lExtra = v.getUint16(p + 30, true), lComm = v.getUint16(p + 32, true);
    const offset = v.getUint32(p + 42, true);
    const nome = dec.decode(bytes.subarray(p + 46, p + 46 + lNome));
    p += 46 + lNome + lExtra + lComm;
    if (nome.endsWith('/') || nome.startsWith('__MACOSX/')) continue;
    const inizio = offset + 30 + v.getUint16(offset + 26, true) + v.getUint16(offset + 28, true);
    let dati = bytes.subarray(inizio, inizio + compresso);
    if (flag & 1) {
      if (metodo !== 99) throw new Error('cifratura ZIP non supportata: serve AES');
      if (!password) throw Object.assign(new Error('ZIP protetto da password'), { code: 'password-richiesta' });
      metodo = metodoAes(bytes.subarray(p - lExtra - lComm, p - lComm));
      dati = await decifraVoce(dati, password);
    }
    if (metodo === 0) out.set(nome, dati);
    else if (metodo === 8) out.set(nome, await sgonfia(dati));
    else throw new Error('compressione ZIP non supportata');
  }
  if (out.size === 1 && out.has(NOME_INTERNO)) return leggiZip(out.get(NOME_INTERNO));
  return out;
}
// Metodo di compressione vero di una voce AES, dal campo extra 0x9901.
function metodoAes(extra) {
  const v = new DataView(extra.buffer, extra.byteOffset, extra.byteLength);
  for (let i = 0; i + 4 <= extra.length;) {
    const id = v.getUint16(i, true), n = v.getUint16(i + 2, true);
    if (id === 0x9901 && n >= 7) return v.getUint16(i + 9, true);
    i += 4 + n;
  }
  throw new Error('ZIP cifrato non riconosciuto');
}
async function sgonfia(dati) {
  const s = new Blob([dati]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

// Cerca cerottino-dati.json (anche dentro una cartella, se lo ZIP è stato rifatto) e lo controlla.
// → { profili: [{ profilo, medicinali, terapie, documenti }], fileAllegato(profiloId, docId, indice) → Uint8Array|null }
export function leggiEsportazione(mappa) {
  const nomeJson = [...mappa.keys()].find(n => n === 'cerottino-dati.json' || n.endsWith('/cerottino-dati.json'));
  if (!nomeJson) throw new Error('nel file non c\'è cerottino-dati.json: scegli lo ZIP creato da "Esporta tutti i miei dati"');
  const radice = nomeJson.slice(0, nomeJson.length - 'cerottino-dati.json'.length);
  let j;
  try { j = JSON.parse(new TextDecoder().decode(mappa.get(nomeJson))); } catch { throw new Error('cerottino-dati.json non è leggibile'); }
  if (j?.formato !== 'cerottino-esportazione') throw new Error('il file non è un\'esportazione di Cerottino');
  if (Number(j.versione) > 1) throw new Error('esportazione di una versione più nuova: aggiorna l\'app');
  if (Number(j.versione) !== 1) throw new Error('versione del file non riconosciuta: scegli lo ZIP creato da "Esporta tutti i miei dati"');
  const profili = (Array.isArray(j.profili) ? j.profili : []).map(p => {
    const { medicinali = [], terapie = [], documenti = [], appuntamenti = [], ...profilo } = p || {};
    // Un file modificato a mano non deve rompere l'app (LIM-067): terapie senza createdAt sparirebbero
    // dall'elenco (ordinato per createdAt), appuntamenti con campi strani bloccherebbero l'Agenda.
    const ora = Date.now();
    return { profilo, medicinali: lista(medicinali),
      terapie: lista(terapie).map(t => Number.isFinite(t.createdAt) || t.createdAt?.seconds ? t : { ...t, createdAt: ora }),
      documenti: lista(documenti),
      appuntamenti: lista(appuntamenti).map(a => {
        const n = normalizzaAppuntamento(a);
        return n.data ? { ...n, id: a.id, createdAt: Number.isFinite(a.createdAt) ? a.createdAt : ora, updatedAt: ora } : null;
      }).filter(Boolean) };
  }).filter(p => typeof p.profilo.nome === 'string' && p.profilo.nome.trim());
  const nuovo = profili.some(p => p.documenti.some(d => (d.allegati || []).some(a => a?.file)));
  const elenco = nomiAllegati(profili, nuovo ? null : n => mappa.has(radice + n));
  const perChiave = new Map(elenco.map(x => [`${x.profiloId}/${x.docId}/${x.indice}`, x.allegato?.file || x.nome]));
  return {
    creato: j.creato || '',
    profili,
    fileAllegato(profiloId, docId, indice) {
      const n = perChiave.get(`${profiloId}/${docId}/${indice}`);
      return n ? mappa.get(radice + n) || null : null;
    },
  };
}
const lista = a => (Array.isArray(a) ? a : []).filter(x => x && typeof x === 'object' && typeof x.id === 'string' && x.id && !x.id.includes('/'));

// Riepilogo per la conferma prima di importare.
export function riepilogoImport(profili) {
  const somma = f => profili.reduce((s, p) => s + f(p), 0);
  return {
    profili: profili.length,
    farmaci: somma(p => p.medicinali.length),
    terapie: somma(p => p.terapie.length),
    documenti: somma(p => p.documenti.length),
    appuntamenti: somma(p => (p.appuntamenti || []).length),
    file: somma(p => p.documenti.reduce((s, d) => s + (d.allegati || []).length, 0)),
  };
}

// I numeri del JSON tornano numeri; i Timestamp di Firestore esportati come { seconds, nanoseconds }
// diventano millisecondi (l'app usa già Date.now() per createdAt e updatedAt).
export function puliscoDati(o) {
  if (Array.isArray(o)) return o.map(puliscoDati);
  if (o && typeof o === 'object') {
    const k = Object.keys(o);
    if (k.length === 2 && typeof o.seconds === 'number' && typeof o.nanoseconds === 'number') return o.seconds * 1000 + Math.round(o.nanoseconds / 1e6);
    return Object.fromEntries(k.map(x => [x, puliscoDati(o[x])]));
  }
  return o;
}

// Campi della condivisione in famiglia (F-02): valgono solo nell'account dove sono nati.
// Non vanno nella copia e non si rimettono importandola, altrimenti chi seguiva il profilo
// avrebbe accesso anche alla copia in un altro account (BUG-47).
export const CAMPI_FAMIGLIA = ['membri', 'membriNomi', 'invito'];
export function senzaFamiglia(profilo) {
  const p = { ...(profilo || {}) };
  for (const k of CAMPI_FAMIGLIA) delete p[k];
  return p;
}
