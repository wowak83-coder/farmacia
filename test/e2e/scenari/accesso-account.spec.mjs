// Scenario portato dal banco di prova usato per il test plan: Flussi di accesso e account sugli emulatori (account di prova @example.test).
import { pdfProva, esportaZip, FILE, scenario, T, ok, RIS, browser, utente, E, toast, testo, aggiungiFarmaco, nuovoProfilo, vaiProfilo, nuovaPagina, leggi, ids, BASE, PW, oob, link, reset, fsx, fs, execSync, TMP, ROOT, expect } from './compat.mjs';

scenario('accesso-account [ACC-03] [ACC-04] [ACC-06] [ACC-07] [ACC-08] [ACC-11] [ACC-12] [ACC-13] [ACC-14] [ACC-17] [ACT-02] [ACT-03] [ACT-08] [ACT-13] [CON-01] [CON-02] [CON-03] [CON-04] [SIC-06]', async () => {
  await reset();
  const email = 'nuovo.utente@example.test';
  const vis = (p, sel) => E(p, s => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none' && e.offsetParent !== null; }, sel);
  const P = await nuovaPagina();
  await P.goto(BASE + '/login.html'); await P.waitForTimeout(1500);
  await T('ACC-04', async () => {
    await E(P, () => { mostraEmail(); modalita('crea'); });
    // Il riquadro email compare con un'animazione: si scrive solo quando i campi sono pronti, e si controlla cosa c'è dentro.
    await P.locator('#password').waitFor({ state: 'visible' }); await P.waitForTimeout(500);
    for (let i = 0; i < 3; i++) {
      await P.fill('#email', email); await P.fill('#password', 'corta');
      if (await P.inputValue('#email') === email && await P.inputValue('#password') === 'corta') break;
      await P.waitForTimeout(500);
    }
    await E(P, () => inviaEmail()); await P.waitForTimeout(500);
    const e1 = await testo(P, '#err');
    await P.fill('#password', PW); await E(P, () => inviaEmail()); await P.waitForTimeout(2500);
    const v = await testo(P, '#verifica');
    const codes = (await oob()).filter(c => c.email === email && c.requestType === 'VERIFY_EMAIL');
    ok('ACC-04', /Ho confermato, continua/.test(v) && /Invia di nuovo/.test(v) && /Usa un'altra email/.test(v) && codes.length >= 1 && /password non va bene/i.test(e1),
      `password debole: "${e1}"; poi schermata di conferma: "${v.replace(/\s+/g, ' ').slice(0, 160)}"; email di verifica generata: ${codes.length}`);
  });
  await T('ACC-12', async () => {
    await E(P, () => reinviaVerifica()); await P.waitForTimeout(1200); const r1 = await testo(P, '#verificaErr');
    await E(P, () => reinviaVerifica()); await P.waitForTimeout(500); const r2 = await testo(P, '#verificaErr');
    ok('ACC-12', /inviata di nuovo/.test(r1) && /Aspetta un minuto/.test(r2), `primo "${r1}", subito dopo "${r2}"`);
  });
  await T('ACC-06', async () => {
    await E(P, () => hoConfermato()); await P.waitForTimeout(1200); const r = await testo(P, '#verificaErr');
    const P2 = await nuovaPagina(); // stessa sessione? no: nuova finestra non loggata → controlliamo il redirect dalla stessa pagina
    await P2.context().close();
    await P.goto(BASE + '/index.html'); await P.waitForTimeout(3500);
    ok('ACC-06', /Non risulta ancora confermata/.test(r) && /login\.html/.test(P.url()), `"${r}"; aprendo index.html si torna a ${P.url().replace(BASE, '')}`);
  });
  let codVer;
  await T('ACC-07', async () => {
    codVer = (await oob()).filter(c => c.email === email && c.requestType === 'VERIFY_EMAIL').at(-1);
    const A = await nuovaPagina(); await A.goto(link(codVer)); await A.waitForTimeout(2500);
    const t = await testo(A, 'body'); await A.context().close();
    await P.waitForTimeout(500);
    if (!(await vis(P, '#verifica'))) { await E(P, () => { mostraEmail(); modalita('accedi'); }); await P.fill('#email', email); await P.fill('#password', PW); await E(P, () => inviaEmail()); await P.waitForTimeout(2000); }
    await E(P, () => hoConfermato()); await P.waitForURL(/index\.html/, { timeout: 15000 }).catch(() => {}); await P.waitForTimeout(3000);
    const cons = await vis(P, '#chkConsenso');
    ok('ACC-07', /Email confermata/.test(t) && /index\.html/.test(P.url()) && cons, `pagina azione: "${t.replace(/\s+/g, ' ').slice(0, 110)}"; poi l'app entra e chiede il consenso: ${cons}`);
  });
  await T('CON-01', async () => {
    const d0 = await E(P, () => document.getElementById('btnConsenso').disabled);
    await P.check('#chkConsenso'); const d1 = await E(P, () => document.getElementById('btnConsenso').disabled);
    await P.check('#chkTermini'); const d2 = await E(P, () => document.getElementById('btnConsenso').disabled);
    await P.uncheck('#chkConsenso'); await P.uncheck('#chkTermini');
    ok('CON-01', d0 && d1 && !d2, `Continua disattivo senza spunte: ${d0}; con una sola: ${d1}; con tutte e due attivo: ${!d2}`);
  });
  const uidN = (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW, returnSecureToken: true }) }).then(r => r.json())).localId;
  await T('CON-02', async () => {
    await P.click('button:has-text("Non accetto, esci")'); await P.waitForURL(/login\.html/, { timeout: 15000 }).catch(() => {}); await P.waitForTimeout(1500);
    const u = await leggi(`users/${uidN}`); const pr = await ids(`users/${uidN}/profili`);
    ok('CON-02', /login\.html/.test(P.url()) && !u.fields?.consenso && pr.length === 0, `dopo "Non accetto, esci": ${P.url().replace(BASE, '')}; consenso salvato: ${!!u.fields?.consenso}; profili creati: ${pr.length}`);
  });
  async function entra(p, em, pw = PW) {
    await p.goto(BASE + '/login.html'); await p.waitForTimeout(1200);
    await E(p, () => { mostraEmail(); modalita('accedi'); });
    // Su un browser nuovo la pagina può ridisegnare il modulo e svuotare i campi (visto sul Mac): si riempiono finché restano pieni.
    await p.waitForSelector('#password', { state: 'visible', timeout: 10000 });
    for (let i = 0; i < 5; i++) {
      await p.fill('#email', em); await p.fill('#password', pw); await p.waitForTimeout(400);
      if (await p.inputValue('#email') === em && await p.inputValue('#password') === pw) break;
    }
    await E(p, () => inviaEmail()); await p.waitForURL(/index\.html/, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(3000);
  }
  await T('ACC-08', async () => {
    await entra(P, email);
    const cons = await vis(P, '#chkConsenso');
    if (cons) { await P.check('#chkConsenso'); await P.check('#chkTermini'); await P.click('#btnConsenso'); await P.waitForTimeout(2500); }
    await E(P, () => window.chiudiGuida?.());
    ok('ACC-08', /index\.html/.test(P.url()), `accesso con email e password: ${P.url().replace(BASE, '')} (consenso richiesto di nuovo dopo il rifiuto: ${cons})`);
  });
  await T('ACT-13', async () => {
    await E(P, () => chiediEsci()); await P.waitForTimeout(400);
    const t = await testo(P, '#modalEsci');
    await P.click('#modalEsci button:has-text("Resta")'); await P.waitForTimeout(400);
    const chiusa = await E(P, () => document.getElementById('modalEsci').style.display);
    ok('ACT-13', /Vuoi uscire/.test(t) && /email e la password/.test(t) && chiusa === 'none' && /index/.test(P.url()), `finestra: "${t.replace(/\s+/g, ' ').slice(0, 170)}"; "Resta" chiude e si resta dentro: ${chiusa === 'none'}`);
  });
  await T('ACC-14', async () => {
    // confermaEsci cambia pagina mentre la chiamata è ancora aperta: l'errore "contesto distrutto" è atteso.
    await E(P, () => chiediEsci()); await P.waitForTimeout(300); await E(P, () => confermaEsci()).catch(() => {});
    await P.waitForURL(/login\.html/, { timeout: 15000 }).catch(() => {}); await P.waitForLoadState('load'); await P.waitForTimeout(1000);
    const u1 = P.url(); await P.goto(BASE + '/index.html');
    // index.html senza utente rimanda a login.html: si aspetta che il rimando finisca prima di andare avanti.
    await P.waitForURL(/login\.html/, { timeout: 15000 }).catch(() => {}); await P.waitForLoadState('load'); await P.waitForTimeout(1000);
    ok('ACC-14', /login\.html/.test(u1) && /login\.html/.test(P.url()), `dopo Esci: ${u1.replace(BASE, '')}; riaprendo index.html: ${P.url().replace(BASE, '')}`);
  });
  await T('CON-03', async () => {
    await entra(P, email); const cons = await vis(P, '#chkConsenso');
    ok('CON-03', !cons && /index/.test(P.url()), `rientrando il consenso ${cons ? 'ricompare' : 'non ricompare'}`);
  });
  await T('CON-04', async () => {
    const u = await leggi(`users/${uidN}`);
    const vecchio = JSON.parse(JSON.stringify(u.fields.consenso)); vecchio.mapValue.fields.versione = { stringValue: '2020-01-01' };
    await fetch(`http://127.0.0.1:8080/v1/${u.name}?updateMask.fieldPaths=consenso`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields: { consenso: vecchio } }) });
    const P3 = await nuovaPagina(); await entra(P3, email); const cons = await vis(P3, '#chkConsenso');
    await P3.context().close();
    ok('CON-04', cons, `con una versione vecchia salvata sul server, su un browser nuovo il consenso viene richiesto: ${cons}`);
  });
  await T('ACC-13', async () => {
    const Q = await nuovaPagina(); await entra(Q, email);
    if (await vis(Q, '#chkConsenso')) { await Q.check('#chkConsenso'); await Q.check('#chkTermini'); await Q.click('#btnConsenso'); await Q.waitForTimeout(2500); }
    await E(Q, () => window.chiudiGuida?.());
    await E(P, () => window.chiudiGuida?.());
    await aggiungiFarmaco(Q, 'Sincronia prova', 5); await P.waitForTimeout(2500);
    const v = await E(P, () => document.getElementById('pageArmadietto').textContent.includes('Sincronia prova'));
    await Q.context().close();
    ok('ACC-13', v, `farmaco aggiunto da un secondo browser compare nel primo senza ricaricare: ${v}`);
  });
  await T('ACT-02', async () => {
    await E(P, () => apriCambiaPassword()); await P.fill('#cpAttuale', 'Sbagliata#123'); await P.fill('#cpNuova', 'Nuovissima#2027');
    await E(P, () => salvaPassword()); await P.waitForTimeout(1500); const e1 = await testo(P, '#cpErr');
    await P.fill('#cpAttuale', PW); await P.fill('#cpNuova', 'debole'); await E(P, () => salvaPassword()); await P.waitForTimeout(500); const e2 = await testo(P, '#cpErr');
    await P.fill('#cpNuova', 'Nuovissima#2027'); await E(P, () => salvaPassword()); await P.waitForTimeout(2000); const t = await toast(P);
    const r = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'Nuovissima#2027', returnSecureToken: true }) }).then(r => r.json());
    ok('ACT-02', /non è corretta/.test(e1) && /non va bene/.test(e2) && /Password cambiata/.test(t) && !!r.idToken, `attuale sbagliata: "${e1}"; nuova debole: "${e2}"; poi "${t}"; accesso con la nuova: ${!!r.idToken}`);
  });
  const PW2 = 'Nuovissima#2027';
  await T('ACC-11', async () => {
    const R = await nuovaPagina(); await R.goto(BASE + '/login.html'); await R.waitForTimeout(1200);
    await E(R, () => { mostraEmail(); modalita('reset'); }); await R.fill('#email', email); await E(R, () => inviaEmail()); await R.waitForTimeout(1500);
    const m = await testo(R, '#msg');
    const c = (await oob()).filter(x => x.email === email && x.requestType === 'PASSWORD_RESET').at(-1);
    await R.goto(link(c)); await R.waitForTimeout(2500); const t1 = await testo(R, 'body');
    await R.fill('#pw', 'abc'); await E(R, () => salva()); await R.waitForTimeout(400); const e1 = await testo(R, '#err');
    await R.fill('#pw', 'Ripristino#2028'); await E(R, () => salva()); await R.waitForTimeout(2000); const t2 = await testo(R, 'body');
    await R.context().close();
    const r = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'Ripristino#2028', returnSecureToken: true }) }).then(r => r.json());
    ok('ACC-11', /ti abbiamo mandato un link/.test(m) && /Nuova password/.test(t1) && /non va bene/.test(e1) && /Password cambiata/.test(t2) && !!r.idToken,
      `messaggio "${m.slice(0, 90)}"; pagina azione "Nuova password"; password debole rifiutata ("${e1}"); poi "Password cambiata"; accesso con la nuova: ${!!r.idToken}`);
  });
  const PW3 = 'Ripristino#2028';
  await T('ACC-17', async () => {
    const R = await nuovaPagina();
    await R.goto(link(codVer)); await R.waitForTimeout(2500); const t1 = (await testo(R, 'body')).replace(/\s+/g, ' ');
    await R.goto(BASE + '/azione.html'); await R.waitForTimeout(1500); const t2 = (await testo(R, 'body')).replace(/\s+/g, ' ');
    const h2 = await E(R, () => document.getElementById('btnTorna').getAttribute('href'));
    const c = (await oob()).at(-1);
    await R.goto(BASE + '/azione.html?mode=verifyEmail&oobCode=XYZ&continueUrl=' + encodeURIComponent('https://sito-esterno.example/x')); await R.waitForTimeout(2000);
    const h3 = await E(R, () => document.getElementById('btnTorna').href);
    await R.context().close();
    ok('ACC-17', /Link non valido/.test(t1) && /Link non valido/.test(t2) && !/sito-esterno/.test(h3),
      `link già usato: "${t1.slice(0, 140)}"; senza parametri: "${t2.slice(0, 100)}" (Vai all'accesso → ${h2}); continueUrl esterno: il pulsante porta a ${h3}`);
  });
  await T('ACT-03', async () => {
    page_reload: await P.reload(); await P.waitForTimeout(5000); if (/login/.test(P.url())) await entra(P, email, PW3); /* il ripristino della password (ACC-11) chiude le sessioni aperte */ await P.waitForFunction(() => typeof window.apriCambiaEmail === 'function', null, { timeout: 20000 }); await P.waitForTimeout(1500);
    await E(P, () => apriCambiaEmail()); await P.fill('#ceNuova', 'nuovo.indirizzo@example.test'); await P.fill('#cePassword', PW3);
    P.dialogs.length = 0; await E(P, () => salvaEmail()); await P.waitForTimeout(2500);
    const al = P.dialogs.at(-1) || await testo(P, '#ceErr');
    const c = (await oob()).filter(x => x.requestType === 'VERIFY_AND_CHANGE_EMAIL').at(-1);
    const R = await nuovaPagina(); await R.goto(link(c)); await R.waitForTimeout(2500); const t = (await testo(R, 'body')).replace(/\s+/g, ' '); await R.context().close();
    const r = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'nuovo.indirizzo@example.test', password: PW3, returnSecureToken: true }) }).then(r => r.json());
    ok('ACT-03', /Ti abbiamo mandato un link/.test(al) && /Email cambiata/.test(t) && !!r.idToken, `avviso "${al.slice(0, 110)}"; pagina azione "${t.slice(0, 90)}"; accesso con la nuova email: ${!!r.idToken}`);
  });
  if (0) await T('ACC-18', async () => {
    const c = (await oob()).filter(x => x.requestType === 'RECOVER_EMAIL').at(-1);
    if (!c) { ok('ACC-18', false, 'NONESEGUIBILE: l\'emulatore non genera il link "recoverEmail"'); return; }
    const R = await nuovaPagina(); await R.goto(link(c)); await R.waitForTimeout(2500); const t = (await testo(R, 'body')).replace(/\s+/g, ' '); await R.context().close();
    ok('ACC-18', /Email ripristinata/.test(t) && /Password dimenticata/.test(t), t.slice(0, 220));
  });
  await T('ACT-08', async () => {
    const em = (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'nuovo.indirizzo@example.test', password: PW3, returnSecureToken: true }) }).then(r => r.json())).idToken ? 'nuovo.indirizzo@example.test' : email;
    const D = await nuovaPagina(); await entra(D, em, PW3); await E(D, () => window.chiudiGuida?.());
    await aggiungiFarmaco(D, 'Da cancellare', 3);
    const uid = (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: em, password: PW3, returnSecureToken: true }) }).then(r => r.json())).localId;
    const go = E(D, () => eliminaAccount()); await D.waitForTimeout(1200);
    await D.fill('#cpwValore', 'Sbagliata#999'); await E(D, () => rispostaPassword(document.getElementById('cpwValore').value)); await D.waitForTimeout(2500);
    const s1 = await testo(D, '#eliminaStato');
    const go2 = E(D, () => eliminaAccount()).catch(() => {}); await D.waitForTimeout(1200);
    await D.fill('#cpwValore', PW3); await E(D, () => rispostaPassword(document.getElementById('cpwValore').value)).catch(() => {});
    await D.waitForTimeout(8000);
    const r = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: em, password: PW3, returnSecureToken: true }) }).then(r => r.json());
    await new Promise(r => setTimeout(r, 15000)); // un'altra finestra aperta sullo stesso account si accorge dell'eliminazione entro ~10 s (PR 96)
    const pr = await ids(`users/${uid}/profili`);
    ok('ACT-08', /non riuscita|non è corretta|password/i.test(s1) && !r.idToken && pr.length === 0, `password sbagliata: "${s1}"; con quella giusta l'account non esiste più: ${!r.idToken} (${r.error?.message}); profili rimasti: ${pr.length}; avvisi: ${JSON.stringify(D.dialogs)}`);
    await D.context().close();
  });
  await T('SIC-06', async () => {
    const X = await utente('xavier.prova@example.test', { nome: 'Xavier' });
    const Y = await utente('ylenia2.prova@example.test', { nome: 'Ylenia' });
    await aggiungiFarmaco(Y, 'Segreto prova', 1);
    const res = await E(X, async uidY => {
      const { db } = await import('./firebase-init.js');
      const fs = await import('/lib/firebase/firebase-firestore.js');
      const out = {};
      try { const s = await fs.getDocs(fs.collection(db, 'users', uidY, 'profili')); out.leggi = 'LETTI ' + s.size; } catch (e) { out.leggi = e.code; }
      try { await fs.setDoc(fs.doc(db, 'users', uidY, 'profili', 'intruso'), { nome: 'x' }); out.scrivi = 'SCRITTO'; } catch (e) { out.scrivi = e.code; }
      return out;
    }, Y.uid);
    ok('SIC-06', res.leggi === 'permission-denied' && res.scrivi === 'permission-denied', `account X verso i dati di Y: lettura ${res.leggi}, scrittura ${res.scrivi}`);
    await X.context().close(); await Y.context().close();
  });
  await T('ACC-03', async () => {
    const G = await nuovaPagina(); await G.goto(BASE + '/login.html'); await G.waitForTimeout(1500);
    const apple = await vis(G, '#btnApple');
    const [pop] = await Promise.all([G.waitForEvent('popup', { timeout: 8000 }).catch(() => null), G.click('#btnLogin')]);
    if (pop) { await pop.waitForTimeout(1500); await pop.close(); }
    // Firebase si accorge della finestra chiusa solo dopo qualche secondo (controlla ogni 2 s, poi aspetta fino a 8 s).
    await G.waitForFunction(() => !document.getElementById('btnLogin').disabled, null, { timeout: 15000 }).catch(() => {});
    const m = (await testo(G, '#msg')) + ' ' + (await testo(G, '#err'));
    const dis = await E(G, () => document.getElementById('btnLogin')?.disabled ?? 'manca il pulsante');
    ok('ACC-03', !!pop && dis === false, `finestra Google ${pop ? 'aperta e chiusa' : 'non aperta'}; messaggio "${m.trim()}"; pulsante di nuovo usabile: ${dis === false ? true : dis}; pagina ${G.url()}`);
    ok('ACC-19', apple, `sul web c'è il pulsante "Accedi con Apple": ${apple} (l'accesso Apple vero non si prova sugli emulatori; confermato da Fabrizio il 17/12)`);
    await G.context().close();
  });
  console.log('ERRORI CONSOLE P', JSON.stringify(P.log.slice(0, 8)));
}, { serviceWorker: true });
