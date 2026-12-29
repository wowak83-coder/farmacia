// Riepilogo PDF per il medico (o il veterinario): terapie, aderenza, storico delle dosi
// e farmaci dell'armadietto di un profilo, per il periodo scelto.
// Con Plus: periodi lunghi (6-12 mesi, grafico per settimana e tabella per mese)
// e un solo PDF con più profili (creaRapportoFamigliaPdf).
import { DocumentoPdf, larghezzaTesto, aCapo } from './pdf.js';
import { perRapporto, nomeTipo } from './agenda.js';
import { storico, aggiungiGiorni, isoLocale, scorteReali, consumoGiornaliero, preseAlBisogno, maxGiornoDi, volteAlGiorno, normalizzaFrequenza, descriviFrequenza } from './calcoli.js';

const ACCENTO = '#1F6F55', GRIGIO = '#5F6863', CHIARO = '#9AA19D', LINEA = '#E6E8E5';
const ROSSO = '#B02A20', AMBRA = '#8A5300';
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const GIORNI_SETT = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
const SINGOLARE = { compresse: 'compressa', capsule: 'capsula', bustine: 'bustina', fiale: 'fiala', cerotti: 'cerotto', pezzi: 'pezzo', erogazioni: 'erogazione', misurini: 'misurino' };

const num = n => String(Math.round((parseFloat(n) || 0) * 10) / 10).replace('.', ',');
const unita = (n, u) => (parseFloat(n) === 1 && SINGOLARE[u]) ? SINGOLARE[u] : (u || '');
const dataLunga = iso => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MESI[m - 1]} ${y}`; };
const dataBreve = iso => { const [y, m, d] = iso.split('-').map(Number); return `${GIORNI_SETT[new Date(y, m - 1, d).getDay()]} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`; };
const dataNum = iso => iso ? iso.split('-').reverse().join('/') : '—';
const meseAnno = s => { if (!s) return '—'; const [y, m] = s.split('-'); return `${m}/${y}`; };
const titolo = s => String(s || '').toLowerCase().replace(/(^|[\s\-(/])([a-zà-ù])/g, (m, a, b) => a + b.toUpperCase());

const coloreAderenza = p => p >= 80 ? ACCENTO : p >= 50 ? AMBRA : ROSSO;
const coloreBarra = p => p >= 0.8 ? ACCENTO : p >= 0.5 ? '#D08A1A' : ROSSO;
const LUNGO = 90;   // oltre questi giorni: grafico per settimana, tabella per mese, storico solo dei giorni con dosi saltate

// Raggruppa i giorni dello storico in blocchi di 7 (l'ultimo può essere più corto).
export function perSettimana(giorni) {
  const out = [];
  for (let i = 0; i < giorni.length; i += 7) {
    const blocco = giorni.slice(i, i + 7);
    out.push({ dal: blocco[0].data, al: blocco[blocco.length - 1].data,
      previste: blocco.reduce((s, g) => s + g.previste, 0), prese: blocco.reduce((s, g) => s + g.prese, 0) });
  }
  return out;
}
// Aderenza per mese di calendario: [{ mese: 'AAAA-MM', previste, prese }]
export function perMese(giorni) {
  const m = new Map();
  for (const g of giorni) {
    const k = g.data.slice(0, 7);
    const v = m.get(k) || { mese: k, previste: 0, prese: 0 };
    v.previste += g.previste; v.prese += g.prese;
    m.set(k, v);
  }
  return [...m.values()];
}

// appuntamenti (facoltativo, Agenda F-12): visite ed esami del periodo con com'è andata, e i prossimi.
export function creaRapportoPdf({ profilo, terapie, medicinali, appuntamenti = null, giorni = 30, adesso = new Date() }) {
  const doc = new DocumentoPdf();
  scriviProfilo(doc, { profilo, terapie, medicinali, appuntamenti, giorni, adesso });
  return doc.salva({ piede: `Cerottino · ${profilo?.nome || ''} · generato il ${dataNum(isoLocale(adesso))}` });
}

// Un solo PDF per più profili: prima pagina con il riassunto, poi una sezione per profilo.
// profili: [{ profilo, terapie, medicinali }]
export function creaRapportoFamigliaPdf({ profili, giorni = 30, adesso = new Date() }) {
  const oggi = isoLocale(adesso);
  const dal = aggiungiGiorni(oggi, -(giorni - 1));
  const doc = new DocumentoPdf();
  const W = doc.larghezzaUtile, X = doc.m;
  doc.rettangolo(X, doc.y, 4, 34, ACCENTO);
  doc.testo(X + 14, doc.y + 15, 'Riepilogo terapie · più profili', { size: 18, bold: true });
  doc.testo(X + 14, doc.y + 31, `Periodo: ${dataLunga(dal)} – ${dataLunga(oggi)} (${giorni} giorni)`, { size: 10, colore: GRIGIO });
  doc.y += 58;
  doc.testo(X, doc.y, 'PROFILO', { size: 9, bold: true, colore: GRIGIO });
  doc.testo(X + W * 0.45, doc.y, 'TERAPIE', { size: 9, bold: true, colore: GRIGIO });
  doc.testo(X + W * 0.62, doc.y, 'ADERENZA', { size: 9, bold: true, colore: GRIGIO });
  doc.y += 6;
  doc.linea(X, doc.y, X + W, doc.y, { colore: LINEA });
  doc.y += 4;
  profili.forEach(({ profilo, terapie, medicinali }) => {
    doc.spazio(22);
    const st = storico(terapie, medicinali, dal, oggi, adesso);
    const inCorso = terapie.filter(t => t.attiva && (t.cronica || !t.fine || t.fine >= oggi)).length;
    doc.testo(X, doc.y + 14, profilo?.nome || 'Profilo', { size: 11, bold: true });
    doc.testo(X + W * 0.45, doc.y + 14, `${inCorso} in corso`, { size: 10, colore: GRIGIO });
    if (st.previste) {
      const t = `${st.percentuale}% (${st.prese}/${st.previste})`;
      doc.testo(X + W * 0.62, doc.y + 14, t, { size: 10, bold: true, colore: coloreAderenza(st.percentuale) });
    } else doc.testo(X + W * 0.62, doc.y + 14, 'nessuna dose prevista', { size: 10, colore: CHIARO });
    doc.y += 22;
    doc.linea(X, doc.y, X + W, doc.y, { colore: '#EEF0ED', spessore: 0.5 });
  });
  profili.forEach(p => { doc.nuovaPagina(); scriviProfilo(doc, { ...p, giorni, adesso }); });
  return doc.salva({ piede: `Cerottino · più profili · generato il ${dataNum(oggi)}` });
}

function scriviProfilo(doc, { profilo, terapie, medicinali, appuntamenti = null, giorni, adesso }) {
  const oggi = isoLocale(adesso);
  const dal = aggiungiGiorni(oggi, -(giorni - 1));
  const st = storico(terapie, medicinali, dal, oggi, adesso);
  const animale = profilo?.tipo === 'animale';
  const lungo = giorni > LUNGO;
  const W = doc.larghezzaUtile, X = doc.m;

  const sezione = t => {
    doc.spazio(44);
    doc.y += 14;
    doc.testo(X, doc.y + 11, t.toUpperCase(), { size: 9, bold: true, colore: GRIGIO });
    doc.y += 16;
    doc.linea(X, doc.y, X + W, doc.y, { colore: LINEA });
    doc.y += 8;
  };

  // Intestazione
  doc.rettangolo(X, doc.y, 4, 34, ACCENTO);
  doc.testo(X + 14, doc.y + 15, `Riepilogo terapie · ${profilo?.nome || ''}`, { size: 18, bold: true });
  const sotto = [animale && profilo?.specie ? profilo.specie : null,
    `Periodo: ${dataLunga(dal)} – ${dataLunga(oggi)} (${giorni} giorni)`].filter(Boolean).join(' · ');
  doc.testo(X + 14, doc.y + 31, sotto, { size: 10, colore: GRIGIO });
  doc.y += 50;

  // Terapie
  sezione('Terapie');
  const rilevanti = terapie.filter(t => t.cronica || !t.fine || t.fine >= dal);
  if (!rilevanti.length) doc.paragrafo('Nessuna terapia nel periodo.', { colore: GRIGIO });
  rilevanti.forEach(t => {
    doc.spazio(40);
    const terminata = !t.cronica && t.fine && t.fine < oggi;
    const stato = terminata ? 'terminata' : t.attiva ? 'in corso' : 'in pausa';
    doc.paragrafo(t.nome, { size: 11, bold: true });
    const durata = t.cronica ? `Continuativa, dal ${dataNum(t.inizio)}` : `Dal ${dataNum(t.inizio)} al ${dataNum(t.fine)}`;
    const freq = normalizzaFrequenza(t.frequenza) ? ` · ${descriviFrequenza(t.frequenza).toLowerCase()}` : '';
    doc.paragrafo(`${durata}${freq} · ${stato}`, { size: 9, colore: GRIGIO });
    if (t.note) doc.paragrafo(`Indicazioni: ${t.note}`, { size: 9, colore: GRIGIO });
    (t.medicinali || []).forEach(m => {
      const info = medicinali.find(x => x.id === m.medId);
      const nome = info?.nome || m.nome || 'Farmaco';
      const princ = info?.principio ? ` (${titolo(info.principio)})` : '';
      const giorniFasi = (m.fasi || []).reduce((a, f) => a + (parseInt(f.giorni) || 1), 0);
      const dose = m.fasi?.length
        ? `A scalare in ${giorniFasi} giorni: ` + m.fasi.map((f, i) => `fase ${i + 1} ${parseInt(f.giorni) || 1} gg, ${num(f.q)} ${unita(f.q, info?.unita)} ${(Array.isArray(f.orari) ? f.orari : m.alarms || []).length} ${(Array.isArray(f.orari) ? f.orari : m.alarms || []).length === 1 ? 'volta' : 'volte'} al giorno`).join('; ')
        : m.bisogno
        ? `Al bisogno, ${num(m.posQxDose)} ${unita(m.posQxDose, info?.unita)} per volta, ${maxGiornoDi(m) ? `al massimo ${maxGiornoDi(m)} in 24 ore` : 'senza un massimo'}${parseFloat(m.intervalloOre) > 0 ? `, almeno ${num(m.intervalloOre)} ore tra una e l'altra` : ''}`
        : `${volteAlGiorno(m)} ${volteAlGiorno(m) === 1 ? 'volta' : 'volte'} al giorno, ${num(m.posQxDose)} ${unita(m.posQxDose, info?.unita)}`;
      const orari = (m.alarms || []).length ? ` · ore ${[...m.alarms].sort().join(', ')}` : '';
      const istr = m.posIstr ? ` · ${m.posIstr}` : '';
      doc.y += 2;
      doc.paragrafo(`• ${nome}${princ}`, { x: X + 10, larghezza: W - 10, size: 10, bold: true });
      doc.paragrafo(`${dose}${orari}${istr}`, { x: X + 20, larghezza: W - 20, size: 9.5, colore: GRIGIO });
    });
    doc.y += 8;
  });

  // Agenda: visite ed esami nel periodo (con com'è andata e le risposte del medico) e i prossimi.
  const ag = appuntamenti ? perRapporto(appuntamenti, dal, adesso) : { visite: [], prossimi: [] };
  if (ag.visite.length) {
    sezione('Visite ed esami nel periodo');
    ag.visite.forEach(a => {
      doc.spazio(36);
      doc.paragrafo(`${dataNum(a.data)} · ${a.titolo || nomeTipo(a.tipo)}`, { size: 10.5, bold: true });
      const chi = [nomeTipo(a.tipo), a.medico, a.luogo].filter(Boolean).join(' · ');
      if (chi) doc.paragrafo(chi, { size: 9, colore: GRIGIO });
      if (a.esito) doc.paragrafo(`Com'è andata: ${a.esito}`, { x: X + 10, larghezza: W - 10, size: 9.5 });
      (a.domande || []).filter(q => q?.testo && q.risposta).forEach(q =>
        doc.paragrafo(`D: ${q.testo} — R: ${q.risposta}`, { x: X + 10, larghezza: W - 10, size: 9, colore: GRIGIO }));
      doc.y += 6;
    });
  }
  if (ag.prossimi.length) {
    sezione('Prossimi appuntamenti');
    ag.prossimi.forEach(a => {
      doc.spazio(18);
      const dove = [a.medico, a.luogo].filter(Boolean).join(' · ');
      doc.paragrafo(`${dataNum(a.data)}${a.ora ? ' ore ' + a.ora : ''} · ${a.titolo || nomeTipo(a.tipo)}${dove ? ' · ' + dove : ''}`, { size: 10 });
    });
    doc.y += 4;
  }

  // Aderenza
  sezione('Aderenza nel periodo');
  if (st.previste) {
    const pct = st.percentuale;
    doc.testo(X, doc.y + 26, `${pct}%`, { size: 28, bold: true, colore: pct >= 80 ? ACCENTO : pct >= 50 ? AMBRA : ROSSO });
    doc.testo(X + 80, doc.y + 13, `${st.prese} ${st.prese === 1 ? 'dose presa' : 'dosi prese'} su ${st.previste} ${st.previste === 1 ? 'prevista' : 'previste'}`, { size: 11, bold: true });
    doc.testo(X + 80, doc.y + 28, `${st.previste - st.prese} ${st.previste - st.prese === 1 ? 'dose saltata o non segnata' : 'dosi saltate o non segnate'}`, { size: 10, colore: GRIGIO });
    doc.y += 42;
    // Grafico: una barra per giorno (per settimana nei periodi lunghi) con la percentuale di dosi prese.
    const giorniConDosi = lungo ? perSettimana(st.giorni) : st.giorni;
    const hMax = lungo ? 60 : 44, passo = W / giorniConDosi.length, bw = Math.max(1.5, Math.min(14, passo * 0.7));
    doc.spazio(hMax + 24);
    if (lungo) doc.testo(X, doc.y - 2, 'Una barra per settimana', { size: 8, colore: CHIARO });
    if (lungo) doc.y += 6;
    giorniConDosi.forEach((g, i) => {
      const x = X + i * passo + (passo - bw) / 2;
      if (!g.previste) { doc.rettangolo(x, doc.y + hMax - 1.5, bw, 1.5, LINEA); return; }
      const p = g.prese / g.previste, h = Math.max(1.5, hMax * p);
      doc.rettangolo(x, doc.y, bw, hMax - h, '#EEF0ED');
      doc.rettangolo(x, doc.y + hMax - h, bw, h, coloreBarra(p));
    });
    doc.testo(X, doc.y + hMax + 12, dataBreve(dal), { size: 8, colore: CHIARO });
    const fine = dataBreve(oggi);
    doc.testo(X + W - larghezzaTesto(fine, 8), doc.y + hMax + 12, fine, { size: 8, colore: CHIARO });
    doc.y += hMax + 22;
    // Periodi lunghi: tabella per mese.
    if (lungo) {
      const mesi = perMese(st.giorni).filter(m => m.previste);
      const col = W / 4;
      mesi.forEach((m, i) => {
        if (i % 4 === 0) { if (i) doc.y += 30; doc.spazio(30); }
        const p = Math.round(m.prese / m.previste * 100);
        const [y, mm] = m.mese.split('-');
        const xx = X + (i % 4) * col;
        doc.testo(xx, doc.y + 10, `${MESI[+mm - 1]} ${y}`, { size: 8.5, colore: GRIGIO });
        doc.testo(xx, doc.y + 24, `${p}%`, { size: 12, bold: true, colore: coloreAderenza(p) });
      });
      if (mesi.length) doc.y += 34;
    }
    // Per farmaco
    st.perFarmaco.forEach(f => {
      doc.spazio(16);
      const p = f.previste ? Math.round(f.prese / f.previste * 100) : 0;
      doc.testo(X, doc.y + 10, f.nome, { size: 10 });
      const t = `${f.prese}/${f.previste} · ${p}%`;
      doc.testo(X + W - larghezzaTesto(t, 10, true), doc.y + 10, t, { size: 10, bold: true, colore: p >= 80 ? ACCENTO : p >= 50 ? AMBRA : ROSSO });
      doc.y += 15;
    });
  } else {
    doc.paragrafo('Nessuna dose con orario prevista nel periodo.', { colore: GRIGIO });
  }

  // Farmaci al bisogno (F-10): quante volte e perché, nel periodo. Non entrano nell'aderenza.
  const alBisogno = [];
  terapie.forEach(t => preseAlBisogno(t).forEach(x => { if (x.giorno >= dal && x.giorno <= oggi) alBisogno.push(x); }));
  if (alBisogno.length) {
    sezione('Farmaci presi al bisogno');
    const perMed = new Map();
    alBisogno.sort((a, b) => b.ts - a.ts).forEach(x => { if (!perMed.has(x.m)) perMed.set(x.m, []); perMed.get(x.m).push(x); });
    perMed.forEach((lista, medId) => {
      const info = medicinali.find(x => x.id === medId);
      const giorniDistinti = new Set(lista.map(x => x.giorno)).size;
      doc.spazio(30);
      doc.paragrafo(`${info?.nome || 'Farmaco'}: ${lista.length} ${lista.length === 1 ? 'volta' : 'volte'} in ${giorniDistinti} ${giorniDistinti === 1 ? 'giorno' : 'giorni'}`, { size: 10, bold: true });
      const motivi = new Map();
      lista.forEach(x => { if (x.motivo) motivi.set(x.motivo, (motivi.get(x.motivo) || 0) + 1); });
      if (motivi.size) doc.paragrafo('Motivi: ' + [...motivi.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} (${n})`).join(', '), { x: X + 10, larghezza: W - 10, size: 9, colore: GRIGIO });
      if (!lungo) lista.slice(0, 20).forEach(x => {
        const d = new Date(x.ts);
        const ora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        doc.paragrafo(`${dataBreve(x.giorno)} ${ora} · ${num(x.q)} ${unita(x.q, info?.unita)}${x.motivo ? ' · ' + x.motivo : ''}`, { x: X + 10, larghezza: W - 10, size: 9, colore: GRIGIO });
      });
      doc.y += 6;
    });
  }

  // Storico
  sezione(lungo ? 'Giorni con dosi non prese' : 'Storico delle dosi');
  // Nei periodi lunghi l'elenco di ogni giorno sarebbe troppo lungo: solo i giorni con dosi saltate.
  const conDosi = st.giorni.filter(g => g.previste && (!lungo || g.prese < g.previste)).reverse();
  if (!conDosi.length) doc.paragrafo(lungo ? 'Nessuna dose saltata nel periodo.' : 'Nessuna dose nel periodo.', { colore: GRIGIO });
  const colData = 62, colConto = 40;
  conDosi.forEach(g => {
    const saltate = g.dosi.filter(d => !d.presa);
    const testoSaltate = saltate.length
      ? 'Non prese: ' + saltate.map(d => `${d.ora} ${d.nome}`).join(', ')
      : 'Tutte prese';
    const righe = aCapo(testoSaltate, W - colData - colConto, 9).length;
    doc.spazio(righe * 12 + 6);
    const y0 = doc.y;
    doc.testo(X, y0 + 10, dataBreve(g.data), { size: 9.5, bold: true });
    doc.testo(X + colData, y0 + 10, `${g.prese}/${g.previste}`, { size: 9.5, bold: true, colore: g.prese === g.previste ? ACCENTO : g.prese ? AMBRA : ROSSO });
    doc.paragrafo(testoSaltate, { x: X + colData + colConto, larghezza: W - colData - colConto, size: 9, colore: saltate.length ? '#17201C' : GRIGIO, interlinea: 1.33 });
    doc.y = Math.max(doc.y, y0 + 13) + 4;
    doc.linea(X, doc.y - 2, X + W, doc.y - 2, { colore: '#EEF0ED', spessore: 0.5 });
  });

  // Armadietto
  sezione(animale ? 'Farmaci in casa per questo animale' : 'Farmaci nell\'armadietto');
  if (!medicinali.length) doc.paragrafo('Nessun farmaco.', { colore: GRIGIO });
  [...medicinali].sort((a, b) => String(a.nome).localeCompare(String(b.nome))).forEach(m => {
    doc.spazio(28);
    const reali = scorteReali(m, terapie, adesso);
    const consumo = consumoGiornaliero(m.id, terapie, adesso);
    const parti = [m.principio ? titolo(m.principio) : null, m.confezione || null,
      `scad. ${meseAnno(m.scadenza)}`,
      reali !== null ? `${consumo ? 'rimaste' : 'quantità'} ${num(reali)} ${unita(reali, m.unita)}` : null,
      m.ricetta ? 'con ricetta' : null].filter(Boolean);
    doc.paragrafo(m.nome, { size: 10, bold: true });
    doc.paragrafo(parti.join(' · '), { size: 9, colore: GRIGIO });
    doc.y += 4;
  });

  doc.y += 10;
  doc.paragrafo('Dati inseriti dall\'utente nell\'app Cerottino: le dosi "non prese" possono anche essere dosi prese ma non segnate. ' +
    'Questo riepilogo non sostituisce la documentazione clinica.', { size: 8, colore: CHIARO });
}
