// Abbonamento Cerottino Plus con gli acquisti in-app di Apple (StoreKit), tramite RevenueCat.
//
// SPENTO finché non c'è l'account Apple Developer a pagamento: con attivi = false l'app mostra
// spazio, avvisi e la schermata Plus, ma il pulsante "Abbonati" dice che arriva a breve.
// Per accenderlo segui ABBONAMENTI.md (prodotti in App Store Connect, RevenueCat, estensione Firebase).
//
// Perché RevenueCat: controlla le ricevute di Apple sul suo server (non ci si può fidare dell'app),
// gestisce rinnovi, rimborsi, prove gratuite e "Ripristina acquisti", e con la sua estensione
// Firebase mette sull'account il segno revenueCatEntitlements: ['plus'] che leggono le regole.
// Gratis fino a 2.500 $ di incassi al mese.
//
// Sul web (PWA) non si compra: chi ha Plus dall'iPhone lo ritrova anche qui, perché è legato all'account.

export const CONFIG_ABBONAMENTI = {
  attivi: false,
  revenueCatChiaveIos: '',            // "appl_..." da RevenueCat → Project settings → API keys
  offerta: 'default',                 // offering di RevenueCat (se vuoto usa quella "current")
  prezziIndicativi: { mensile: '1,99 €/mese', annuale: '19,99 €/anno' },   // solo testo, finché StoreKit non risponde
};

let Purchases = null;
let configurato = false;

export function acquistiDisponibili(isNative) {
  return !!(CONFIG_ABBONAMENTI.attivi && isNative && CONFIG_ABBONAMENTI.revenueCatChiaveIos);
}

async function plugin() {
  if (Purchases) return Purchases;
  const { registerPlugin } = await import('./vendor/capacitor-core.js');
  Purchases = registerPlugin('Purchases');
  return Purchases;
}

// Da chiamare dopo l'accesso: lega gli acquisti all'utente Firebase (appUserID = uid),
// così l'estensione di RevenueCat sa a quale account dare Plus.
export async function avviaAcquisti(isNative, uid) {
  if (!acquistiDisponibili(isNative) || !uid) return false;
  const P = await plugin();
  if (!configurato) {
    await P.configure({ apiKey: CONFIG_ABBONAMENTI.revenueCatChiaveIos, appUserID: uid });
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

// [{ id: 'mensile'|'annuale'|..., titolo, prezzo, pacchetto }]
export async function offerte() {
  const P = await plugin();
  const r = await P.getOfferings();
  const o = (CONFIG_ABBONAMENTI.offerta && r?.all?.[CONFIG_ABBONAMENTI.offerta]) || r?.current;
  const nomi = { MONTHLY: 'mensile', ANNUAL: 'annuale' };
  return (o?.availablePackages || []).map(p => ({
    id: nomi[p.packageType] || p.identifier,
    titolo: p.packageType === 'ANNUAL' ? 'Annuale' : p.packageType === 'MONTHLY' ? 'Mensile' : (p.product?.title || 'Plus'),
    prezzo: p.product?.priceString || '',
    pacchetto: p,
  }));
}

const haPlus = info => !!info?.entitlements?.active?.plus;

// true se dopo l'acquisto Plus è attivo per Apple. Se l'utente annulla restituisce false.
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

// Pagina di Apple per gestire o annullare l'abbonamento.
export async function urlGestione() {
  try {
    const P = await plugin();
    const r = await P.getCustomerInfo();
    return r?.customerInfo?.managementURL || 'https://apps.apple.com/account/subscriptions';
  } catch (_) {
    return 'https://apps.apple.com/account/subscriptions';
  }
}
