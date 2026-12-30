// Collegamenti del sito a social e App Store nei dati strutturati JSON-LD (PR 175): Google li legge
// per collegare sito, profili e app. Un JSON rotto o un indirizzo sbagliato non dà errori visibili,
// quindi lo controlliamo qui. Senza blocchi JSON-LD (prima della PR 175) non c'è niente da controllare.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const PAGINE = ['index.html', 'login.html'];
const APP_STORE = 'https://apps.apple.com/it/app/cerottino/id6846639026';
const blocchi = html => [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
const tutti = x => Array.isArray(x) ? x.flatMap(tutti) : x && typeof x === 'object' ? [x, ...tutti(x['@graph'] || [])] : [];

for (const pagina of PAGINE) {
  test(`dati strutturati di ${pagina}: JSON valido e collegamenti giusti`, () => {
    const html = fs.readFileSync(new URL(`../${pagina}`, import.meta.url), 'utf8');
    for (const testo of blocchi(html)) {
      let dati;
      assert.doesNotThrow(() => { dati = JSON.parse(testo); }, `JSON-LD non valido in ${pagina}`);
      for (const o of tutti(dati)) {
        if (o['@context']) assert.match(String(o['@context']), /^https:\/\/schema\.org\/?$/);
        for (const url of [].concat(o.sameAs || [], o.url || [], o.logo?.url || o.logo || [], o.installUrl || [], o.downloadUrl || []))
          if (typeof url === 'string') assert.match(url, /^https:\/\//, `indirizzo non https in ${pagina}: ${url}`);
        for (const url of [].concat(o.sameAs || [])) {
          if (/instagram/i.test(url)) assert.match(url, /^https:\/\/(www\.)?instagram\.com\/cerottino\.it\/?$/);
          if (/tiktok/i.test(url)) assert.match(url, /^https:\/\/(www\.)?tiktok\.com\/@cerottino\.it\/?$/);
          if (/apple\.com/i.test(url)) assert.ok(url.startsWith(APP_STORE), `App Store: ${url}`);
        }
        // Niente valutazioni o recensioni inventate (regole di Google sui dati strutturati).
        assert.equal(o.aggregateRating, undefined, `aggregateRating in ${pagina}`);
        assert.equal(o.review, undefined, `review in ${pagina}`);
      }
    }
  });
}
