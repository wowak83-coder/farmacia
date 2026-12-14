// Abbonamento Cerottino Plus: App Store (iPhone) e Google Play (Android), tramite RevenueCat.
// Sul web (sito) non si compra: si vedono piani e prezzi, e chi ha Plus dall'app lo ritrova anche lì.
//
// SPENTO finché non ci sono gli account sviluppatore: con attivi = false l'app mostra spazio, limiti,
// avvisi e la schermata Plus, ma "Abbonati" dice che arriva a breve. Per accenderlo segui ABBONAMENTI.md.
//
// Perché RevenueCat: controlla le ricevute di Apple e Google sul suo server (non ci si può fidare
// dell'app), gestisce rinnovi, rimborsi e "Ripristina acquisti", e con la sua estensione Firebase mette sull'account il segno revenueCatEntitlements: ['plus']
// che leggono le regole. Gratis fino a 2.500 $ di incassi al mese.
//
// Regole degli store: nell'app iOS e Android si vende SOLO con l'acquisto in-app dello store.
// Plus è legato all'account Cerottino: comprato su iPhone o Android, vale ovunque (anche sul web).
//
// ID dei prodotti, uguali su tutti gli store (su Google Play sono abbonamenti con un "piano base"):
//   cerottino_plus_mensile   2,49 €/mese   (piano base "mensile")
//   cerottino_plus_annuale  19,99 €/anno   (piano base "annuale")  ← in evidenza
//   cerottino_plus_famiglia 29,99 €/anno   (piano base "annuale")  in famiglia fino a 6 persone dove lo store lo permette
// Tutti danno l'entitlement "plus".

export const CONFIG_ABBONAMENTI = {
  attivi: false,
  // Prima versione per l'App Store (scelta di Fabrizio, 13/12/2026): su iPhone Plus non si vede
  // per niente (niente prezzi, niente "in arrivo", niente inviti a passare a Plus). I limiti
  // gratuiti restano. Metti true quando gli acquisti su iOS sono pronti.
  mostraPlusSuIos: false,
  // Stessa scelta per la prima versione sul Play Store (Fabrizio, 14/12/2026). true quando
  // Google Play Billing è pronto (vedi ABBONAMENTI.md).
  mostraPlusSuAndroid: false,
  revenueCatChiaveIos: '',            // "appl_..." da RevenueCat → Project settings → API keys
  revenueCatChiaveAndroid: '',        // "goog_..."
  offerta: 'default',                 // offering di RevenueCat (se vuoto usa quella "current")
  // Solo testo, finché lo store non risponde con i prezzi veri (che possono cambiare per paese).
  prezziIndicativi: [
    { id: 'annuale', titolo: 'Annuale', prezzo: '19,99 €/anno', nota: 'Risparmi il 33%' },
    { id: 'mensile', titolo: 'Mensile', prezzo: '2,49 €/mese' },
    { id: 'famiglia', titolo: 'Famiglia', prezzo: '29,99 €/anno', nota: 'Plus per te e fino a 5 familiari' },
  ],
};
const GESTIONE_ANDROID = 'https://play.google.com/store/account/subscriptions?package=com.wowak83.farmaciadicasa';
const GESTIONE_IOS = 'https://apps.apple.com/account/subscriptions';

// 'ios' | 'android' | 'web'
export function piattaforma() {
  const p = window.Capacitor?.getPlatform?.();
  return p === 'ios' || p === 'android' ? p : 'web';
}
function chiave() {
  const p = piattaforma();
  return p === 'ios' ? CONFIG_ABBONAMENTI.revenueCatChiaveIos : p === 'android' ? CONFIG_ABBONAMENTI.revenueCatChiaveAndroid : '';
}

// Se l'app deve parlare di Plus (pannello, prezzi, badge, inviti). Sul web sempre; nelle app
// solo quando i rispettivi interruttori sono accesi.
export function plusVisibile() {
  const p = piattaforma();
  if (p === 'ios') return !!CONFIG_ABBONAMENTI.mostraPlusSuIos;
  if (p === 'android') return !!CONFIG_ABBONAMENTI.mostraPlusSuAndroid;
  return true;
}

// Acquisti nell'app (StoreKit o Google Play Billing).
export function acquistiDisponibili() {
  return !!(CONFIG_ABBONAMENTI.attivi && piattaforma() !== 'web' && chiave() && plusVisibile());
}

// Testi che cambiano tra App Store e Google Play.
export function testiStore() {
  if (piattaforma() === 'android') return {
    pagamento: 'Pagamento con il tuo account Google Play',
    annulla: 'Play Store → il tuo profilo → Pagamenti e abbonamenti → Abbonamenti',
    elimina: 'eliminare l\'account non annulla l\'abbonamento con Google Play. Annullalo dal Play Store → Pagamenti e abbonamenti → Abbonamenti, altrimenti continua a rinnovarsi.',
  };
  if (piattaforma() === 'ios') return {
    pagamento: 'Pagamento con il tuo ID Apple',
    annulla: 'Impostazioni → il tuo nome → Abbonamenti',
    elimina: 'eliminare l\'account non annulla l\'abbonamento con Apple. Annullalo da Impostazioni → il tuo nome → Abbonamenti, altrimenti continua a rinnovarsi.',
  };
  return {
    pagamento: 'Si acquista nelle app di Cerottino',
    annulla: 'lo store dove l\'hai acquistato (App Store o Google Play)',
    elimina: 'eliminare l\'account non annulla l\'abbonamento: annullalo nello store dove l\'hai acquistato (App Store o Google Play), altrimenti continua a rinnovarsi.',
  };
}

let Purchases = null;
let configurato = false;

async function plugin() {
  if (Purchases) return Purchases;
  const { registerPlugin } = await import('./vendor/capacitor-core.js');
  Purchases = registerPlugin('Purchases');
  return Purchases;
}

// Da chiamare dopo l'accesso: lega gli acquisti all'utente Firebase (appUserID = uid),
// così l'estensione di RevenueCat sa a quale account dare Plus.
export async function avviaAcquisti(uid) {
  if (!acquistiDisponibili() || !uid) return false;
  const P = await plugin();
  if (!configurato) {
    await P.configure({ apiKey: chiave(), appUserID: uid });
    configurato = true;
  } else {
    await P.logIn({ appUserID: uid });
  }
  return true;
}

export async function chiudiAcquisti() {
  if (!configurato || !Purchases) return;
  try { await Purchases.logOut(); } catch (_) { /* utente anonimo: niente da fare */ }
}

// Ordine e nomi dei piani, da un identificativo di prodotto o pacchetto.
export function idPiano(identificativo, tipo) {
  const s = String(identificativo || '').toLowerCase();
  if (s.includes('famiglia')) return 'famiglia';
  if (tipo === 'ANNUAL' || s.includes('annual')) return 'annuale';
  if (tipo === 'MONTHLY' || s.includes('mensil') || s.includes('month')) return 'mensile';
  return s || 'plus';
}
const ORDINE = ['annuale', 'mensile', 'famiglia'];

// [{ id: 'annuale'|'mensile'|'famiglia', titolo, prezzo, nota, pacchetto }] con l'annuale per primo.
export async function offerte() {
  const P = await plugin();
  const r = await P.getOfferings();
  const o = (CONFIG_ABBONAMENTI.offerta && r?.all?.[CONFIG_ABBONAMENTI.offerta]) || r?.current;
  const testi = Object.fromEntries(CONFIG_ABBONAMENTI.prezziIndicativi.map(p => [p.id, p]));
  return (o?.availablePackages || []).map(p => {
    const id = idPiano(p.product?.identifier || p.identifier, p.packageType);
    return { id, titolo: testi[id]?.titolo || p.product?.title || 'Plus', prezzo: p.product?.priceString || '', nota: testi[id]?.nota || '', pacchetto: p };
  }).sort((a, b) => (ORDINE.indexOf(a.id) + 99) % 99 - (ORDINE.indexOf(b.id) + 99) % 99);
}

const haPlus = info => !!info?.entitlements?.active?.plus;

// true se dopo l'acquisto Plus è attivo per lo store. Se l'utente annulla restituisce false.
export async function compra(pacchetto) {
  const P = await plugin();
  try {
    const r = await P.purchasePackage({ aPackage: pacchetto });
    return haPlus(r?.customerInfo);
  } catch (e) {
    if (e?.userCancelled || /cancel/i.test(String(e?.code || e?.message || ''))) return false;
    throw e;
  }
}

export async function ripristina() {
  const P = await plugin();
  const r = await P.restorePurchases();
  return haPlus(r?.customerInfo);
}

// Pagina dello store per gestire o annullare l'abbonamento.
export async function urlGestione() {
  const predefinito = piattaforma() === 'android' ? GESTIONE_ANDROID : GESTIONE_IOS;
  if (!acquistiDisponibili()) return predefinito;
  try {
    const P = await plugin();
    const r = await P.getCustomerInfo();
    return r?.customerInfo?.managementURL || predefinito;
  } catch (_) {
    return predefinito;
  }
}
