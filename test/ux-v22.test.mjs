// Regressione navigazione V2.2, senza Firebase o dati reali.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const parte=(inizio,fine)=>{const a=html.indexOf(inizio),b=html.indexOf(fine,a+inizio.length);assert.ok(a>=0&&b>a);return html.slice(a,b);};
function elemento(){const classi=new Set(),attr=new Map();return {style:{},classList:{add:x=>classi.add(x),remove:x=>classi.delete(x),contains:x=>classi.has(x)},setAttribute:(k,v)=>attr.set(k,v),removeAttribute:k=>attr.delete(k),getAttribute:k=>attr.get(k),focus(){this.focused=true;}};}
test('Farmaci resta selezionato nelle terapie, Salute nei documenti e nei contatti',()=>{
 const ids=['Oggi','Armadietto','Terapie','Agenda','Documenti','Contatti','Altro'];
 const el=Object.fromEntries([...ids.map(x=>'page'+x),...['Oggi','Armadietto','Agenda','Altro'].map(x=>'nav'+x),'btnAggiungi'].map(x=>[x,elemento()]));
 const c=vm.createContext({window:{scrollTo(){}},document:{getElementById:x=>el[x],querySelectorAll:s=>Object.entries(el).filter(([x])=>x.startsWith(s==='.page'?'page':'nav')).map(([,e])=>e)},renderAltro(){},renderRiepilogoOggi(){},renderAgenda(){},renderContatti(){},soloLettura:()=>false});
 vm.runInContext(parte("let paginaCorrente='Oggi';",'window.azionePrincipale'),c);
 for(const [pagina,nav] of [['Terapie','Armadietto'],['Documenti','Altro'],['Contatti','Altro'],['Agenda','Agenda'],['Oggi','Oggi'],['Armadietto','Armadietto']]){
  c.window.showPage(pagina);
  assert.ok(el['page'+pagina].classList.contains('active'));
  assert.equal(el['nav'+nav].getAttribute('aria-current'),'page');
  assert.equal(Object.keys(el).filter(x=>x.startsWith('nav')&&el[x].getAttribute('aria-current')==='page').length,1);
 }
});
test('Ce l’ho in casa azzera i filtri precedenti e apre la ricerca solo con inventario',()=>{
 for(const n of [0,1]){
  const input={value:'farmaco',focus(){this.focused=true;}};
  const azioni=[];
  const c=vm.createContext({window:{},armFilter:'exp',armSezione:'vet',armQuery:'abc',medicinali:Array(n),document:{getElementById:()=>input},azzeraRicercaArmadietto(){input.value='';},showPage:x=>azioni.push(x),renderArmadietto:()=>azioni.push('render')});
  vm.runInContext(parte('window.verificaInCasa =','window.cercaArmadietto ='),c);c.window.verificaInCasa();
  assert.equal(c.armFilter,'tutti');assert.equal(c.armSezione,'tutte');assert.equal(input.value,'');assert.deepEqual(azioni,['Armadietto','render']);assert.equal(!!input.focused,!!n);
 }
});
test('Oggi senza terapia offre l’inventario, senza modificare la registrazione delle dosi',()=>{
 for(const readonly of [false,true]){
  const el={oggiWrap:{},oggiExtra:{querySelector:()=>null},oggiSub:{},oggiAzioneCura:{style:{}},oggiAzioneDoc:{style:{}},oggiAzioneCuraTesto:{}};
  const c=vm.createContext({document:{getElementById:x=>el[x]},renderRiepilogoOggi(){},dosiDiOggi:()=>[],terapie:[],medicinali:[],soloLettura:()=>readonly,htmlBisogno:()=>'',ic:()=>'',CHEVRON:''});
  vm.runInContext(parte('function renderOggi(){','// --- Scheda Oggi:'),c);c.renderOggi();
  assert.match(el.oggiWrap.innerHTML,/Parti dai farmaci/);assert.equal(el.oggiAzioneCuraTesto.textContent,'Imposta le assunzioni');assert.equal(el.oggiWrap.innerHTML.includes('Aggiungi farmaco'),!readonly);
 }
 const el={oggiWrap:{},oggiExtra:{querySelector:()=>null},oggiSub:{},oggiAzioneCura:{style:{}},oggiAzioneDoc:{style:{}},oggiAzioneCuraTesto:{}};
 const c=vm.createContext({document:{getElementById:x=>el[x]},renderRiepilogoOggi(){},terapie:[{attiva:true}],soloLettura:()=>false,dosiDiOggi:()=>[{ora:'08:00',presa:true,nome:'A',dettaglio:'Demo',terapiaId:'t',chiave:'a'},{ora:'23:59',presa:false,nome:'B',dettaglio:'Demo',terapiaId:'t',chiave:'b'}],htmlBisogno:()=>'',ic:()=>'',esc:x=>x,jsArg:JSON.stringify});
 vm.runInContext(parte('function renderOggi(){','// --- Scheda Oggi:'),c);c.renderOggi();
 assert.match(el.oggiExtra.innerHTML,/Segna come non presa/);assert.match(el.oggiWrap.innerHTML,/Registra assunzione/);assert.match(el.oggiWrap.innerHTML,/Segna come presa/);assert.match(el.oggiWrap.innerHTML,/segnaDose/);
});
test('le destinazioni storiche restano presenti e collegate',()=>{
 for(const pagina of ['Oggi','Armadietto','Terapie','Agenda','Documenti','Contatti','Altro'])assert.match(html,new RegExp('id="page'+pagina+'"'));
 assert.match(html,/id="navArmadietto"[^>]*>[\s\S]*?<\/svg>Farmaci/);
 assert.match(html,/id="navAltro"[^>]*>[\s\S]*?<\/svg>Salute/);
 assert.match(html,/riga\('doc','Documenti'[\s\S]*?showPage\('Documenti'\)/);
 assert.match(html,/riga\('user',[\s\S]*?showPage\('Contatti'\)/);
});

test('la V3 espone le azioni principali e le destinazioni Salute senza dati simulati',()=>{
 assert.match(html,/data-layout="v3"/);assert.match(html,/id="oggiExtra"/);assert.match(html,/class="v3-hero dose next"/);
 assert.match(html,/window\.azionePrincipale = \(\) => apriCosaAggiungere\(\)/);
 assert.match(html,/id="altroRiferimenti"/);assert.match(html,/Visite precedenti[\s\S]*?setVistaAgenda\('cron'\)/);
 assert.match(html,/data-v3-edit>Salva un documento/); assert.match(html,/data-v3-edit>Segna una visita/);
});
