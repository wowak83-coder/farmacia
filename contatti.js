// "La mia farmacia", "Il mio medico" e scheda di emergenza: logica pura, senza Firebase né DOM (testata in test/contatti.test.mjs).
// I contatti stanno nel documento del profilo (users/{uid}/profili/{id}) nel campo `contatti`,
// la scheda di emergenza nel campo `emergenza`. I messaggi NON partono mai da soli: Cerottino
// prepara il testo e apre WhatsApp, Messaggi, Mail o il telefono; l'utente lo legge e lo invia lui.

import { volteAlGiorno } from './calcoli.js';

export const CAMPI_CONTATTO = ['nome', 'ruolo', 'telefono', 'whatsapp', 'email', 'indirizzo', 'orari', 'note'];
export const MAX_CAMPO = { nome: 120, ruolo: 60, telefono: 30, whatsapp: 30, email: 120, indirizzo: 200, orari: 200, note: 500 };

// Più farmacie e più medici per profilo: chiavi farmacia, farmacia2, farmacia3 e medico, medico2… medico5.
// La prima (senza numero) è quella "principale", usata dove serve un solo contatto; si tengono sempre in fila.
// ruolo: per i medici, "di base" o la specializzazione (es. Cardiologo).
export const MAX_PER_TIPO = { farmacia: 3, medico: 5 };
export function tipoContatto(chi) { return String(chi || '').replace(/\d+$/, ''); }
export function chiaviContatto(tipo) { return Array.from({ length: MAX_PER_TIPO[tipo] || 1 }, (_, i) => i ? tipo + (i + 1) : tipo); }
// [{ chi, c }] dei contatti salvati di quel tipo, nell'ordine.
export function contattiDi(contatti, tipo) {
  return chiaviContatto(tipo).filter(k => !contattoVuoto(contatti?.[k])).map(k => ({ chi: k, c: contatti[k] }));
}
// Rimette in fila i contatti di un tipo (dopo una rimozione nessun buco: la principale c'è sempre se ce n'è almeno uno).
export function compattaContatti(contatti, tipo) {
  const out = { ...(contatti || {}) }, pieni = contattiDi(contatti, tipo).map(x => x.c);
  chiaviContatto(tipo).forEach((k, i) => { if (pieni[i]) out[k] = pieni[i]; else delete out[k]; });
  return out;
}
export function chiaveLibera(contatti, tipo) { return chiaviContatto(tipo).find(k => contattoVuoto(contatti?.[k])) || null; }
export const GRUPPI_SANGUIGNI = ['0+', '0−', 'A+', 'A−', 'B+', 'B−', 'AB+', 'AB−'];
export const MAX_CONTATTI_EMERGENZA = 3;

// Chi è il "medico" del profilo: per gli animali è il veterinario.
export function etichettaMedico(animale) { return animale ? 'Il mio veterinario' : 'Il mio medico'; }

// Numero di telefono in forma internazionale (+39...), o '' se non sembra un numero.
// Accetta spazi, trattini, punti, parentesi, prefisso 0039 o +39. Senza prefisso assume l'Italia.
export function normalizzaTelefono(s) {
  let t = String(s || '').trim().replace(/[\s.\-()/]/g, '');
  if (!t) return '';
  if (t.startsWith('00')) t = '+' + t.slice(2);
  if (!t.startsWith('+')) t = '+39' + t;
  return /^\+\d{6,15}$/.test(t) ? t : '';
}
// Per mostrarlo: "+39 333 123 4567" diventa "333 123 4567" se italiano.
export function telefonoLeggibile(s) {
  const t = normalizzaTelefono(s);
  if (!t) return String(s || '').trim();
  if (!t.startsWith('+39')) return t;
  const n = t.slice(3);
  if (n.startsWith('3') && n.length === 10) return `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
  // Numeri fissi: il prefisso ha lunghezza variabile (06, 051, 0573...), quindi niente spazi inventati.
  return n;
}

export function emailValida(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || '').trim()); }

// Toglie spazi in eccesso, taglia alle lunghezze massime, normalizza i numeri, scarta i campi vuoti.
export function pulisciContatto(c) {
  const out = {};
  for (const k of CAMPI_CONTATTO) {
    let v = String(c?.[k] ?? '').trim().replace(/[ \t]+/g, ' ').slice(0, MAX_CAMPO[k]);
    if (!v) continue;
    out[k] = v;
  }
  // Riferimenti alla farmacia del Ministero (se scelta da "Farmacie vicine").
  if (Number.isInteger(c?.codice) && c.codice > 0) out.codice = c.codice;
  if (Number.isFinite(c?.lat) && Number.isFinite(c?.lon) && (c.lat || c.lon)) { out.lat = c.lat; out.lon = c.lon; }
  return out;
}
export function contattoVuoto(c) { return !c || !CAMPI_CONTATTO.some(k => String(c[k] || '').trim()); }
// Errori da mostrare nel modulo (in italiano), [] se va bene.
export function problemiContatto(c) {
  const p = [];
  if (!String(c?.nome || '').trim()) p.push('Scrivi un nome');
  if (c?.telefono && !normalizzaTelefono(c.telefono)) p.push('Il numero di telefono non sembra giusto');
  if (c?.whatsapp && !normalizzaTelefono(c.whatsapp)) p.push('Il numero WhatsApp non sembra giusto');
  if (c?.email && !emailValida(c.email)) p.push("L'email non sembra giusta");
  return p;
}

// Come si può scrivere o chiamare questo contatto, in ordine di comodità.
// whatsapp: se non c'è un numero WhatsApp a parte, si prova con il cellulare (i fissi non hanno WhatsApp).
export function canali(c) {
  const tel = normalizzaTelefono(c?.telefono);
  const wa = normalizzaTelefono(c?.whatsapp) || (tel.startsWith('+393') ? tel : '');
  const out = [];
  if (wa) out.push('whatsapp');
  if (tel && tel.startsWith('+393')) out.push('sms');
  if (c?.email && emailValida(c.email)) out.push('email');
  if (tel) out.push('chiama');
  return out;
}

// Link che aprono l'app giusta con il messaggio già scritto.
export function linkCanale(canale, c, testo, oggetto = '') {
  const tel = normalizzaTelefono(c?.telefono);
  const t = encodeURIComponent(testo || '');
  switch (canale) {
    case 'whatsapp': {
      const wa = normalizzaTelefono(c?.whatsapp) || tel;
      return wa ? `https://wa.me/${wa.slice(1)}${testo ? `?text=${t}` : ''}` : '';
    }
    // "sms:numero?&body=" funziona sia su iPhone sia su Android.
    case 'sms': return tel ? `sms:${tel}${testo ? `?&body=${t}` : ''}` : '';
    case 'email': {
      const e = String(c?.email || '').trim();
      if (!emailValida(e)) return '';
      const q = [oggetto && `subject=${encodeURIComponent(oggetto)}`, testo && `body=${t}`].filter(Boolean).join('&');
      return `mailto:${e}${q ? '?' + q : ''}`;
    }
    case 'chiama': return tel ? `tel:${tel}` : '';
    default: return '';
  }
}
export const NOMI_CANALI = { whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email', chiama: 'Chiama' };

// ---- Messaggi già scritti ----
// Codice NRE della ricetta elettronica: 15 caratteri (di solito 4 cifre della regione, una "A", 10 cifre).
// Lo cerchiamo nel campo apposito o, per i documenti salvati prima, nelle note.
export function normalizzaNre(s) {
  const t = String(s || '').toUpperCase().replace(/[\s\-.]/g, '');
  return /^[0-9A-Z]{15}$/.test(t) && (t.match(/\d/g) || []).length >= 10 ? t : '';
}
// Ricetta veterinaria elettronica (REV, obbligatoria dal 2019): la farmacia chiede numero della ricetta e PIN.
// Formati tenuti larghi (cifre, spazi e trattini tolti): numero 8-20 cifre, PIN 3-8 cifre.
export function normalizzaRev(numero, pin) {
  const n = String(numero || '').replace(/[\s\-.]/g, ''), p = String(pin || '').replace(/\s/g, '');
  if (!n && !p) return null;
  return /^\d{8,20}$/.test(n) && /^\d{3,8}$/.test(p) ? { numero: n, pin: p } : false;
}
export function trovaNre(testo) {
  const m = String(testo || '').toUpperCase().match(/\b\d{3,5}\s?A\s?[\d\s]{9,14}\d\b/g) || [];
  for (const x of m) { const n = normalizzaNre(x); if (n) return n; }
  const s = String(testo || '').toUpperCase().match(/\b[0-9A-Z]{15}\b/g) || [];
  for (const x of s) { const n = normalizzaNre(x); if (n) return n; }
  return '';
}

function elenco(nomi) {
  const n = [...new Set((nomi || []).map(s => String(s || '').trim()).filter(Boolean))];
  if (n.length <= 1) return n[0] || '';
  return n.slice(0, -1).join(', ') + ' e ' + n[n.length - 1];
}
function saluto(destinatario) { return destinatario === 'medico' ? 'Buongiorno dottore,' : 'Buongiorno,'; }

// Scopi possibili per chi riceve il messaggio.
export const SCOPI = {
  farmacia: [
    { id: 'prenota', nome: 'Prenota' },
    { id: 'disponibile', nome: 'È disponibile?' },
    { id: 'ricetta', nome: 'Ricetta elettronica' },
  ],
  medico: [
    { id: 'ricetta', nome: 'Chiedi la ricetta' },
    { id: 'appuntamento', nome: 'Appuntamento' },
  ],
};

// Testo pronto. opz: { destinatario: 'farmacia'|'medico', scopo, farmaci: [nomi], nre, paziente, firma, animale }
// paziente = per chi è (nome del profilo) se diverso da chi scrive; firma = chi scrive (facoltativa).
export function messaggio(opz) {
  const { destinatario = 'farmacia', scopo, farmaci = [], nre = '', rev = null, paziente = '', firma = '', animale = false } = opz || {};
  const revTxt = rev?.numero && rev?.pin ? `numero ${rev.numero}, PIN ${rev.pin}` : '';
  const cosa = elenco(farmaci);
  const nreOk = normalizzaNre(nre);
  const per = paziente ? (animale ? ` per ${paziente}` : ` per ${paziente}`) : '';
  const righe = [saluto(destinatario)];
  if (destinatario === 'medico') {
    if (scopo === 'appuntamento') righe.push(`vorrei fissare un appuntamento${per}${cosa ? `, per parlare di ${cosa}` : ''}. Quando sarebbe possibile?`);
    else righe.push(`avrei bisogno della ricetta${cosa ? ` per ${cosa}` : ''}${per}. ${animale ? 'Grazie.' : 'Può mandarmi il codice NRE della ricetta elettronica? Grazie.'}`);
  } else {
    if (scopo === 'disponibile') righe.push(`avete disponibile ${cosa || 'questo farmaco'}? Grazie.`);
    else if (scopo === 'ricetta' && revTxt) righe.push(`vi mando la ricetta veterinaria elettronica${cosa ? ` per ${cosa}` : ''}${per}: ${revTxt}. Me la potete preparare? Grazie.`);
    else if (scopo === 'ricetta') righe.push(`vi mando la ricetta elettronica${cosa ? ` per ${cosa}` : ''}${per}${nreOk ? `: codice NRE ${nreOk}` : ''}. Me la potete preparare? Passo a ritirarla con la tessera sanitaria. Grazie.`);
    else righe.push(`vorrei prenotare ${cosa || 'un farmaco'}${per}${nreOk ? ` (ricetta elettronica, NRE ${nreOk})` : ''}. Mi fate sapere quando posso passare a ritirarlo? Grazie.`);
  }
  if (firma) righe.push(String(firma).trim());
  return righe.join('\n');
}
export function oggettoEmail(opz) {
  const { destinatario = 'farmacia', scopo, farmaci = [] } = opz || {};
  const cosa = elenco(farmaci);
  if (destinatario === 'medico') return scopo === 'appuntamento' ? 'Richiesta appuntamento' : `Richiesta ricetta${cosa ? ': ' + cosa : ''}`;
  if (scopo === 'disponibile') return `Disponibilità${cosa ? ': ' + cosa : ''}`;
  if (scopo === 'ricetta') return 'Ricetta elettronica';
  return `Prenotazione${cosa ? ': ' + cosa : ''}`;
}

// ---- Scheda di emergenza ----
export function pulisciEmergenza(e) {
  const t = (v, n) => String(v ?? '').trim().slice(0, n);
  const out = {};
  const g = t(e?.gruppo, 4).replace('-', '−');
  if (GRUPPI_SANGUIGNI.includes(g)) out.gruppo = g;
  for (const [k, n] of [['allergie', 1000], ['patologie', 1000], ['note', 1000], ['nascita', 10]]) { const v = t(e?.[k], n); if (v) out[k] = v; }
  if (out.nascita && !/^\d{4}-\d{2}-\d{2}$/.test(out.nascita)) delete out.nascita;
  if (e?.donatore === true) out.donatore = true;
  if (e?.terapie === false) out.terapie = false;   // di default le terapie in corso ci sono
  const contatti = (e?.contatti || []).map(c => ({ nome: t(c?.nome, 80), relazione: t(c?.relazione, 40), telefono: t(c?.telefono, 30) }))
    .filter(c => c.nome || c.telefono).slice(0, MAX_CONTATTI_EMERGENZA)
    .map(c => Object.fromEntries(Object.entries(c).filter(([, v]) => v)));
  if (contatti.length) out.contatti = contatti;
  return out;
}
export function emergenzaVuota(e) {
  return !e || !(e.gruppo || e.allergie || e.patologie || e.note || e.nascita || e.donatore || (e.contatti || []).length);
}
export function eta(nascita, oggi = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nascita || '')) return null;
  const [y, m, d] = nascita.split('-').map(Number);
  let a = oggi.getFullYear() - y;
  if (oggi.getMonth() + 1 < m || (oggi.getMonth() + 1 === m && oggi.getDate() < d)) a--;
  return a >= 0 && a < 130 ? a : null;
}
// Terapie in corso da mettere nella scheda: { nome: "Eutirox", dettaglio: "1 compressa, 1 volta al giorno" }.
// Solo terapie attive, non archiviate e non finite; un farmaco compare una volta sola.
const SING = { compresse: 'compressa', capsule: 'capsula', bustine: 'bustina', fiale: 'fiala', cerotti: 'cerotto', pezzi: 'pezzo' };
export function terapieInCorso(terapie, medicinali, oggiIso) {
  const meds = {};
  for (const m of medicinali || []) meds[m.id] = m;
  const out = [], visti = new Set();
  for (const t of terapie || []) {
    if (t.attiva === false || t.archiviata) continue;
    if (t.fine && oggiIso && t.fine < oggiIso) continue;
    for (const m of t.medicinali || []) {
      const nome = meds[m.medId]?.nome || m.nome;
      if (!nome || visti.has(nome)) continue;
      visti.add(nome);
      const q = parseFloat(m.posQxDose), volte = m.bisogno ? 0 : m.fasi?.length ? parseFloat(m.posDosi) : volteAlGiorno(m);
      let u = meds[m.medId]?.unita || '';
      if (q === 1 && SING[u]) u = SING[u];
      const parti = [];
      if (q > 0) parti.push(`${String(q).replace('.', ',')}${u ? ' ' + u : ''}`);
      if (volte > 0) parti.push(volte === 1 ? '1 volta al giorno' : `${String(volte).replace('.', ',')} volte al giorno`);
      out.push({ nome, dettaglio: parti.join(', ') });
    }
  }
  return out;
}
export function senzaAllergie(testo) {
  return /^\s*(nessun[ao]?|niente|no|non (ne )?ho|nessuna (allergia )?nota|nessuna conosciuta)\s*[.!]?\s*$/i.test(String(testo || ''));
}
// Righe della scheda (per lo schermo, l'immagine e lo sfondo), nell'ordine in cui le leggono i soccorritori.
export function righeEmergenza(profilo, e, terapie = []) {
  const r = [];
  const anni = eta(e?.nascita);
  // "Nessuna" non è un'allergia: si mostra, ma non in rosso.
  if (e?.allergie) r.push({ k: 'Allergie', v: e.allergie, forte: !senzaAllergie(e.allergie) });
  if (e?.gruppo) r.push({ k: 'Gruppo sanguigno', v: e.gruppo });
  if (e?.patologie) r.push({ k: 'Patologie', v: e.patologie });
  if (e?.terapie !== false && terapie.length) r.push({ k: 'Terapie in corso', v: terapie.map(t => t.dettaglio ? `${t.nome} (${t.dettaglio})` : t.nome).join('\n') });
  if (e?.note) r.push({ k: 'Altre informazioni', v: e.note });
  if (anni !== null) r.push({ k: 'Età', v: `${anni} anni` });
  if (e?.donatore) r.push({ k: 'Donatore di organi', v: 'Sì' });
  for (const c of e?.contatti || []) r.push({ k: c.relazione ? `Chiamare: ${c.relazione}` : 'Chiamare', v: [c.nome, telefonoLeggibile(c.telefono)].filter(Boolean).join(' · '), tel: normalizzaTelefono(c.telefono) });
  return r;
}

// ---- Lista della spesa per la farmacia (F-22) ----
// voci: [{ nome, ricetta, confezione }]; solo nomi, niente dosi o motivi.
export function testoListaSpesa(voci = [], paziente = '') {
  const righe = [`Da prendere in farmacia${paziente ? ` (per ${paziente})` : ''}:`];
  for (const v of voci) righe.push(`• ${v.nome}${v.confezione ? ` (${v.confezione})` : ''}${v.ricetta ? ' – serve la ricetta' : ''}`);
  return righe.join('\n');
}

// ---- DALLA RUBRICA (F-27) ----
// Il contatto scelto nel selettore di sistema (iPhone, Android, o Contact Picker del browser) diventa i campi
// del modulo: il primo numero fisso va in Telefono, un cellulare diverso in WhatsApp (se non c'è un fisso,
// il cellulare va in Telefono). La persona controlla e salva: niente viene salvato da solo.
// voce: { nome, organizzazione, telefoni: [{ numero, mobile }], email: [..], indirizzo }
export function contattoDaRubrica(voce, tipo = 'medico') {
  const v = voce || {};
  const tel = (Array.isArray(v.telefoni) ? v.telefoni : [])
    .map(t => (typeof t === 'string' ? { numero: t, mobile: false } : t))
    .filter(t => t && normalizzaTelefono(t.numero));
  const fisso = tel.find(t => !t.mobile), mobile = tel.find(t => t.mobile);
  const telefono = (fisso || mobile || {}).numero || '';
  const whatsapp = fisso && mobile && normalizzaTelefono(mobile.numero) !== normalizzaTelefono(fisso.numero) ? mobile.numero : '';
  const nome = String(tipo === 'farmacia' ? v.organizzazione || v.nome || '' : v.nome || v.organizzazione || '').trim();
  const email = (Array.isArray(v.email) ? v.email : [v.email]).map(e => String(e || '').trim()).find(emailValida) || '';
  return pulisciContatto({ nome, telefono, whatsapp, email, indirizzo: String(v.indirizzo || '').trim() });
}
