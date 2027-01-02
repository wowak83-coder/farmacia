import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const parte=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i+a.length);assert.ok(i>=0&&j>i);return html.slice(i,j);};
const dom=()=>{const el={};return {el,document:{getElementById:id=>el[id]??=( {style:{display:'none'},value:'',checked:false,textContent:''})}};};
test('wizard farmaco: dopo ricetta torna alle opzioni, terapia esplicita e nello stesso profilo',()=>{
 const {el,document}=dom(),calls=[];
 const c=vm.createContext({window:{},document,currentProfiloId:'p1',proprietario:()=> 'u',soloLettura:()=>false,medicinali:[{id:'m'}],apriNuovoDocumento:id=>calls.push(['doc',id]),aggiornaCampoNre(){},docForm:{},openModal:id=>calls.push(['open',id]),closeModal:id=>calls.push(['close',id]),showToast(){},showPage:x=>calls.push(['page',x]),apriNuovaTerapia:id=>calls.push(['terapia',id])});
 vm.runInContext(parte('let medSalvato = null;','// Eliminando un farmaco'),c);
 c.mostraMedSalvato('m','Demo',true);c.window.ricettaDopoFarmaco();
 assert.equal(c.docForm.ritorno.tipo,'farmaco');assert.equal(el.docTipo.value,'ricetta');
 assert.ok(calls.some(x=>x[0]==='doc'&&x[1]==='m'));
 vm.runInContext(parte('function ritornaDaDocumento(){','function liberaAnteprime(){'),c);
 c.ritornaDaDocumento(); assert.equal(c.docForm.ritorno,null); assert.equal(calls.at(-1)[1],'modalMedSalvato');
 c.window.terapiaDopoFarmaco();assert.deepEqual(calls.at(-1),['terapia','m']);
 c.currentProfiloId='p2'; const n=calls.length;c.window.terapiaDopoFarmaco();assert.equal(calls.length,n);
});
test('ritorno da aggiunta documento: apre solo appuntamento del profilo corrente',()=>{
 const calls=[];const c=vm.createContext({docForm:{ritorno:{tipo:'appuntamento',id:'a',profilo:'p'}},appuntamenti:[{id:'a'}],stessoContesto:x=>x?.profilo==='p',apriAppuntamento:id=>calls.push(id)});
 vm.runInContext(parte('function ritornaDaDocumento(){','function liberaAnteprime(){'),c);c.ritornaDaDocumento();assert.deepEqual(calls,['a']);assert.equal(c.docForm.ritorno,null);
 c.docForm.ritorno={tipo:'appuntamento',id:'a',profilo:'altro'};c.ritornaDaDocumento();assert.equal(calls.length,1);
});
test('scorte: scelta unica, acquisto e residuo non sovrapposti, uso manuale conservato',()=>{
 const {el,document}=dom();const m={id:'m',quantita:10};
 const c=vm.createContext({window:{},document,medicinali:[m],aggiornaScorteMedId:'m',consumoGiornaliero:()=>0});
 vm.runInContext(parte('window.scegliModoScorte =','function aggiornaConfezioni()'),c);
 c.window.scegliModoScorte('');assert.equal(el.scorteScelta.style.display,'');assert.equal(el.scorteCompra.style.display,'none');assert.equal(el.scorteQtaWrap.style.display,'none');
 c.window.scegliModoScorte('compra');assert.equal(el.scorteCompra.style.display,'');assert.equal(el.scorteQtaWrap.style.display,'none');
 c.window.scegliModoScorte('residuo');assert.equal(el.scorteCompra.style.display,'none');assert.equal(el.scorteUsa.style.display,'');assert.equal(el.scorteQtaWrap.style.display,'');
 m.quantita=null;c.window.scegliModoScorte('compra');assert.equal(el.scorteCompra.style.display,'none');assert.equal(el.scorteQtaWrap.style.display,'');
});
test('collegamento documenti: nessuna sovrascrittura e profilo fissato nella transazione',()=>{
 assert.match(html,/const ref=doc\(docCol\(\),docId\), visitaRef=doc\(appCol\(\),c.id\)/);
 assert.match(html,/!visita.exists\(\)\|\|!snap.exists\(\)/);
 assert.match(html,/if\(attuale.appuntamentoId\)/);
 assert.match(html,/raw.cif&&!k/);
 assert.match(html,/P.apri\('documento',k,raw\)/);
 assert.match(html,/P.modifica\('documento',k,attuale,mod\)/);
 assert.match(html,/documenti.filter\(d=>!d.appuntamentoId\)/);
});
