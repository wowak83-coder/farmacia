// Scenario portato dal banco di prova usato per il test plan: PR 81 (main 8398940): funzioni accese per tutti, REV, libretto, antiparassitario, guida, privacy.
import { pdfProva, esportaZip, FILE, scenario, T, ok, RIS, browser, utente, E, toast, testo, aggiungiFarmaco, nuovoProfilo, vaiProfilo, nuovaPagina, leggi, ids, BASE, PW, oob, link, reset, fsx, fs, execSync, TMP, ROOT, expect } from './compat.mjs';

scenario('libretto-rev [ACT-25] [AGE-01] [AGE-17] [CNT-15] [CNT-16] [CNT-17] [CNT-18] [DOC-17] [GUI-04] [VET-01]', async () => {
  const vis = (P, id) => E(P, id => { const e = document.getElementById(id); return !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; }, id);
  const SUF = Date.now().toString(36).slice(-5);
  const U = await utente(`ugo.${SUF}@example.test`, { nome: 'Ugo' });
  const P0 = (await ids(`users/${U.uid}/profili`))[0];
  // F-33: elenco finto di veterinari partner, da caricare prima che si apra un profilo animale.
  await U.route('**/partner-veterinari.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ partner: [
    { id: 'vicino', nome: 'Ambulatorio Vicino', comune: 'Milano', lat: 45.4645, lon: 9.1905, telefono: '02 7654321' },
    { id: 'lontano', nome: 'Clinica Lontana', comune: 'Pavia', lat: 45.185, lon: 9.155, telefono: '0382 123456' }] }) }));
  await U.context().grantPermissions(['geolocation']); await U.context().setGeolocation({ latitude: 45.4642, longitude: 9.19 });
  if(!process.env.SOLO18) await T('AGE-01', async () => {
    const nav = await E(U, () => getComputedStyle(document.getElementById('navAgenda')).display !== 'none');
    await E(U, () => { showPage('Armadietto'); apriAggiungi(); }); await U.waitForTimeout(300);
    const int = await vis(U, 'btnAggIntegratore'); await E(U, () => closeModal('modalAggiungi')).catch(() => {});
    await E(U, () => { showPage('Agenda'); apriNuovoAppuntamento(); }); await U.waitForTimeout(300);
    const sms = await vis(U, 'appLeggiBtn'); const tipi = await E(U, () => [...document.getElementById('appTipo').options].map(o => o.textContent).join(', ')); await E(U, () => closeModal('modalApp'));
    await E(U, () => { showPage('Documenti'); apriNuovoDocumento(); }); await U.waitForTimeout(300);
    const doc = await E(U, () => document.getElementById('docLeggiWrap').style.display !== 'none'); await E(U, () => closeModal('modalDoc'));
    ok('AGE-01', nav, `senza gesti: scheda Agenda ${nav}`);
    ok('INT-01', int, `"Aggiungi un integratore" visibile per tutti ${int}`);
    ok('AIT-01', sms && doc, `"Compila da SMS o foto" ${sms}; riga "Compila dal file" nel documento ${doc}`);
    ok('AGE-17-persona', !/Antiparassitario/i.test(tipi), `tipi nel profilo persona: ${tipi}`);
  });
  await E(U, () => { apriProfilo(); setTipoProfilo('animale'); setSpecie('Cane'); document.getElementById('pNome').value = 'Fido'; salvaProfiloNuovo(); });
  await U.waitForTimeout(4000);
  const PA = (await leggi(`users/${U.uid}/profili`)).documents.find(d => d.fields.nome?.stringValue === 'Fido').name.split('/').pop();
  await vaiProfilo(U, PA);
  await T('AGE-17', async () => {
    await E(U, () => { showPage('Agenda'); apriNuovoAppuntamento(); }); await U.waitForTimeout(300);
    const tipi = await E(U, () => [...document.getElementById('appTipo').options].map(o => o.textContent).join(', ')); await E(U, () => closeModal('modalApp'));
    const pers = RIS.find(x => x.cod === 'AGE-17-persona');
    ok('AGE-17', /Antiparassitario o sverminazione/.test(tipi) && pers?.ok, `animale: ${tipi} | ${pers?.msg}`);
  });
  await T('CNT-15', async () => {
    await E(U, () => showPage('Contatti')); await U.waitForTimeout(600);
    const c = await testo(U, '#pageContatti');
    await E(U, () => apriLibretto()); await U.waitForTimeout(300);
    await E(U, () => { document.getElementById('libMicrochip').value = '380 2600 1234 5678'; salvaMicrochip(); }); await U.waitForTimeout(1500);
    const t1 = await toast(U); const l1 = (await leggi(`users/${U.uid}/profili/${PA}`)).fields?.libretto;
    await E(U, () => { document.getElementById('libMicrochip').value = '38026A'; salvaMicrochip(); }); await U.waitForTimeout(500);
    const e = await testo(U, '#libErr');
    ok('CNT-15', /Libretto di Fido/i.test(c) && JSON.stringify(l1).includes('380260012345678') && /solo di cifre/.test(e), `Contatti: libretto ${/Libretto di Fido/i.test(c)}; "${t1}", salvato ${JSON.stringify(l1).match(/380\d+/)?.[0]}; con lettere: "${e}"`);
  });
  await T('CNT-16', async () => {
    const d0 = new Date(); const mese = new Date(d0); mese.setMonth(d0.getMonth() - 1); const iso = d => d.toISOString().slice(0, 10);
    await E(U, ([a]) => { document.getElementById('libPeso').value = '11,8'; document.getElementById('libData').value = a; aggiungiPesoLibretto(); }, [iso(mese)]); await U.waitForTimeout(1500);
    await E(U, ([a]) => { document.getElementById('libPeso').value = '12,4'; document.getElementById('libData').value = a; aggiungiPesoLibretto(); }, [iso(d0)]); await U.waitForTimeout(1500);
    const graf = await E(U, () => document.querySelectorAll('#libGrafico circle').length);
    const fut = new Date(d0); fut.setDate(d0.getDate() + 3);
    await E(U, ([a]) => { document.getElementById('libPeso').value = '12'; document.getElementById('libData').value = a; aggiungiPesoLibretto(); }, [iso(fut)]); await U.waitForTimeout(400);
    const eF = await testo(U, '#libErr');
    await E(U, () => { document.getElementById('libPeso').value = 'abc'; document.getElementById('libData').value = new Date().toISOString().slice(0, 10); aggiungiPesoLibretto(); }); await U.waitForTimeout(400);
    const eP = await testo(U, '#libErr');
    await E(U, () => closeModal('modalLibretto')); await U.waitForTimeout(500);
    const c = await testo(U, '#pageContatti');
    ok('CNT-16', graf === 2 && /12,4/.test(c) && /\+0,6/.test(c) && /fino a oggi/.test(eF) && /kg/.test(eP), `grafico con ${graf} punti; scheda: "${(c.match(/Peso[^\n]*/) || [''])[0]}"; data futura: "${eF}"; peso non valido: "${eP}"`);
  });
  await T('CNT-17', async () => {
    const c0 = await testo(U, '#pageContatti');
    await E(U, () => nuovoRichiamo('antiparassitario')); await U.waitForTimeout(400);
    const f = await E(U, () => ({ tipo: document.getElementById('appTipo').value, tit: document.getElementById('appTitolo').value, rip: document.getElementById('appRipeti').value }));
    const d = new Date(); d.setDate(d.getDate() + 20);
    await E(U, x => { document.getElementById('appData').value = x; salvaAppuntamento(); }, d.toISOString().slice(0, 10)); await U.waitForTimeout(1500);
    await E(U, () => nuovoRichiamo('vaccino')); await U.waitForTimeout(400);
    const g = await E(U, () => ({ tipo: document.getElementById('appTipo').value, tit: document.getElementById('appTitolo').value, rip: document.getElementById('appRipeti').value }));
    const d2 = new Date(); d2.setDate(d2.getDate() + 60);
    await E(U, x => { document.getElementById('appData').value = x; salvaAppuntamento(); }, d2.toISOString().slice(0, 10)); await U.waitForTimeout(1500);
    await E(U, () => showPage('Contatti')); await U.waitForTimeout(800);
    const c = await testo(U, '#pageContatti');
    ok('CNT-17', /non fissato/.test(c0) && f.tipo === 'antiparassitario' && f.rip === '1' && g.tipo === 'vaccino' && g.rip === '12' && !/non fissato/.test((c.match(/Prossimo vaccino[^\n]*/) || [''])[0] + (c.match(/Antiparassitario[^\n]*/) || [''])[0]),
      `prima: ${/non fissato/.test(c0) ? '"non fissato"' : '?'}; + Antiparassitario → ${JSON.stringify(f)}; + Vaccino → ${JSON.stringify(g)}; dopo: "${(c.match(/Prossimo vaccino[^\n]*/) || [''])[0]}" / "${(c.match(/Antiparassitario[^\n]*/) || [''])[0]}"`);
  });
  await T('DOC-17', async () => {
    await E(U, () => { showPage('Documenti'); apriNuovoDocumento(); document.getElementById('docTipo').value = 'ricetta'; document.getElementById('docTipo').dispatchEvent(new Event('change')); aggiornaCampoNre?.(); }); await U.waitForTimeout(400);
    const rev = await vis(U, 'docRevWrap'); const nre = await vis(U, 'docNre');
    await E(U, () => { document.getElementById('docTitolo').value = 'Ricetta Fido'; document.getElementById('docRevNumero').value = '12AB'; document.getElementById('docRevPin').value = ''; salvaDocumento(); }); await U.waitForTimeout(800);
    const t1 = await toast(U);
    await E(U, () => { document.getElementById('docRevNumero').value = '1234 5678 9012 3456'; document.getElementById('docRevPin').value = '4321'; salvaDocumento(); }); await U.waitForTimeout(2500);
    const d = (await leggi(`users/${U.uid}/profili/${PA}/documenti`)).documents?.[0]; const r = JSON.stringify(d?.fields?.rev || {});
    const id = d?.name.split('/').pop();
    await E(U, i => apriDocumento(i), id); await U.waitForTimeout(600);
    const det = await testo(U, '#modalDocDettaglio');
    // persona: NRE
    await vaiProfilo(U, P0);
    await E(U, () => { showPage('Documenti'); apriNuovoDocumento(); document.getElementById('docTipo').value = 'ricetta'; document.getElementById('docTipo').dispatchEvent(new Event('change')); aggiornaCampoNre?.(); }); await U.waitForTimeout(400);
    const revP = await vis(U, 'docRevWrap'), nreP = await vis(U, 'docNre'); await E(U, () => closeModal('modalDoc'));
    const msg = await E(U, async () => { const C = await import('./contatti.js'); const f = Object.values(C).find(x => typeof x === 'function' && /revTxt|destinatario/.test(String(x))); return f ? String(f({ scopo: 'ricetta', rev: { numero: '1234567890123456', pin: '4321' }, animale: true, paziente: 'Fido' })).slice(0, 220) : 'n/d'; });
    ok('DOC-17', rev && !nre && /solo cifre/.test(t1) && /1234567890123456/.test(r) && /4321/.test(r) && /Ricetta veterinaria/i.test(det) && !revP && nreP && /4321/.test(msg),
      `animale: campi REV ${rev}, NRE ${nre}; numero con lettere: "${t1}"; salvato ${r}; dettaglio: "${(det.match(/Ricetta veterinaria[^\n]*/i) || [''])[0]}"; persona: REV ${revP}, NRE ${nreP}; messaggio alla farmacia: "${msg}"`);
  });
  await T('GUI-04', async () => {
    const g = await E(U, () => { const x = document.body.innerHTML; return [/Agenda/.test(x), /Integratori/.test(x)]; });
    const s = fs.readFileSync(ROOT + '/index.html', 'utf8');
    const passi = ['Agenda', 'Integratori', 'Animali'].filter(k => new RegExp(`titolo:\\s*'[^']*${k}`, 'i').test(s));
    ok('GUI-04', passi.length === 3, `passi della guida trovati: ${passi.join(', ')}`);
  });
  await T('ACT-25', async () => {
    const P2 = await U.context().newPage(); await P2.goto('http://127.0.0.1:8765/privacy.html'); const t = await P2.evaluate(() => document.body.innerText); await P2.close();
    ok('ACT-25', /Agenda, integratori e lettura/i.test(t) && /Dati degli animali/i.test(t), `sezioni: agenda/lettura ${/Agenda, integratori e lettura/i.test(t)}, animali ${/Dati degli animali/i.test(t)}; "${(t.match(/al calendario[^.]*\./i) || [''])[0].slice(0, 160)}"`);
  });
  await T('VET-01', async () => {
    // Veterinari partner (F-33): riquadro solo nei Contatti dell'animale; posizione chiesta solo al tocco; max 2 entro 15 km.
    await vaiProfilo(U, PA);
    await E(U, () => showPage('Contatti')); await U.waitForTimeout(1500);
    const prima = await testo(U, '#pageContatti');
    await E(U, () => vetPartnerDaPosizione()); await U.waitForTimeout(1500);
    const card = await testo(U, '#vetPartnerCard');
    const perche = await E(U, () => document.querySelector('#vetPartnerCard details')?.textContent || '');
    await E(U, () => document.querySelector('#vetPartnerCard button[onclick^="salvaVetPartner"]').click()); await U.waitForTimeout(400);
    const form = await E(U, () => ({ nome: document.getElementById('ctNome').value, tel: document.getElementById('ctTelefono').value }));
    await E(U, () => salvaContatto()); await U.waitForTimeout(2500);
    const dopo = await testo(U, '#pageContatti');
    const riquadro = await E(U, () => !!document.getElementById('vetPartnerCard'));
    await vaiProfilo(U, P0); await E(U, () => showPage('Contatti')); await U.waitForTimeout(800);
    const persona = await testo(U, '#pageContatti');
    await vaiProfilo(U, PA);
    ok('VET-01', /Veterinari partner vicino a te/i.test(prima) && !/Ambulatorio Vicino/.test(prima) && /Ambulatorio Vicino/.test(card) && !/Clinica Lontana/.test(card) && /Partner di Cerottino/.test(card) && /posizione resta sul telefono/.test(perche)
      && form.nome === 'Ambulatorio Vicino' && /7654321/.test(form.tel) && /Ambulatorio Vicino[\s\S]*Partner di Cerottino/.test(dopo) && !riquadro && !/Veterinari partner/i.test(persona),
      `prima del tocco: riquadro ${/Veterinari partner vicino a te/i.test(prima)}, nomi nascosti ${!/Ambulatorio Vicino/.test(prima)}; dopo: "${card.replace(/\n/g, ' / ').slice(0, 160)}"; scheda precompilata ${form.nome} ${form.tel}; salvato con etichetta ${/Partner di Cerottino/.test(dopo)}, riquadro sparito ${!riquadro}; profilo persona senza riquadro ${!/Veterinari partner/i.test(persona)}`);
  });
  // famiglia sola lettura sul profilo animale
  await T('CNT-18', async () => {
    await vaiProfilo(U, PA);
    await E(U, i => apriProfilo(i), PA); await U.waitForTimeout(400); await E(U, () => apriInvito()); await U.waitForTimeout(300); await E(U, () => setRuoloInvito('lettura')); await E(U, () => creaInvito()); await U.waitForTimeout(2500);
    const c = (await testo(U, '#invCodice')).replace(/\s/g, ''); await E(U, () => { closeModal('modalInvito'); closeModal('modalNuovoProfilo'); });
    const V = await utente(`vera.${SUF}@example.test`, { nome: 'Vera' });
    await E(V, () => apriCodice()); await V.waitForTimeout(300); await V.fill('#codInput', c); await E(V, () => continuaCodice()); await V.waitForTimeout(2000); await E(V, () => continuaCodice()); await V.waitForTimeout(5000);
    await E(V, () => showPage('Contatti')); await V.waitForTimeout(1000);
    const ct = await E(V, () => document.getElementById('pageContatti').innerHTML);
    const txt = await testo(V, '#pageContatti');
    const cv = await ids(`users/${V.uid}/condivisi`); const att = await E(V, () => document.getElementById('profiloPill')?.innerText || ''); console.log('DBG codice', c, 'condivisi', cv, 'pill', att, 'txt', txt.slice(0,200), 'toast', await toast(V));
    ok('CNT-18', /Libretto di Fido/i.test(txt) && /12,4/.test(txt) && !/apriLibretto\(\)/.test(ct), `Vera (solo da vedere) vede il libretto ${/Libretto di Fido/i.test(txt)} con il peso ${/12,4/.test(txt)}; matita e pulsanti assenti ${!/apriLibretto\(\)/.test(ct)}. Protezione non provata qui.`);
  });
  console.log('ERRORI PAGINA:', U.log.slice(0, 6).join(' | ').slice(0, 600));
});
