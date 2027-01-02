// Scenario portato dal banco di prova usato per il test plan: scorte-avvisi
import { pdfProva, esportaZip, FILE, scenario, T, ok, RIS, browser, utente, E, toast, testo, aggiungiFarmaco, nuovoProfilo, vaiProfilo, nuovaPagina, leggi, ids, BASE, PW, oob, link, reset, fsx, fs, execSync, TMP, ROOT, expect } from './compat.mjs';

scenario('scorte-avvisi [AGE-18] [AGE-19] [AGE-20] [ARM-32] [ARM-33] [ARM-34] [CNT-19] [CNT-20] [PRO-08] [PRO-07]', async () => {
  const patch = async (path, fields) => { const mask = Object.keys(fields).map(k => 'updateMask.fieldPaths=' + k).join('&'); const r = await fetch(`${fsx}/${path}?${mask}`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields }) }); return r.status; };
  const SUF = Date.now().toString(36).slice(-5);
  const U = await utente(`p86.${SUF}@example.test`, { nome: 'Pia' });
  const P0 = (await ids(`users/${U.uid}/profili`))[0];
  // CNT-20: una farmacia partner finta (Abbiategrasso, codice 3203) al posto del file vero.
  await U.route('**/partner-farmacie.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ partner: [{ codice: 3203 }] }) }));
  const dataTra = g => { const d = new Date(); d.setDate(d.getDate() + g); return d.toISOString().slice(0, 10); };
  // AGE-20 + AGE-19
  await T('AGE-20', async () => {
    await E(U, () => { openModal('modalImpostazioni'); }); await U.waitForTimeout(300);
    const riga = await E(U, () => { const r = document.getElementById('rigaAvvisiApp'); return r && getComputedStyle(r).display !== 'none'; });
    await E(U, () => { closeModal('modalImpostazioni'); apriAvvisiPredefiniti(); }); await U.waitForTimeout(300);
    const prima = await E(U, () => [...document.querySelectorAll('#predAvvisi .chip.active')].map(b => b.textContent));
    await E(U, () => { scegliPred('ore2'); scegliPred('settimana'); salvaAvvisiPredefiniti(); }); await U.waitForTimeout(500);
    const t = await toast(U);
    await E(U, () => { showPage('Agenda'); apriNuovoAppuntamento(); }); await U.waitForTimeout(300);
    const nuovo = await E(U, () => [...document.querySelectorAll('#appAvvisi .chip.active')].map(b => b.textContent));
    await E(U, () => closeModal('modalApp'));
    ok('AGE-20', /Il giorno prima/.test(prima.join()) && /2 ore prima/.test(prima.join()) && /Promemoria salvati/.test(t) && nuovo.join() === 'Una settimana prima,Il giorno prima',
      `riga in Account (solo nell'app: ${riga ? 'visibile' : 'nascosta sul web'}); predefiniti di partenza: ${prima.join(', ')}; dopo la modifica "${t}"; nuovo appuntamento parte con: ${nuovo.join(', ')}`);
  });
  await T('AGE-19', async () => {
    await E(U, () => { apriNuovoAppuntamento(); }); await U.waitForTimeout(300);
    const tutte = await E(U, () => [...document.querySelectorAll('#appAvvisi .chip')].map(b => b.textContent));
    await E(U, d => { scegliAvviso('settimana'); scegliAvviso('mattina'); scegliAvviso('ore3'); document.getElementById('appTitolo').value = 'Controllo'; document.getElementById('appData').value = d; document.getElementById('appOra').value = '10:00'; salvaAppuntamento(); }, dataTra(20)); await U.waitForTimeout(2000);
    const a = (await leggi(`users/${U.uid}/profili/${P0}/appuntamenti`)).documents?.[0];
    const av = (a?.fields?.avvisi?.arrayValue?.values || []).map(v => v.stringValue);
    // nessuno
    await E(U, d => { apriNuovoAppuntamento(); [...window.__dummy || []]; }, 0); await U.waitForTimeout(300);
    await E(U, d => { for (const b of [...document.querySelectorAll('#appAvvisi .chip.active')]) b.click(); }); await U.waitForTimeout(200);
    const vuoto = await testo(U, '#appAvvisiWrap');
    await E(U, d => { document.getElementById('appTitolo').value = 'Senza avvisi'; document.getElementById('appData').value = d; salvaAppuntamento(); }, dataTra(21)); await U.waitForTimeout(2000);
    const docs = (await leggi(`users/${U.uid}/profili/${P0}/appuntamenti`)).documents || [];
    const b = docs.find(d => d.fields?.avvisi && (d.fields.avvisi.arrayValue.values || []).length === 0);
    ok('AGE-19', tutte.length === 6 && av.join() === 'vigilia,mattina,ore3' && !!b, `scelte: ${tutte.join(', ')}; salvato con ${av.join(', ')} (tolto "settimana" dai predefiniti, aggiunti mattina e 3 ore); senza avvisi: "${vuoto.replace(/\n/g, ' ').slice(0, 120)}", salvato avvisi [] ${!!b}. Promemoria veri solo sul telefono.`);
  });
  // Animale + antiparassitario
  await E(U, () => { apriProfilo(); setTipoProfilo('animale'); setSpecie('Cane'); document.getElementById('pNome').value = 'Fido'; salvaProfiloNuovo(); });
  await U.waitForTimeout(4000);
  const PA = (await leggi(`users/${U.uid}/profili`)).documents.find(d => d.fields.nome?.stringValue === 'Fido').name.split('/').pop();
  await vaiProfilo(U, PA);
  await T('AGE-18', async () => {
    await E(U, d => { showPage('Agenda'); apriNuovoAppuntamento({ tipo: 'antiparassitario', titolo: 'Antiparassitario', ripeti: 1 }); document.getElementById('appData').value = d; salvaAppuntamento(); }, dataTra(-1)); await U.waitForTimeout(2000);
    const id = (await ids(`users/${U.uid}/profili/${PA}/appuntamenti`))[0];
    await E(U, i => apriAppuntamento(i), id); await U.waitForTimeout(600);
    const det = await testo(U, '#modalAppDettaglio');
    await E(U, i => { document.getElementById('appDetEsito').value = 'Prodotto X, nessuna reazione'; salvaEsito(i, true); }, id); await U.waitForTimeout(1500);
    const det2 = await testo(U, '#modalAppDettaglio');
    ok('AGE-18', /Segna come fatto/.test(det) && !/Com.è andata/i.test(det) && !/domande per il medico/i.test(det) && /Fatto/.test(det2) && /Fissa il prossimo/i.test(det2),
      `prima: "Segna come fatto" ${/Segna come fatto/.test(det)}, "Com'è andata" ${/Com.è andata/i.test(det)}, domande ${/domande per il/i.test(det)}, parla di veterinario ${/veterinari/i.test(det)}; dopo: "${(det2.match(/Fatto[^\n]*\n?[^\n]*/) || [''])[0].replace(/\n/g, ' / ')}", "Fissa il prossimo" ${/Fissa il prossimo/i.test(det2)}`);
    await E(U, () => closeModal('modalAppDettaglio'));
  });
  await vaiProfilo(U, P0);
  // Scorte
  await T('ARM-32', async () => {
    await aggiungiFarmaco(U, 'Antidolorifico prova', '3');
    const mid = (await leggi(`users/${U.uid}/profili/${P0}/medicinali`)).documents.find(d => d.fields.nome?.stringValue === 'Antidolorifico prova').name.split('/').pop();
    // Dalla 1.0.8 l'app legge i farmaci dall'armadietto di casa (la copia nel profilo resta per le app vecchie).
    for (const per of [`users/${U.uid}/profili/${P0}/medicinali/${mid}`, `users/${U.uid}/armadietto/${mid}`])
      await patch(per, { confezione: { stringValue: '20 compresse rivestite' }, unita: { stringValue: 'compresse' } });
    await U.waitForTimeout(1500);
    await E(U, i => apriAggiornaScorte(i, 'compra'), mid); await U.waitForTimeout(400);
    const per = await E(U, () => document.getElementById('scortePerConf').value); const info = await testo(U, '#scorteInfo');
    await E(U, () => { cambiaConfezioni(1); salvaComprato(); }); await U.waitForTimeout(1500); const t = await toast(U);
    const q = (await leggi(`users/${U.uid}/profili/${P0}/medicinali/${mid}`)).fields.quantita;
    // farmaco senza pezzi
    await aggiungiFarmaco(U, 'Sciroppo prova', '1');
    const sid = (await leggi(`users/${U.uid}/profili/${P0}/medicinali`)).documents.find(d => d.fields.nome?.stringValue === 'Sciroppo prova').name.split('/').pop();
    await E(U, i => apriAggiornaScorte(i, 'compra'), sid); await U.waitForTimeout(400);
    const per2 = await E(U, () => document.getElementById('scortePerConf').value);
    await E(U, () => salvaComprato()); await U.waitForTimeout(400); const t2 = await toast(U); await E(U, () => closeModal('modalScorte'));
    ok('ARM-32', per === '20' && JSON.stringify(q).includes('43') && /Scrivi quanti pezzi/.test(t2) && per2 === '', `info "${info}"; pezzi proposti dalla confezione "${per}"; 2 confezioni → "${t}", scorte ${JSON.stringify(q)}; senza pezzi noti campo vuoto e "${t2}"`);
    globalThis.MID = mid;
  });
  await T('ARM-33', async () => {
    const mid = globalThis.MID;
    await E(U, i => apriAggiornaScorte(i, 'residuo'), mid); await U.waitForTimeout(400);
    const usa = await E(U, () => getComputedStyle(document.getElementById('scorteUsa')).display !== 'none');
    await E(U, () => { document.getElementById('scorteMinimo').value = '41'; document.getElementById('scorteUsate').value = '2'; salvaUsate(); }); await U.waitForTimeout(1500); const t = await toast(U);
    const f = (await leggi(`users/${U.uid}/profili/${P0}/medicinali/${mid}`)).fields;
    await E(U, () => showPage('Armadietto')); await U.waitForTimeout(800);
    const avv = await testo(U, '#scorteProattivoList');
    ok('ARM-33', usa && /Ne restano 41/.test(t) && JSON.stringify(f.minimo).includes('41') && /Antidolorifico prova/.test(avv), `"Ne ho usate" visibile (senza terapia) ${usa}; 2 usate → "${t}"; avviso a 41 salvato; con 41 rimaste... avvisi: "${avv.replace(/\n/g, ' / ').slice(0, 160)}"`);
  });
  await T('ARM-34', async () => {
    await E(U, () => apriAggiornaScorte(globalThis.__x || '', ''), 0).catch(() => {});
    const mid = globalThis.MID;
    await E(U, i => { apriAggiornaScorte(i, 'residuo'); document.getElementById('scorteUsate').value = '5'; salvaUsate(); }, mid); await U.waitForTimeout(1500);
    await E(U, () => showPage('Armadietto')); await U.waitForTimeout(800);
    const avv = await testo(U, '#scorteProattivoList');
    const btn = await E(U, () => !!document.querySelector('#scorteProattivoList button[onclick="apriListaSpesa()"]'));
    await E(U, () => apriListaSpesa()); await U.waitForTimeout(400);
    const lista = await testo(U, '#listaVoci');
    await E(U, () => { document.getElementById('listaAltro').value = 'Cerotti'; aggiungiAllaLista(); }); const lista2 = await testo(U, '#listaVoci');
    await U.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await E(U, () => { navigator.share = undefined; }); await E(U, () => condividiLista()); await U.waitForTimeout(600);
    const clip = await E(U, () => navigator.clipboard.readText());
    ok('ARM-34', /Antidolorifico prova/.test(avv) && btn && /Antidolorifico prova/.test(lista) && /Cerotti/.test(lista2) && /Antidolorifico prova/.test(clip) && /Cerotti/.test(clip), `avvisi: "${avv.replace(/\n/g, ' / ').slice(0, 140)}"; pulsante "Lista per la farmacia" ${btn}; lista: "${lista2.replace(/\n/g, ' / ')}"; testo copiato: "${clip.replace(/\n/g, ' / ').slice(0, 200)}"`);
  });
  await T('LST-01', async () => {
    // Lista divisa: prima quelli con la ricetta (con il tasto per chiederla al medico), poi il resto. Niente interruttori.
    await E(U, () => { apriListaSpesa(); aggiungiAllaLista('Antibiotico prova', true); }); await U.waitForTimeout(300);
    const t = await testo(U, '#listaVoci');
    const sw = await E(U, () => document.querySelectorAll('#listaVoci input[type=checkbox]').length);
    const chiedi = await E(U, () => !!document.querySelector('#listaVoci button[onclick="chiediRicetteLista()"]'));
    const ordine = t.search(/Antibiotico prova/) < t.search(/Senza ricetta/i) && t.search(/Senza ricetta/i) < t.search(/Cerotti/);
    await E(U, () => chiediRicetteLista()); await U.waitForTimeout(500);
    const msg = await E(U, () => document.getElementById('modalMessaggio').style.display !== 'none' ? (document.querySelector('#msgA button.on')?.textContent || '') + ' / ' + (document.querySelector('#msgScopi .chip.active')?.textContent || '') : '');
    await E(U, () => closeModal('modalMessaggio')).catch(() => {});
    ok('LST-01', /Serve la ricetta/i.test(t) && sw === 0 && chiedi && ordine && /Medico \/ Chiedi la ricetta/.test(msg), `lista: "${t.replace(/\n/g, ' / ').slice(0, 200)}"; interruttori ${sw}; tasto medico ${chiedi}; messaggio: "${msg.slice(0, 120)}"`);
  });
  await T('CNT-19', async () => {
    await E(U, () => { showPage('Contatti'); apriTurni(); }); await U.waitForTimeout(800);
    const t0 = await testo(U, '#modalTurni');
    await U.fill('#turniComune', 'Milano'); await E(U, () => cercaComuneTurni()); await U.waitForTimeout(1500);
    const sugg = await testo(U, '#turniComuni');
    await E(U, () => document.querySelector('#turniComuni button').click()); await U.waitForTimeout(800);
    const links = await E(U, () => [...document.querySelectorAll('#turniZona a')].map(a => a.textContent.trim() + ' → ' + a.href));
    await U.fill('#turniComune', 'Genova'); await E(U, () => cercaComuneTurni()); await U.waitForTimeout(1500);
    await E(U, () => document.querySelector('#turniComuni button').click()); await U.waitForTimeout(800);
    const links2 = await E(U, () => [...document.querySelectorAll('#turniZona a')].map(a => a.textContent.trim() + ' → ' + a.href));
    ok('CNT-19', /telefon/i.test(t0) && links.length === 3 && /google\.com\/maps\/search\/\?api=1&query=farmacie%20aperte%20ora%20Milano/i.test(links[0]) && /farmacia-aperta\.eu/i.test(links[1]) && /google\.com\/search\?q=farmacie%20di%20turno%20Milano/i.test(links[2]) && links2.length === 2 && /google\.com\/maps\/search\/\?api=1&query=farmacie%20aperte%20ora%20Genova/i.test(links2[0]) && /google\.com\/search\?q=farmacie%20di%20turno%20Genova/i.test(links2[1]),
      `consiglio di telefonare ${/telefon/i.test(t0)}; suggerimenti "${sugg.replace(/\n/g, ' / ').slice(0, 80)}"; Milano: ${links.join(' | ')}; Genova: ${links2.join(' | ')}`);
    // In fondo, il passaggio a Farmacie vicine (l'elenco con le distanze).
    await E(U, () => document.getElementById('turniVicine').click()); await U.waitForTimeout(600);
    const vic = await E(U, () => ({ turni: getComputedStyle(document.getElementById('modalTurni')).display, vicine: getComputedStyle(document.getElementById('modalFarmacie')).display !== 'none' }));
    ok('CNT-19', vic.turni === 'none' && vic.vicine, `link Farmacie vicine: turni ${vic.turni}, vicine aperte ${vic.vicine}`);
  });
  await T('CNT-20', async () => {
    // Farmacie partner (F-25): riquadro sopra l'elenco, con etichetta e spiegazione; l'elenco resta completo.
    await E(U, () => { closeModal('modalFarmacie'); apriFarmacie(); }); await U.waitForTimeout(800);
    await U.fill('#frCerca', '20081'); await E(U, () => cercaFarmacie()); await U.waitForTimeout(2500);
    const r = await E(U, () => {
      const b = document.getElementById('frBody');
      const box = b.firstElementChild;
      return { titolo: box?.querySelector('.day-label')?.textContent || '', inBox: [...(box?.querySelectorAll('.fr-item') || [])].map(x => x.textContent.replace(/\s+/g, ' ').trim()),
        perche: box?.querySelector('details')?.textContent || '', pill: b.querySelectorAll('.pill-partner').length, voci: b.querySelectorAll('.fr-item').length };
    });
    // La ricerca ordinaria non crea contatti per profilo; un contatto preesistente può essere aggiornato esplicitamente.
    await E(U, () => { document.querySelector('#frBody .fr-item .row').click(); }); await U.waitForTimeout(300);
    const senzaSalva = await E(U, () => !document.querySelector('#frBody .fr-azioni button[onclick^="salvaComeMiaFarmacia"]'));
    await E(U, () => { closeModal('modalFarmacie'); apriContatto('farmacia'); document.getElementById('ctNome').value = 'Farmacia preesistente'; salvaContatto(); }); await U.waitForTimeout(2500);
    await E(U, () => { apriFarmacie('farmacia'); }); await U.waitForTimeout(600);
    await E(U, () => { if (!document.querySelector('#frBody .fr-azioni button[onclick^="salvaComeMiaFarmacia"]')) document.querySelector('#frBody .fr-item .row').click(); }); await U.waitForTimeout(300);
    await E(U, () => { document.querySelector('#frBody .fr-azioni button[onclick^="salvaComeMiaFarmacia"]').click(); }); await U.waitForTimeout(600);
    await E(U, () => salvaContatto()); await U.waitForTimeout(2500);
    await E(U, () => { closeModal('modalFarmacie'); showPage('Contatti'); }); await U.waitForTimeout(800);
    const card = await E(U, () => [...document.querySelectorAll('.ct-card')].map(c => c.textContent.replace(/\s+/g, ' ')).find(t => /CASTOLDI/i.test(t)) || '');
    await E(U, () => apriListaSpesa('farmacia')); await U.waitForTimeout(600);
    const listaP = await testo(U, '#listaPartner');
    await E(U, () => closeModal('modalLista'));
    await E(U, () => apriFarmacie()); await U.waitForTimeout(500);
    // Ricerca per nome: niente riquadro.
    await U.fill('#frCerca', 'castoldi'); await E(U, () => cercaFarmacie()); await U.waitForTimeout(3000);
    const nome = await E(U, () => ({ box: /Farmacie partner/.test(document.getElementById('frBody').textContent), pill: document.querySelectorAll('#frBody .pill-partner').length }));
    // Farmacie di turno: nessuna partner.
    await E(U, () => { closeModal('modalFarmacie'); apriTurni(); }); await U.waitForTimeout(600);
    const turni = await testo(U, '#modalTurni');
    await E(U, () => closeModal('modalTurni'));
    ok('CNT-20', senzaSalva && r.titolo === 'Farmacie partner' && r.inBox.length === 1 && /CASTOLDI/i.test(r.inBox[0]) && /volantini/.test(r.perche) && r.pill === 2 && r.voci > 2 &&
      !nome.box && nome.pill === 1 && !/partner/i.test(turni) && /Partner di Cerottino/.test(card) && /Partner di Cerottino/.test(listaP) && /Castoldi/i.test(listaP),
      `CAP 20081: riquadro "${r.titolo}" con ${r.inBox.join(' | ').slice(0, 90)}; spiegazione ${/volantini/.test(r.perche)}; etichette ${r.pill} (riquadro + elenco), voci ${r.voci}; per nome: riquadro ${nome.box}, etichette ${nome.pill}; turni senza partner ${!/partner/i.test(turni)}; Contatti: "${card.slice(0, 80)}"; lista: "${listaP}"`);
  });
  await T('PRO-08', async () => {
    // Foto del profilo (F-06): si sceglie, compare nell'intestazione, si salva nel profilo e si toglie.
    const nomeAttivo = await E(U, () => document.getElementById('headerProfileName').textContent.trim());
    const pid = ((await leggi(`users/${U.uid}/profili`)).documents || []).find(d => d.fields?.nome?.stringValue === nomeAttivo)?.name.split('/').pop();
    await E(U, id => apriProfilo(id), pid); await U.waitForTimeout(400);
    await U.setInputFiles('#pFotoFile', FILE + '/foto.png'); await U.waitForTimeout(1200);
    const anteprima = await E(U, () => ({ img: !!document.querySelector('#pFotoAnteprima img'), btn: document.getElementById('pFotoScegli').textContent }));
    await E(U, () => salvaProfiloNuovo()); await U.waitForTimeout(2000);
    const salvata = (await leggi(`users/${U.uid}/profili/${pid}`)).fields?.foto?.stringValue || '';
    const testa = await E(U, () => document.querySelector('#headerAvatar img')?.getAttribute('src')?.slice(0, 23) || '');
    await E(U, id => apriProfilo(id), pid); await U.waitForTimeout(400);
    await E(U, () => { togliFotoProfilo(); salvaProfiloNuovo(); }); await U.waitForTimeout(2000);
    const dopo = (await leggi(`users/${U.uid}/profili/${pid}`)).fields?.foto;
    ok('PRO-08', anteprima.img && anteprima.btn === 'Cambia foto' && salvata.startsWith('data:image/jpeg;base64,') && salvata.length < 60000 && testa === 'data:image/jpeg;base64,' && !dopo,
      `anteprima ${anteprima.img} (${anteprima.btn}); salvata ${salvata.length} caratteri; intestazione "${testa}"; dopo "Togli": ${dopo ? 'ancora presente' : 'tolta'}`);
  });
  await T('PRO-07', async () => {
    for (let i = 0; i < 4; i++) await nuovoProfilo(U, 'P' + i);
    const n = (await ids(`users/${U.uid}/profili`)).length;
    await E(U, () => { apriProfilo(); document.getElementById('pNome').value = 'Settimo'; salvaProfiloNuovo(); }); await U.waitForTimeout(2500);
    const msg = await E(U, () => document.getElementById('syncToast').textContent + ' | ' + (document.querySelector('#modalNuovoProfilo .err, #pErr')?.textContent || '') + ' | ' + (getComputedStyle(document.getElementById('modalPlus') || document.body).display));
    const n2 = (await ids(`users/${U.uid}/profili`)).length;
    ok('PRO-07', n === 6 && n2 === 6, `profili creati: ${n} (Io, Fido + 4); il 7°: ${n2 === 6 ? 'bloccato' : 'CREATO'}; messaggio: "${msg.slice(0, 200)}"`);
  });
  console.log('ERRORI PAGINA:', (U.log || []).slice(0, 6).join(' | ').slice(0, 600));
});
