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

test('wizard V3: ricerca separata, indietro e percorso della confezione successiva',()=>{
 const {el,document}=dom(),calls=[];document.querySelector=()=>({scrollTop:0});
 const c=vm.createContext({window:{},document,passoAggiuntaMed:'scelta',origineModuloMed:'scelta',medPerTerapia:false,medInModifica:null,addStato:{voce:null,lettura:null},gruppoAperto:null,timerCerca:null,agendaAttiva:()=>true,titoliModuloMed(){},aggiornaModuloIntegratore(){},clearTimeout(){},setTimeout(){},salvataggiInCorso:new Set(),soloLettura:()=>false,renderRisultatiAifa(){},chiudiGruppo(){},closeModal:id=>calls.push(id)});
 vm.runInContext(parte('function mostraPasso(p){','// Farmaco che si sta modificando'),c);
 vm.runInContext(parte('window.indietroAggiungiMed =','async function renderRisultatiAifa()'),c);
 c.mostraPasso('scelta');assert.equal(el.addScelta.style.display,'flex');assert.equal(el.addRicerca.style.display,'none');
 c.mostraPasso('ricerca');assert.equal(el.addScelta.style.display,'none');assert.equal(el.addRicerca.style.display,'flex');
 c.origineModuloMed='ricerca';c.mostraPasso('modulo');assert.equal(el.addModulo.style.display,'flex');
 c.window.indietroAggiungiMed();assert.equal(el.addRicerca.style.display,'flex');
 c.window.indietroAggiungiMed();assert.equal(el.addScelta.style.display,'flex');
 c.medPerTerapia=true;c.mostraPasso('scelta');assert.equal(el.mSerie.style.display,'none');
 assert.match(html,/function apriModulo\(voce, lettura\)\{[\s\S]*?CAMPI_MED\.forEach/);
 assert.match(html,/window\.altraConfezioneDopoFarmaco=[\s\S]*?stessoContesto\(medSalvato\)[\s\S]*?apriAggiungi\(\); avviaScansione\(\)/);
});

test('terapia V3: riepilogo e salvataggio condividono la stessa normalizzazione e conferma',()=>{
 assert.match(html,/const piano=preparaPianoTerapiaV3\(\); if\(!piano\)return;/);
 assert.match(html,/calc\.descriviFrequenza\(frequenza\)/);
 assert.match(html,/async function salvaTerapiaOra\(\)\{\s*if\(terapiaPassoV3!=='riepilogo'\|\|!document\.getElementById\('tV3Confermato'\)\.checked\)return;/);
 assert.match(html,/JSON\.stringify\(piano\)!==terapiaForm\.riepilogo/);
});
test('documento V3: scelta separata e ritorno preservano la stessa bozza',()=>{
 const {el,document}=dom(),calls=[];document.querySelector=()=>({scrollTop:0});document.getElementById('docFileScegli').click=()=>calls.push('file');
 const c=vm.createContext({window:{},document,docForm:{contesto:{profilo:'p'},id:null},stessoContesto:x=>x?.profilo==='p',soloLettura:()=>false,profiloAttivo:()=>({nome:'Io'}),closeModal:id=>calls.push(id),scattaFotoDoc:()=>calls.push('foto')});
 vm.runInContext(parte("let docPasso='origine';","window.apriNuovoDocumento"),c);
 c.passoDocumento('origine');assert.equal(el.docVerifica.style.display,'none');
 c.window.scegliOrigineDocumento('file');assert.equal(el.docVerifica.style.display,'flex');assert.deepEqual(calls,['file']);
 c.window.indietroDocumento();assert.equal(el.docOrigine.style.display,'flex');
 c.docForm.contesto.profilo='altro';c.window.scegliOrigineDocumento('foto');assert.deepEqual(calls,['file']);
});
test('lista acquisti: il debounce fissa il profilo e il payload prima di attendere',()=>{
 assert.match(html,/const ref = doc\(db, profiloPath\(\)\), chiave=ref\.path/);
 assert.match(html,/const dati=\{voci,tolti:lista\.tolti\.slice\(0,200\),agg:Date\.now\(\)\}/);
 assert.match(html,/updateDoc\(ref, \{ listaFarmacia: dati \}\)/);
});

test('cambio profilo differito: una revoca prevale su una notifica mentre è in corso un salvataggio',()=>{
 const {el,document}=dom(),calls=[],queue=[];
 document.activeElement={blur(){}};
 const c=vm.createContext({document,uid:'u',docForm:{salvataggio:true},salvataggiInCorso:new Set(),salvataggioApp:false,profili:[{id:'mio'}],profiliCondivisi:[{id:'figlio',_owner:'altro'}],setTimeout:fn=>{queue.push(fn);return queue.length},showToast:s=>calls.push(s)});
 // Esegui il controller reale, sostituendo solo l'effettivo cambio di profilo una volta sicuro.
 const codice=parte('let cambioDifferito=null,','  if(document.getElementById(\'modalWebcam\')');
 vm.runInContext(codice+"\n  calls.push([id,owner,silenzioso,revocato]);\n}",Object.assign(c,{calls}));
 c.switchProfilo('figlio','altro',true);c.switchProfilo('mio','u',true,true);c.switchProfilo('figlio','altro',true);
 assert.equal(el.v3CambioProfiloBlocco.hidden,false);assert.equal(calls.length,0);
 c.docForm.salvataggio=false;queue.shift()();assert.deepEqual(Array.from(calls[0]),['mio','u',true,true]);assert.equal(el.v3CambioProfiloBlocco.hidden,true);
});
