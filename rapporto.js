// Riepilogo PDF per il medico (o il veterinario): terapie, aderenza, storico delle dosi
// e farmaci dell'armadietto di UN profilo, per il periodo scelto.
import { DocumentoPdf, larghezzaTesto, aCapo } from './pdf.js';
import { storico, aggiungiGiorni, isoLocale, scorteReali, consumoGiornaliero } from './calcoli.js';

const ACCENTO = '#1F6F55', GRIGIO = '#5F6863', CHIARO = '#9AA19D', LINEA = '#E6E8E5';
const ROSSO = '#B02A20', AMBRA = '#8A5300';
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const GIORNI_SETT = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
const SINGOLARE = { compresse: 'compressa', capsule: 'capsula', bustine: 'bustina', fiale: 'fiala', cerotti: 'cerotto', pezzi: 'pezzo' };

const num = n => String(Math.round((parseFloat(n) || 0) * 10) / 10).replace('.', ',');
const unita = (n, u) => (parseFloat(n) === 1 && SINGOLARE[u]) ? SINGOLARE[u] : (u || '');
const dataLunga = iso => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MESI[m - 1]} ${y}`; };
const dataBreve = iso => { const [y, m, d] = iso.split('-').map(Number); return `${GIORNI_SETT[new Date(y, m - 1, d).getDay()]} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`; };
const dataNum = iso => iso ? iso.split('-').reverse().join('/') : '—';
const meseAnno = s => { if (!s) return '—'; const [y, m] = s.split('-'); return `${m}/${y}`; };
const titolo = s => String(s || '').toLowerCase().replace(/(^|[\s\-(/])([a-zà-ù])/g, (m, a, b) => a + b.toUpperCase());

export function creaRapportoPdf({ profilo, terapie, medicinali, giorni = 30, adesso = new Date() }) {
  const oggi = isoLocale(adesso);
  const dal = aggiungiGiorni(oggi, -(giorni - 1));
  const st = storico(terapie, medicinali, dal, oggi, adesso);
  const animale = profilo?.tipo === 'animale';
  const doc = new DocumentoPdf();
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
    doc.paragrafo(`${durata} · ${stato}`, { size: 9, colore: GRIGIO });
    if (t.note) doc.paragrafo(`Indicazioni: ${t.note}`, { size: 9, colore: GRIGIO });
    (t.medicinali || []).forEach(m => {
      const info = medicinali.find(x => x.id === m.medId);
      const nome = info?.nome || m.nome || 'Farmaco';
      const princ = info?.principio ? ` (${titolo(info.principio)})` : '';
      const dose = `${m.posDosi} ${parseFloat(m.posDosi) === 1 ? 'volta' : 'volte'} al giorno, ${num(m.posQxDose)} ${unita(m.posQxDose, info?.unita)}`;
      const orari = (m.alarms || []).length ? ` · ore ${(m.alarms || []).join(', ')}` : '';
      const istr = m.posIstr ? ` · ${m.posIstr}` : '';
      doc.y += 2;
      doc.paragrafo(`• ${nome}${princ}`, { x: X + 10, larghezza: W - 10, size: 10, bold: true });
      doc.paragrafo(`${dose}${orari}${istr}`, { x: X + 20, larghezza: W - 20, size: 9.5, colore: GRIGIO });
    });
    doc.y += 8;
  });

  // Aderenza
  sezione('Aderenza nel periodo');
  if (st.previste) {
    const pct = st.percentuale;
    doc.testo(X, doc.y + 26, `${pct}%`, { size: 28, bold: true, colore: pct >= 80 ? ACCENTO : pct >= 50 ? AMBRA : ROSSO });
    doc.testo(X + 80, doc.y + 13, `${st.prese} dosi prese su ${st.previste} previste`, { size: 11, bold: true });
    doc.testo(X + 80, doc.y + 28, `${st.previste - st.prese} ${st.previste - st.prese === 1 ? 'dose saltata o non segnata' : 'dosi saltate o non segnate'}`, { size: 10, colore: GRIGIO });
    doc.y += 42;
    // Grafico: una barra per giorno (percentuale di dosi prese).
    const giorniConDosi = st.giorni;
    const hMax = 44, passo = W / giorniConDosi.length, bw = Math.max(1.5, Math.min(14, passo * 0.7));
    doc.spazio(hMax + 24);
    giorniConDosi.forEach((g, i) => {
      const x = X + i * passo + (passo - bw) / 2;
      if (!g.previste) { doc.rettangolo(x, doc.y + hMax - 1.5, bw, 1.5, LINEA); return; }
      const p = g.prese / g.previste, h = Math.max(1.5, hMax * p);
      doc.rettangolo(x, doc.y, bw, hMax - h, '#EEF0ED');
      doc.rettangolo(x, doc.y + hMax - h, bw, h, p >= 0.8 ? ACCENTO : p >= 0.5 ? '#D08A1A' : ROSSO);
    });
    doc.testo(X, doc.y + hMax + 12, dataBreve(dal), { size: 8, colore: CHIARO });
    const fine = dataBreve(oggi);
    doc.testo(X + W - larghezzaTesto(fine, 8), doc.y + hMax + 12, fine, { size: 8, colore: CHIARO });
    doc.y += hMax + 22;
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

  // Storico
  sezione('Storico delle dosi');
  const conDosi = st.giorni.filter(g => g.previste).reverse();
  if (!conDosi.length) doc.paragrafo('Nessuna dose nel periodo.', { colore: GRIGIO });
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

  return doc.salva({ piede: `Cerottino · ${profilo?.nome || ''} · generato il ${dataNum(oggi)}` });
}
