// Veterinari partner (F-33): ambulatori che aiutano Cerottino (per ora con la vetrofania e i volantini).
// Non c'è un open data nazionale degli ambulatori veterinari, quindi l'elenco partner-veterinari.json è
// curato a mano (vedi PARTNER.md). Funzioni pure: la posizione resta sul telefono, nessun dato va al veterinario.
import { distanzaKm } from './farmacie.js';
import { normalizzaTelefono } from './contatti.js';

export const VET_MAX_KM = 15;   // gli ambulatori sono più rari delle farmacie: raggio più largo
export const VET_QUANTI = 2;

const testo = (v, max) => String(v ?? '').trim().slice(0, max);

// Tiene solo le voci complete e plausibili: nome, coordinate in Italia (circa) e almeno un recapito.
export function pulisciVeterinari(dati) {
  const l = Array.isArray(dati?.partner) ? dati.partner : [];
  const out = [], visti = new Set();
  for (const x of l) {
    const id = testo(x?.id, 40), nome = testo(x?.nome, 120);
    const lat = Number(x?.lat), lon = Number(x?.lon);
    if (!id || !nome || visti.has(id)) continue;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 35 || lat > 48 || lon < 6 || lon > 19) continue;
    const telefono = normalizzaTelefono(x.telefono), whatsapp = normalizzaTelefono(x.whatsapp);
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(x.email || '').trim()) ? String(x.email).trim().slice(0, 120) : '';
    if (!telefono && !whatsapp && !email) continue;
    visti.add(id);
    out.push({ id, nome, indirizzo: testo(x.indirizzo, 160), comune: testo(x.comune, 80), lat, lon, telefono, whatsapp, email, orari: testo(x.orari, 200) });
  }
  return out;
}

// I partner entro VET_MAX_KM dalla posizione, dal più vicino, al massimo VET_QUANTI.
export function veterinariVicini(lista, pos, { maxKm = VET_MAX_KM, quanti = VET_QUANTI } = {}) {
  if (!lista?.length || !Number.isFinite(pos?.lat) || !Number.isFinite(pos?.lon)) return [];
  return lista
    .map(v => ({ ...v, km: distanzaKm(pos.lat, pos.lon, v.lat, v.lon) }))
    .filter(v => v.km <= maxKm)
    .sort((a, b) => a.km - b.km)
    .slice(0, quanti);
}

// Un veterinario salvato nei contatti è un partner? Si riconosce dal telefono (o WhatsApp, o email):
// il contatto salvato da qui li copia identici, e non serve un campo in più nei dati del profilo.
export function partnerDelContatto(lista, c) {
  if (!lista?.length || !c) return null;
  const tel = new Set([normalizzaTelefono(c.telefono), normalizzaTelefono(c.whatsapp)].filter(Boolean));
  const email = String(c.email || '').trim().toLowerCase();
  return lista.find(v => (v.telefono && tel.has(v.telefono)) || (v.whatsapp && tel.has(v.whatsapp)) || (email && v.email.toLowerCase() === email)) || null;
}

// Campi per precompilare "Il mio veterinario" dal partner scelto.
export function contattoDaPartner(v) {
  return { nome: v.nome, indirizzo: [v.indirizzo, v.comune].filter(Boolean).join(', '), telefono: v.telefono, whatsapp: v.whatsapp, email: v.email, orari: v.orari, lat: v.lat, lon: v.lon };
}
