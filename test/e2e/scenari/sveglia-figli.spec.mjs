// Sveglia con più figli (iPhone, F-13): dopo "Spegni" l'app dice a chi tocca la dose e, se alla stessa ora
// ci sono più persone, chiede una risposta per ciascuna. Qui si prova la domanda (la coda della sveglia è nativa).
import { scenario, T, ok, utente, E, testo, nuovoProfilo, leggi } from './compat.mjs';

const fsx = 'http://127.0.0.1:8080/v1/projects/demo-cerottino/databases/(default)/documents';
const crea = (path, fields) => fetch(`${fsx}/${path}`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields }) }).then(r => r.json());
const nomeDi = d => d.fields?.nome?.stringValue;
const terapia = (nome, med) => ({ nome: { stringValue: nome }, attiva: { booleanValue: true }, inizio: { stringValue: new Date().toISOString().slice(0, 10) }, createdAt: { integerValue: String(Date.now()) },
  medicinali: { arrayValue: { values: [{ mapValue: { fields: { medId: { stringValue: 'tachi' }, nome: { stringValue: med }, quantita: { integerValue: '1' }, orari: { arrayValue: { values: [{ stringValue: '08:00' }] } } } } }] } } });

scenario('sveglia-figli [SVE-19] [SVE-20]', async () => {
  const SUF = Date.now().toString(36).slice(-5);
  const A = await utente(`mamma.${SUF}@example.test`, { nome: 'Mamma' });
  await A.waitForTimeout(1500);
  await nuovoProfilo(A, 'Luca'); await nuovoProfilo(A, 'Sara');
  const pr = (await leggi(`users/${A.uid}/profili`)).documents;
  const id = n => pr.find(d => nomeDi(d) === n).name.split('/').pop();
  const [pL, pS] = [id('Luca'), id('Sara')];
  await crea(`users/${A.uid}/profili/${pL}/terapie/tL`, terapia('Febbre Luca', 'Tachipirina 250 mg'));
  await crea(`users/${A.uid}/profili/${pS}/terapie/tS`, terapia('Febbre Sara', 'Tachipirina sciroppo'));
  const voce = (p, t) => ({ o: A.uid, p, t, g: new Date().toISOString().slice(0, 10), c: 'tachi@08:00' });
  const chiedi = voci => E(A, v => { window.__ris = undefined; window.__s().chiediDosePresa({ voci: v }).then(r => { window.__ris = r; }); }, voci);
  const risultato = () => E(A, () => window.__ris && window.__ris.map(r => ({ p: r.voci[0].p, presa: r.presa })));

  await T('SVE-19', async () => {
    await chiedi([voce(pL, 'tL')]); await A.waitForTimeout(1500);
    const t = await testo(A, '#dpTesto');
    await E(A, () => rispostaDosePresa(true)); await A.waitForTimeout(200);
    const r = await risultato();
    ok('SVE-19', /Luca/.test(t) && /Tachipirina 250 mg/.test(t) && /08:00/.test(t) && r?.length === 1 && r[0].presa,
      `domanda "${t}"; risposta ${JSON.stringify(r)}`);
  });

  await T('SVE-20', async () => {
    await chiedi([voce(pL, 'tL'), voce(pS, 'tS')]); await A.waitForTimeout(1500);
    const t = await testo(A, '#modalDosePresa');
    await E(A, () => rispostaDosePresa(true, 0)); await A.waitForTimeout(200);
    const aperta = await E(A, () => document.getElementById('modalDosePresa').style.display);
    await E(A, () => rispostaDosePresa(false, 1)); await A.waitForTimeout(200);
    const r = await risultato();
    ok('SVE-20', /2 persone/.test(t) && /Luca/.test(t) && /Sara/.test(t) && /Tachipirina sciroppo/.test(t) && aperta === 'flex'
      && JSON.stringify(r) === JSON.stringify([{ p: pL, presa: true }, { p: pS, presa: false }]),
      `domanda "${t.replace(/\s+/g, ' ').slice(0, 220)}"; aperta dopo la prima risposta: ${aperta}; risposte ${JSON.stringify(r)}`);
  });
});
