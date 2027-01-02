import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as F from '../farmacie.js';

test('Maps per farmacie aperte usa la zona scelta, non dati del profilo', () => {
  let url = new URL(F.linkMapsFarmacieAperte());
  assert.equal(url.origin,'https://www.google.com');
  assert.equal(url.pathname,'/maps/search/');
  assert.equal(url.searchParams.get('api'),'1');
  assert.equal(url.searchParams.get('query'),'farmacie aperte ora vicino a me');
  url = new URL(F.linkMapsFarmacieAperte('GENOVA','GE'));
  assert.equal(url.searchParams.get('query'),'farmacie aperte ora Genova GE');
  assert.equal(F.doveCercareTurni({comune:'GENOVA',sigla:'GE'}).length,1);
});

test('solo partner presenti nel risultato e vicini sono in evidenza', () => {
  const lista=[{codice:1,km:1},{codice:2,km:2},{codice:3,km:8},{codice:4,km:null}];
  const partner=F.codiciPartner({partner:[{codice:2},{codice:3},{codice:4},{codice:99}]});
  assert.deepEqual(F.partnerVicine(lista,partner).map(f=>f.codice),[2]);
  assert.deepEqual(F.partnerVicine(lista,partner,{senzaDistanza:true}).map(f=>f.codice),[2,4]);
  assert.deepEqual(F.partnerVicine(lista,new Set()),[]);
  assert.deepEqual(lista.map(f=>f.codice),[1,2,3,4]);
});
