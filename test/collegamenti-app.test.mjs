// Link d'invito che aprono l'app (Universal Links, PR 182): il file sul sito, Jekyll che lo pubblica
// e l'entitlement dell'app devono andare d'accordo, altrimenti il link da WhatsApp apre il browser
// senza nessun errore visibile. Prima della PR 182 il file non c'è e non presente niente da controllare.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const qui = p => new URL(`../${p}`, import.meta.url);
const AASA = '.well-known/apple-app-site-association';
const APP_ID = '2V8ZVUQG8H.com.wowak83.farmaciadicasa';
const presente = fs.existsSync(qui(AASA));

test('Universal Links: file sul sito valido, pubblicato da Jekyll e dichiarato nell\'app', { skip: !presente && 'manca ' + AASA }, () => {
  const testo = fs.readFileSync(qui(AASA), 'utf8');
  let dati;
  assert.doesNotThrow(() => { dati = JSON.parse(testo); }, 'apple-app-site-association non è JSON valido');
  const dettagli = dati?.applinks?.details;
  assert.ok(Array.isArray(dettagli) && dettagli.length, 'applinks.details vuoto');
  const nostro = dettagli.find(d => [].concat(d.appIDs || d.appID || []).includes(APP_ID));
  assert.ok(nostro, `manca l'app ${APP_ID}`);
  // Solo i link d'invito aprono l'app: il resto del sito resta nel browser.
  const comp = nostro.components || [];
  assert.ok(comp.some(c => c['?'] && 'invito' in c['?']), 'nessun componente per ?invito=');
  assert.ok(!comp.some(c => c['/'] === '*' && !c['?'] && !c.exclude), 'un componente "/*" aprirebbe tutto il sito nell\'app');
  // Niente estensione e niente redirect: Apple lo vuole servito così com'è.
  assert.ok(!fs.existsSync(qui(AASA + '.json')));

  const config = fs.readFileSync(qui('_config.yml'), 'utf8');
  assert.match(config, /include:\s*(\n\s*-\s*)?\[?\s*['"]?\.well-known/, '_config.yml deve includere .well-known (Jekyll salta le cartelle col punto)');

  const ent = fs.readFileSync(qui('ios/App/App/App.entitlements'), 'utf8');
  assert.match(ent, /com\.apple\.developer\.associated-domains[\s\S]*?<string>applinks:www\.cerottino\.it<\/string>/, 'App.entitlements senza applinks:www.cerottino.it');
});

test('il link d\'invito dell\'app punta al dominio dei Universal Links', { skip: !presente && 'manca ' + AASA }, () => {
  const html = fs.readFileSync(qui('index.html'), 'utf8');
  const link = [...html.matchAll(/https:\/\/([a-z.]+)\/\?invito=/g)].map(m => m[1]);
  assert.ok(link.length, 'nessun link ?invito= in index.html');
  for (const host of link) assert.equal(host, 'www.cerottino.it', `link d'invito su ${host}: senza www non apre l'app`);
});
