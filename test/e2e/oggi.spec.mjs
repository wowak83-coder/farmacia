// Struttura "Oggi" con 4 schede (Oggi, Farmaci, Agenda, Salute): casi OGG del test plan "Oggi".
// Se la pagina non ha ancora la scheda Oggi (codice precedente) i test vengono saltati.
import { test, expect, aggiungiFarmaco, nuovaTerapia, visibile, compilaFarmaco } from './aiuti.mjs';

const attiva = page => page.evaluate(() => document.querySelector('.page.active')?.id);
const navAttiva = page => page.evaluate(() => document.querySelector('.nav-btn.active')?.id);

test.beforeEach(async ({ utente: page }) => {
  test.skip(!(await page.locator('#navOggi').count()), 'Questa versione non ha ancora la scheda Oggi');
});

test('[OGG-01] quattro schede e Oggi come pagina iniziale', async ({ utente: page }) => {
  expect(await attiva(page)).toBe('pageOggi');
  expect(await navAttiva(page)).toBe('navOggi');
  const schede = await page.locator('.bottom-nav .nav-btn:visible').allInnerTexts();
  expect(schede.map(s => s.trim())).toEqual(['Oggi', 'Farmaci', 'Agenda', 'Salute']);
  for (const vecchia of ['navTerapie', 'navDocumenti', 'navContatti']) await expect(page.locator('#' + vecchia)).toHaveCount(0);
});

test('[OGG-02] dosi di oggi e "Segna come presa"', async ({ utente: page }) => {
  const id = await aggiungiFarmaco(page, 'Pastiglia prova');
  await nuovaTerapia(page, 'Mattina e sera', id, ['08:00', '20:00']);
  await page.evaluate(() => showPage('Oggi'));
  const sub = page.locator('#oggiSub');
  await expect(sub).toContainText('0 dosi prese su 2');
  await expect(page.locator('#oggiWrap .dose, #oggiExtra .dose')).toHaveCount(2);
  await page.locator('#oggiWrap .dose-take').click();
  await expect(sub).toContainText('1 dose presa su 2');
  // Il sottotitolo comincia con il giorno della settimana, senza "Oggi,".
  const giorno = new Date().toLocaleDateString('it-IT', { weekday: 'long', timeZone: 'Europe/Rome' });
  await expect(sub).toHaveText(new RegExp('^' + giorno.charAt(0).toUpperCase() + giorno.slice(1) + ' '));
  // Dopo un ricaricamento la dose resta segnata.
  await page.reload();
  await expect(page.locator('#oggiSub')).toContainText('1 dose presa su 2', { timeout: 20_000 });
});

test('[OGG-04] nessun appuntamento: "Segna una visita o un esame"', async ({ utente: page }) => {
  const riga = page.locator('#oggiRiepilogo').getByText('Segna una visita o un esame');
  await expect(riga).toBeVisible();
  await riga.click();
  expect(await attiva(page)).toBe('pageAgenda');
  await expect(page.locator('#modalApp')).toBeVisible();
});

test('[OGG-05] "Da tenere d\'occhio" porta all\'Armadietto filtrato', async ({ utente: page }) => {
  await aggiungiFarmaco(page, 'Scaduto prova', { scadenza: '2024-01' });
  await page.evaluate(() => showPage('Oggi'));
  const riquadro = page.locator('#oggiRiepilogo');
  await expect(riquadro).toContainText("Da tenere d'occhio", { ignoreCase: true });
  await riquadro.getByText('1 farmaco scaduto').click();
  expect(await attiva(page)).toBe('pageArmadietto');
  await expect(page.locator('#armFilters .chip.active')).toHaveAttribute('data-f', 'exp');
  await expect(page.locator('#listaMedicinali')).toContainText('Scaduto prova');
});

test('[OGG-06] "Le tue terapie" apre Terapie dentro Farmaci', async ({ utente: page }) => {
  await page.locator('#oggiRiepilogo').getByText('Le tue terapie').click();
  expect(await attiva(page)).toBe('pageTerapie');
  expect(await navAttiva(page)).toBe('navArmadietto');
  await page.locator('#pageTerapie .farmaci-seg').getByRole('button',{name:'Armadietto'}).click();
  expect(await attiva(page)).toBe('pageArmadietto');
  await page.locator('#pageArmadietto .farmaci-seg').getByRole('button',{name:'Terapie'}).click();
  expect(await attiva(page)).toBe('pageTerapie');
});

test('[OGG-07] il + in Oggi chiede "Cosa vuoi aggiungere?"', async ({ utente: page }) => {
  await aggiungiFarmaco(page, 'Per la terapia'); // senza farmaci "Terapia" rimanda all'Armadietto
  const prove = [['Aggiungi un farmaco', '#modalMed', 'pageArmadietto'], ['Imposta le assunzioni', '#modalTerapia', 'pageTerapie'],
    ['Segna una visita', '#modalApp', 'pageAgenda'], ['Salva un documento', '#modalDoc', 'pageDocumenti']];
  for (const [voce, modale, pagina] of prove) {
    await page.evaluate(() => showPage('Oggi'));
    await expect(page.locator('#btnAggiungi')).toHaveAttribute('aria-label', 'Aggiungi');
    await page.click('#btnAggiungi');
    const cosa = page.locator('#modalCosa');
    await expect(cosa).toBeVisible();
    await cosa.locator('button.cosa', { hasText: voce }).click();
    await expect(cosa).toBeHidden();
    await expect(page.locator(modale)).toBeVisible();
    expect(await attiva(page)).toBe(pagina);
    await page.evaluate(m => closeModal(m.slice(1)), modale);
  }
});

test('[UX-V3-01] ricerca farmacie e Maps, indipendenti dal salvataggio di un contatto', async ({ utente: page }) => {
  await page.evaluate(() => showPage('Contatti'));
  await page.getByRole('button',{name:/Farmacie vicine/}).click();
  await expect(page.locator('#modalFarmacie')).toBeVisible();
  await expect(page.locator('#frMapsTurni')).toHaveAttribute('href',/google\.com\/maps\/search/);
  await expect(page.locator('#frCerca')).toBeVisible();
  await page.evaluate(() => closeModal('modalFarmacie'));
  await page.getByRole('button',{name:/Farmacie di turno/}).click();
  await expect(page.locator('#modalTurni')).toBeVisible();
  await expect(page.locator('#turniZona').getByRole('link',{name:/Google Maps/})).toHaveAttribute('href',/google\.com\/maps\/search/);
  await expect(page.locator('#turniFederfarma')).toBeVisible();
});

test('[OGG-08] il + apre lo stesso menu in ogni scheda', async ({ utente: page }) => {
  for (const pagina of ['Armadietto','Terapie','Documenti','Agenda','Altro','Contatti']) {
    await page.evaluate(p => showPage(p), pagina);
    await expect(page.locator('#btnAggiungi')).toHaveAttribute('aria-label','Aggiungi');
    await page.click('#btnAggiungi');
    await expect(page.locator('#modalCosa')).toBeVisible();
    await expect(page.locator('#modalCosa button.cosa')).toHaveCount(4);
    await page.evaluate(() => closeModal('modalCosa'));
  }
});

test('[OGG-09] Salute: Referti e documenti, Contatti ed emergenza, Account', async ({ utente: page }) => {
  await page.click('#navAltro');
  expect(await attiva(page)).toBe('pageAltro');
  const lista = page.locator('#pageAltro');
  for (const [voce, pagina] of [['Documenti', 'pageDocumenti'], ['Medici e contatti', 'pageContatti']]) {
    await lista.getByText(voce, { exact: true }).click();
    expect(await attiva(page)).toBe(pagina);
    expect(await navAttiva(page)).toBe('navAltro');
    await page.locator(`#${pagina} .indietro-altro`).click();
    expect(await attiva(page)).toBe('pageAltro');
  }
  await page.locator('#altroLista').getByText('Visite precedenti').click();
  await expect(page.locator('#agendaSeg button[data-v=cron]')).toHaveClass('on');
  await page.click('#navAltro');
  await page.locator('#altroAccount').getByText('Account e impostazioni').click();
  await expect(page.locator('#modalImpostazioni')).toBeVisible();
});

test('[OGG-13] giornata senza dosi', async ({ utente: page }) => {
  await expect(page.locator('#oggiWrap')).toContainText('Parti dai farmaci che hai in casa');
  const vuoto = page.locator('#oggiAzioneCura');
  // Armadietto vuoto: prima serve un farmaco, l'app lo dice e porta all'Armadietto.
  await vuoto.click();
  await expect(page.locator('#syncToast')).toContainText('Prima aggiungi un farmaco');
  expect(await attiva(page)).toBe('pageArmadietto');
  // Con un farmaco la stessa riga apre "Nuova terapia".
  await aggiungiFarmaco(page, 'Senza terapia');
  await page.evaluate(() => showPage('Oggi'));
  await vuoto.click();
  await expect(page.locator('#modalTerapia')).toBeVisible();
});


test('[UX-22] verifica disponibilità azzera il filtro e lista acquisti resta accessibile', async ({ utente: page }) => {
  await aggiungiFarmaco(page, 'Medicinale esempio', {scadenza:'2024-01'});
  await page.evaluate(() => { showPage('Armadietto'); setArmFilter('exp'); showPage('Oggi'); });
  await page.locator('#pageOggi').getByRole('button',{name:'Ce l’ho in casa?'}).click();
  expect(await attiva(page)).toBe('pageArmadietto');
  await expect(page.locator('#armFilters .chip.active')).toHaveAttribute('data-f','tutti');
  await page.locator('#armCerca').fill('Medicinale esempio');
  await expect(page.locator('#listaMedicinali')).toContainText('Medicinale esempio');
  await page.locator('#pageArmadietto').getByRole('button',{name:'Lista acquisti'}).click();
  await expect(page.locator('#modalLista')).toBeVisible();
});

test('[UX-V3-MED] percorsi separati, indietro e salvataggio reale', async ({utente:page})=>{
  await page.evaluate(()=>showPage('Armadietto'));
  await page.locator('#pageArmadietto').getByRole('button',{name:'Aggiungi farmaco'}).click();
  const scelta=page.locator('#addScelta'), ricerca=page.locator('#addRicerca'), modulo=page.locator('#addModulo');
  const med=page.locator('#modalMed');
  await expect(scelta).toBeVisible(); await expect(ricerca).toBeHidden(); await expect(modulo).toBeHidden();
  await expect(scelta.getByRole('button',{name:/Inserimento in serie/})).toBeVisible();
  await scelta.getByRole('button',{name:/Cerca nel catalogo/}).click();
  await expect(ricerca).toBeVisible(); await expect(scelta).toBeHidden();
  await expect(page.locator('#aifaQ')).toBeVisible();
  await med.getByRole('button',{name:'Indietro',exact:true}).click();
  await expect(scelta).toBeVisible(); await expect(ricerca).toBeHidden();
  await scelta.getByRole('button',{name:/Inserisci a mano/}).click();
  await expect(modulo).toBeVisible();
  await page.fill('#mNome','Confezione da non salvare'); await page.fill('#mQuantita','15');
  await med.getByRole('button',{name:'Indietro',exact:true}).click();
  await scelta.getByRole('button',{name:/Inserisci a mano/}).click();
  await expect(page.locator('#mNome')).toHaveValue(''); await expect(page.locator('#mQuantita')).toHaveValue('');
  await compilaFarmaco(page,'Confezione wizard V3',12);
  await page.click('#mSalva');
  const esito=page.locator('#modalMedSalvato'); await expect(esito).toBeVisible();
  await expect(esito).toContainText('Confezione wizard V3 aggiunto');
  await expect(esito.getByRole('button',{name:/Aggiungi un’altra confezione/})).toBeVisible();
  await esito.getByRole('button',{name:'No, solo armadietto'}).click();
  await expect(page.locator('#listaMedicinali')).toContainText('Confezione wizard V3');
});

test('[UX-V3-TER] scelta farmaco, piano, verifica obbligatoria e ritorno', async ({utente:page})=>{
  await aggiungiFarmaco(page,'Farmaco piano wizard');
  await page.evaluate(()=>showPage('Terapie'));
  await page.locator('#pageTerapie').getByRole('button',{name:'Imposta le assunzioni'}).click();
  const modal=page.locator('#modalTerapia');
  await expect(page.locator('#tV3Farmaci')).toBeVisible();
  await expect(page.locator('#tV3Piano')).toBeHidden();
  await page.locator('#tMedSelectorWrap label').filter({hasText:'Farmaco piano wizard'}).click();
  await page.click('#tV3Avanti');
  await expect(page.locator('#tV3Piano')).toBeVisible();
  await expect(page.locator('#tMedDetails input[inputmode=decimal]')).toHaveValue('');
  await page.fill('#tNome','Piano verificato');
  await page.locator('#tMedDetails input[inputmode=decimal]').fill('2');
  await page.locator('#tMedDetails input[type=time]').fill('09:30');
  await page.selectOption('#tFreq','ogni');
  await page.fill('#tFreqN','3');
  await page.selectOption('#tFreqUnita','1');
  await page.check('#tCronica');
  await page.click('#tV3Avanti');
  await expect(page.locator('#tV3Riepilogo')).toBeVisible();
  await expect(page.locator('#tV3Righe')).toContainText('Ogni 3 giorni');
  await expect(page.locator('#tV3Righe')).toContainText('09:30');
  await expect(page.locator('#tSalva')).toBeDisabled();
  await modal.getByRole('button',{name:'Indietro',exact:true}).click();
  await expect(page.locator('#tNome')).toHaveValue('Piano verificato');
  await page.click('#tV3Avanti'); await page.check('#tV3Confermato');
  await page.click('#tSalva');
  await expect(modal).toBeHidden();
  await expect(page.locator('#listaTerapie')).toContainText('Piano verificato');
});

test('[UX-V3-DOC] scelta origine, verifica, indietro e salvataggio', async ({utente:page})=>{
  await page.evaluate(()=>showPage('Documenti'));
  await page.locator('#pageDocumenti').getByRole('button',{name:'Salva un documento'}).click();
  const modal=page.locator('#modalDoc');
  await expect(page.locator('#docOrigine')).toBeVisible(); await expect(page.locator('#docVerifica')).toBeHidden();
  await page.locator('#docOrigine').getByRole('button',{name:/Inserisci le informazioni/}).click();
  await page.fill('#docTitolo','Documento prova wizard');
  await modal.getByRole('button',{name:'Indietro',exact:true}).click();
  await expect(page.locator('#docOrigine')).toBeVisible();
  await page.locator('#docOrigine').getByRole('button',{name:/Inserisci le informazioni/}).click();
  await expect(page.locator('#docTitolo')).toHaveValue('Documento prova wizard');
  await page.selectOption('#docTipo','referto');
  await page.click('#docSalva');
  await expect(modal).toBeHidden();
  await expect(page.locator('#listaDocumenti')).toContainText('Documento prova wizard');
});
