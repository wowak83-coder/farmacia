// F-20b: un PDF unico con i documenti di una visita, da mandare all'assicurazione o al fondo sanitario.
// Prima pagina: chi, quale visita, l'elenco dei documenti e il totale delle fatture. Poi le pagine dei
// documenti (foto e pagine dei PDF, già trasformate in JPEG dall'app). Niente esito, domande o note:
// solo quello che serve per il rimborso. Senza Firebase né DOM, così si prova con "npm test".
import { DocumentoPdf } from './pdf.js';
import { nomeTipo, fmtEuro, totaleFatture } from './documenti.js';

const ORDINE = { impegnativa: 0, referto: 1, certificato: 2, piano: 3, ricetta: 4, altro: 5, fattura: 6 };
// Impegnativa, poi referti e il resto, poi fatture e ricevute; a parità, per data.
export function ordinaPerAssicurazione(docs) {
  return [...docs].sort((a, b) => (ORDINE[a.tipo] ?? 5) - (ORDINE[b.tipo] ?? 5) || String(a.data || '').localeCompare(String(b.data || '')));
}

const dataIt = iso => /^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('/') : '';

// visita: { titolo, tipoNome, data, ora, medico, luogo }; profilo: { nome }
// documenti: in ordine, ognuno con pagine: [{ bytes (JPEG), w, h }] (anche vuoto se non ha allegati).
export function creaPdfVisita({ profilo, visita, documenti, adesso = new Date() }) {
  const pdf = new DocumentoPdf();
  const m = pdf.m;
  pdf.testo(m, m + 14, 'Documentazione della visita', { size: 18, bold: true });
  pdf.y = m + 34;
  const righe = [
    ['Persona', profilo?.nome || ''],
    ['Prestazione', [visita.titolo, visita.titolo && visita.tipoNome && visita.titolo !== visita.tipoNome ? `(${visita.tipoNome})` : visita.titolo ? '' : visita.tipoNome].filter(Boolean).join(' ')],
    ['Data', [dataIt(visita.data), visita.ora ? 'ore ' + visita.ora : ''].filter(Boolean).join(', ')],
    ['Medico', visita.medico || ''],
    ['Struttura', visita.luogo || ''],
  ].filter(([, v]) => v);
  for (const [k, v] of righe) {
    pdf.spazio(16);
    pdf.testo(m, pdf.y + 11, k, { size: 10, colore: '#5C6661' });
    const inizio = pdf.y;
    pdf.paragrafo(v, { x: m + 90, larghezza: pdf.larghezzaUtile - 90, size: 11 });
    pdf.y = Math.max(pdf.y, inizio + 15) + 3;
  }
  pdf.y += 10;
  pdf.linea(m, pdf.y, pdf.L - m, pdf.y);
  pdf.y += 18;
  pdf.testo(m, pdf.y, 'Documenti allegati', { size: 12, bold: true });
  pdf.y += 10;
  let pagina = 2;
  for (const d of documenti) {
    const n = d.pagine?.length || 0;
    const dove = n ? (n === 1 ? `pagina ${pagina}` : `pagine ${pagina}-${pagina + n - 1}`) : 'senza file allegati';
    pagina += n;
    const dett = [nomeTipo(d.tipo), dataIt(d.data), d.medico || '', d.tipo === 'fattura' && typeof d.importo === 'number' ? fmtEuro(d.importo) : '', dove].filter(Boolean).join(' · ');
    pdf.spazio(32);
    pdf.paragrafo(d.titolo || nomeTipo(d.tipo), { size: 11, bold: true });
    pdf.paragrafo(dett, { size: 9.5, colore: '#5C6661' });
    pdf.y += 6;
  }
  const tot = totaleFatture(documenti);
  if (tot > 0) {
    pdf.spazio(30);
    pdf.y += 6;
    pdf.testo(m, pdf.y + 11, `Totale delle fatture: ${fmtEuro(tot)}`, { size: 12, bold: true });
    pdf.y += 22;
  }
  pdf.spazio(30);
  pdf.y += 8;
  pdf.paragrafo(`Riepilogo preparato con Cerottino il ${adesso.toLocaleDateString('it-IT')}. Le pagine che seguono sono le copie dei documenti originali.`, { size: 8.5, colore: '#9AA19D' });
  for (const d of documenti) {
    (d.pagine || []).forEach((p, i, tutte) => pdf.paginaImmagine(p.bytes, p.w, p.h,
      `${d.titolo || nomeTipo(d.tipo)}${tutte.length > 1 ? ` (${i + 1} di ${tutte.length})` : ''}`));
  }
  return pdf.salva({ piede: `${profilo?.nome || ''} · ${visita.titolo || visita.tipoNome || 'Visita'} del ${dataIt(visita.data)}` });
}
