// Esportazione completa dei dati (diritto alla portabilità, art. 20 GDPR): un file ZIP con
// tutti i profili, farmaci, terapie (con lo storico delle dosi), documenti e i loro allegati.
// Gratis per tutti. Funzioni senza Firebase, così si provano con "npm test".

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
    const crc = crc32(dati);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);   // UTF-8
    h.setUint16(8, 0, true); h.setUint16(10, ora, true); h.setUint16(12, giorno, true);
    h.setUint32(14, crc, true); h.setUint32(18, dati.length, true); h.setUint32(22, dati.length, true);
    h.setUint16(26, nome.length, true); h.setUint16(28, 0, true);
    locali.push(new Uint8Array(h.buffer), nome, dati);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint16(10, 0, true); c.setUint16(12, ora, true); c.setUint16(14, giorno, true);
    c.setUint32(16, crc, true); c.setUint32(20, dati.length, true); c.setUint32(24, dati.length, true);
    c.setUint16(28, nome.length, true); c.setUint32(42, offset, true);
    centrali.push(new Uint8Array(c.buffer), nome);
    offset += 30 + nome.length + dati.length;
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

// ---- CSV (separatore ";" e BOM, così Excel in italiano lo apre bene) ----
export function csv(righe, colonne) {
  const cella = v => {
    const s = v == null ? '' : Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + [colonne.map(c => c[1]).join(';'), ...righe.map(r => colonne.map(c => cella(r[c[0]])).join(';'))].join('\r\n') + '\r\n';
}

// Nome sicuro per un file o una cartella (niente barre, caratteri strani o nomi troppo lunghi).
export function nomeSicuro(s, riserva = 'senza-nome') {
  const n = String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 _.-]+/g, ' ').trim().replace(/\s+/g, '-').replace(/^[.-]+/, '').slice(0, 60);
  return n || riserva;
}

// profili: [{ profilo, medicinali, terapie, documenti }] → [{ nome, dati }] (senza gli allegati)
export function fileEsportazione(profili, { account = {}, adesso = new Date() } = {}) {
  const file = [];
  const usati = new Set();
  const cartella = p => {
    let base = nomeSicuro(p.nome, 'profilo'), n = base, i = 2;
    while (usati.has(n)) n = `${base}-${i++}`;
    usati.add(n);
    return n;
  };
  const indice = [];
  for (const { profilo, medicinali = [], terapie = [], documenti = [] } of profili) {
    const dir = cartella(profilo);
    indice.push({ dir, profilo });
    file.push({ nome: `${dir}/farmaci.csv`, dati: csv(medicinali, [['nome', 'Nome'], ['principio', 'Principio attivo'], ['confezione', 'Confezione'],
      ['aic', 'AIC'], ['quantita', 'Quantità'], ['unita', 'Unità'], ['scadenza', 'Scadenza'], ['lotto', 'Lotto'], ['ricetta', 'Con ricetta'], ['note', 'Note']]) });
    file.push({ nome: `${dir}/terapie.csv`, dati: csv(terapie.map(t => ({ ...t,
      farmaci: (t.medicinali || []).map(m => `${m.nome || m.medId}: ${m.posDosi}/giorno x ${m.posQxDose}${(m.alarms || []).length ? ' ore ' + m.alarms.join(' ') : ''}`).join(' | ') })),
      [['nome', 'Nome'], ['inizio', 'Inizio'], ['fine', 'Fine'], ['cronica', 'Continuativa'], ['attiva', 'Attiva'], ['farmaci', 'Farmaci e dosi'], ['note', 'Note']]) });
    file.push({ nome: `${dir}/documenti.csv`, dati: csv(documenti.map(d => ({ ...d, file: (d.allegati || []).length })),
      [['tipo', 'Tipo'], ['titolo', 'Titolo'], ['data', 'Data'], ['medico', 'Medico o struttura'], ['validoFino', 'Valido fino al'], ['note', 'Note'], ['file', 'File allegati']]) });
  }
  file.unshift({ nome: 'cerottino-dati.json', dati: JSON.stringify({
    formato: 'cerottino-esportazione', versione: 1, creato: adesso.toISOString(), account,
    profili: profili.map(({ profilo, medicinali, terapie, documenti }) => ({ ...profilo, medicinali, terapie, documenti })),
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
  return { file, cartellaDi: Object.fromEntries(indice.map(({ dir, profilo }) => [profilo.id, dir])) };
}
