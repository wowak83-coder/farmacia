// Libretto dell'animale (F-18): microchip, peso nel tempo e i prossimi richiami dall'Agenda.
// Nel profilo: libretto { microchip, pesi: [{ data: 'AAAA-MM-GG', kg }] }. Con la protezione avanzata
// il libretto è cifrato come il resto del profilo. Nessun calcolo di dosi dal peso (resta fuori da MDR).

export const MAX_PESI = 120;
const dataValida = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

// Microchip: 15 cifre (ISO 11784/11785); i vecchi possono averne meno, quindi 9-15, spazi tolti.
export function normalizzaMicrochip(s) {
  const t = String(s || '').replace(/[\s.\-]/g, '');
  if (!t) return '';
  return /^\d{9,15}$/.test(t) ? t : null;
}

// Peso in kg da testo ("4,35", "4.35 kg", "350 g"): numero > 0 e < 1000, due decimali. null se non valido.
export function pesoDa(s) {
  const t = String(s ?? '').trim().toLowerCase().replace(',', '.');
  const m = t.match(/^(\d+(?:\.\d+)?|\.\d+)\s*(kg|g)?$/);
  if (!m) return null;
  const kg = Number(m[1]) / (m[2] === 'g' ? 1000 : 1);
  return kg > 0 && kg < 1000 ? Math.round(kg * 100) / 100 : null;
}

export function pulisciLibretto(l) {
  const pesi = (Array.isArray(l?.pesi) ? l.pesi : [])
    .filter(p => p && dataValida(p.data) && Number(p.kg) > 0 && Number(p.kg) < 1000)
    .map(p => ({ data: p.data, kg: Math.round(Number(p.kg) * 100) / 100 }));
  // Un peso per giorno (vince l'ultimo inserito), in ordine di data, al massimo MAX_PESI.
  const perGiorno = new Map();
  for (const p of pesi) perGiorno.set(p.data, p);
  const out = { pesi: [...perGiorno.values()].sort((a, b) => a.data.localeCompare(b.data)).slice(-MAX_PESI) };
  const mc = normalizzaMicrochip(l?.microchip);
  if (mc) out.microchip = mc;
  return out;
}

export function aggiungiPeso(libretto, data, kg) {
  return pulisciLibretto({ ...(libretto || {}), pesi: [...(libretto?.pesi || []), { data, kg }] });
}
export function togliPeso(libretto, data) {
  return pulisciLibretto({ ...(libretto || {}), pesi: (libretto?.pesi || []).filter(p => p.data !== data) });
}

// Ultimo peso e differenza rispetto al precedente.
export function ultimoPeso(libretto) {
  const p = pulisciLibretto(libretto).pesi;
  if (!p.length) return null;
  const u = p[p.length - 1], prima = p[p.length - 2];
  return { ...u, diff: prima ? Math.round((u.kg - prima.kg) * 100) / 100 : null };
}

// Punti del grafico del peso in un riquadro largo w e alto h (margine m). Asse x = giorni reali.
export function puntiGrafico(pesi, w = 300, h = 120, m = 10) {
  const p = (pesi || []).filter(x => dataValida(x.data));
  if (p.length < 2) return [];
  const t = p.map(x => Date.parse(x.data + 'T12:00:00'));
  const t0 = Math.min(...t), t1 = Math.max(...t);
  const k = p.map(x => x.kg), k0 = Math.min(...k), k1 = Math.max(...k);
  const sx = t1 > t0 ? (w - 2 * m) / (t1 - t0) : 0, sy = k1 > k0 ? (h - 2 * m) / (k1 - k0) : 0;
  return p.map((x, i) => ({ x: Math.round((m + (t[i] - t0) * sx) * 10) / 10, y: Math.round((h - m - (x.kg - k0) * sy) * 10) / 10, ...x }));
}

// Tipi dell'Agenda che fanno da "richiami" nel libretto.
export const TIPI_RICHIAMO = ['vaccino', 'antiparassitario'];
// Il prossimo appuntamento futuro (o di oggi) per ogni tipo di richiamo.
export function prossimiRichiami(appuntamenti, oggi) {
  const out = {};
  for (const a of appuntamenti || []) {
    if (!TIPI_RICHIAMO.includes(a?.tipo) || !dataValida(a.data) || a.data < oggi) continue;
    if (!out[a.tipo] || a.data < out[a.tipo].data) out[a.tipo] = a;
  }
  return out;
}
