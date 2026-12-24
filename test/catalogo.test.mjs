// Prove del catalogo unito (AIFA + veterinari) sui file veri in catalogo/.
// Uso: npm test
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.document = { baseURI: 'http://localhost/farmacia/' };
globalThis.fetch = async url => {
  const nome = new URL(url).pathname.split('/').pop();
  return { ok: true, json: async () => JSON.parse(readFileSync(new URL('../catalogo/' + nome, import.meta.url), 'utf8')) };
};
const C = await import('../catalogo.js');
before(() => C.caricaCatalogo());

test('i farmaci umani si trovano ancora per AIC', () => {
  const v = C.trovaAic('012745016');      // Tachipirina sciroppo
  assert.ok(v && /TACHIPIRINA/.test(v.nome));
  assert.equal(v.veterinario, false);
  assert.match(v.foglietto, /^https:\/\/api\.aifa\.gov\.it\//);
});

test('Interceptor (veterinario) si trova per nome e per AIC', () => {
  const ris = C.cerca('interceptor');
  assert.ok(ris.length);
  assert.equal(ris[0].veterinario, true);
  assert.equal(ris[0].specie, 'Cani');
  const v = C.trovaAic('104293042');
  assert.equal(v.veterinario, true);
  assert.equal(v.foglietto, '');
  assert.equal(C.categoriaDa(v), 'Antiparassitario');
  assert.deepEqual(C.quantitaDa(v), { quantita: 6, unita: 'compresse' });
});

test('per un animale i veterinari vengono prima', () => {
  const umano = C.cerca('amoxicillina', 40, false);
  const animale = C.cerca('amoxicillina', 40, true);
  assert.equal(umano[0].veterinario, false);
  assert.equal(animale[0].veterinario, true);
});

test('confezione veterinaria dal GTIN del Data Matrix', () => {
  const vet = JSON.parse(readFileSync(new URL('../catalogo/vet.json', import.meta.url), 'utf8'));
  const [gtin, aic] = vet.g;
  assert.equal(C.trovaGtin(gtin).aic, aic);
  assert.equal(C.trovaGtin('05420036924678'), null);   // Interceptor: il Ministero non riporta il GTIN
});

test('categoria dal principio attivo per i farmaci per uso umano', () => {
  const v = (principio, forma = 'Compressa', descrizione = '') => ({ principio, forma, descrizione });
  assert.equal(C.categoriaDa(v('PARACETAMOLO')), 'Analgesico');
  assert.equal(C.categoriaDa(v('IBUPROFENE')), 'Antinfiammatorio');
  assert.equal(C.categoriaDa(v('AMOXICILLINA TRIIDRATO/ACIDO CLAVULANICO')), 'Antibiotico');
  assert.equal(C.categoriaDa(v('CEFIXIMA')), 'Antibiotico');
  assert.equal(C.categoriaDa(v('CETIRIZINA DICLORIDRATO')), 'Antiistaminico');
  assert.equal(C.categoriaDa(v('PANTOPRAZOLO SODICO SESQUIIDRATO')), 'Gastrointestinale');
  assert.equal(C.categoriaDa(v('COLECALCIFEROLO')), 'Vitamina/Integratore');
  assert.equal(C.categoriaDa(v('TETRIZOLINA', 'Collirio, soluzione')), 'Collirio/Nasale');
  assert.equal(C.categoriaDa(v('ATORVASTATINA')), '');
});

test('stato della confezione: autorizzata, sospesa, non più in elenco', () => {
  assert.equal(C.statoAic('012745016'), 'autorizzata');
  // Le confezioni sospese cambiano a ogni aggiornamento: prendiamo la prima del file.
  const sospesa = JSON.parse(readFileSync(new URL('../catalogo/aifa.json', import.meta.url), 'utf8')).s[0];
  if (sospesa) {
    assert.equal(C.statoAic(sospesa), 'sospesa');
    assert.equal(C.trovaAic(sospesa).sospeso, true);
  }
  assert.equal(C.statoAic('999999999'), 'assente');
  assert.equal(C.statoAic(''), null);
  assert.equal(C.statoAic(undefined), null);
});

test('il link al foglietto viene dal catalogo in uso, altrimenti resta quello salvato', () => {
  const vecchio = 'https://api.aifa.gov.it/aifa-bdf-eif-be/1.0.0/organizzazione/1/farmaci/012745/stampati?ts=FI';
  assert.equal(C.fogliettoAttuale(vecchio, '012745016'), C.trovaAic('012745016').foglietto);
  assert.equal(C.fogliettoAttuale(vecchio, '999999999'), vecchio);
  assert.equal(C.fogliettoAttuale(vecchio, ''), vecchio);
  assert.equal(C.fogliettoAttuale('', '104293042'), '');   // veterinario: nessun foglietto AIFA
});

test('versione del catalogo: file versione.json coerente', () => {
  const ver = JSON.parse(readFileSync(new URL('../catalogo/versione.json', import.meta.url), 'utf8'));
  assert.equal(ver.aifa, C.versioneCatalogo());
  assert.equal(ver.vet, C.versioneCatalogoVet());
  assert.ok(C.piuNuovo('2027-01-24', '2026-12-24'));
  assert.ok(!C.piuNuovo('2026-12-24', '2026-12-24'));
  assert.ok(!C.piuNuovo(undefined, '2026-12-24'));
  assert.ok(C.piuNuovo('2026-12-24', undefined));
});
