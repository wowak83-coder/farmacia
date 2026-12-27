// Struttura "Oggi" con 4 schede (Oggi, Armadietto, Agenda, Altro): casi OGG del test plan "Oggi".
// Se la pagina non ha ancora la scheda Oggi (codice precedente) i test vengono saltati.
import { test, expect, aggiungiFarmaco, nuovaTerapia, visibile } from './aiuti.mjs';

const attiva = page => page.evaluate(() => document.querySelector('.page.active')?.id);
const navAttiva = page => page.evaluate(() => document.querySelector('.nav-btn.active')?.id);

test.beforeEach(async ({ utente: page }) => {
  test.skip(!(await page.locator('#navOggi').count()), 'Questa versione non ha ancora la scheda Oggi');
});

test('[OGG-01] quattro schede e Oggi come pagina iniziale', async ({ utente: page }) => {
  expect(await attiva(page)).toBe('pageOggi');
  expect(await navAttiva(page)).toBe('navOggi');
  const schede = await page.locator('.bottom-nav .nav-btn:visible').allInnerTexts();
  expect(schede.map(s => s.trim())).toEqual(['Oggi', 'Armadietto', 'Agenda', 'Altro']);
  for (const vecchia of ['navTerapie', 'navDocumenti', 'navContatti']) await expect(page.locator('#' + vecchia)).toHaveCount(0);
});

test('[OGG-02] dosi di oggi e "Segna come presa"', async ({ utente: page }) => {
  const id = await aggiungiFarmaco(page, 'Pastiglia prova');
  await nuovaTerapia(page, 'Mattina e sera', id, ['08:00', '20:00']);
  await page.evaluate(() => showPage('Oggi'));
  const sub = page.locator('#oggiSub');
  await expect(sub).toContainText('0 dosi prese su 2');
  await expect(page.locator('#oggiWrap .dose')).toHaveCount(2);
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

test('[OGG-06] "Le tue terapie" apre Terapie dentro Altro', async ({ utente: page }) => {
  await page.locator('#oggiRiepilogo').getByText('Le tue terapie').click();
  expect(await attiva(page)).toBe('pageTerapie');
  expect(await navAttiva(page)).toBe('navAltro');
  await page.locator('#pageTerapie .indietro-altro').click();
  expect(await attiva(page)).toBe('pageAltro');
});

test('[OGG-07] il + in Oggi chiede "Cosa vuoi aggiungere?"', async ({ utente: page }) => {
  await aggiungiFarmaco(page, 'Per la terapia'); // senza farmaci "Terapia" rimanda all'Armadietto
  const prove = [['Farmaco', '#modalMed', 'pageArmadietto'], ['Terapia', '#modalTerapia', 'pageTerapie'],
    ['Appuntamento', '#modalApp', 'pageAgenda'], ['Documento', '#modalDoc', 'pageDocumenti']];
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

test('[OGG-08] il + nelle altre schede', async ({ utente: page }) => {
  await aggiungiFarmaco(page, 'Per la terapia');
  const prove = [['Armadietto', 'Aggiungi farmaco', '#modalMed'], ['Terapie', 'Nuova terapia', '#modalTerapia'],
    ['Documenti', 'Nuovo documento', '#modalDoc'], ['Agenda', 'Nuovo appuntamento', '#modalApp']];
  for (const [pagina, etichetta, modale] of prove) {
    await page.evaluate(p => showPage(p), pagina);
    await expect(page.locator('#btnAggiungi')).toHaveAttribute('aria-label', etichetta);
    await page.click('#btnAggiungi');
    await expect(page.locator(modale)).toBeVisible();
    await page.evaluate(m => closeModal(m.slice(1)), modale);
  }
  for (const pagina of ['Altro', 'Contatti']) {
    await page.evaluate(p => showPage(p), pagina);
    expect(await visibile(page, '#btnAggiungi'), `+ nascosto in ${pagina}`).toBe(false);
  }
});

test('[OGG-09] Altro: Terapie, Documenti, Contatti ed emergenza, Account', async ({ utente: page }) => {
  await page.click('#navAltro');
  expect(await attiva(page)).toBe('pageAltro');
  const lista = page.locator('#altroLista');
  for (const [voce, pagina] of [['Terapie', 'pageTerapie'], ['Documenti', 'pageDocumenti'], ['Contatti ed emergenza', 'pageContatti']]) {
    await lista.getByText(voce, { exact: true }).click();
    expect(await attiva(page)).toBe(pagina);
    expect(await navAttiva(page)).toBe('navAltro');
    await page.locator(`#${pagina} .indietro-altro`).click();
    expect(await attiva(page)).toBe('pageAltro');
  }
  await page.locator('#altroAccount').getByText('Account e impostazioni').click();
  await expect(page.locator('#modalImpostazioni')).toBeVisible();
});

test('[OGG-13] giornata senza dosi', async ({ utente: page }) => {
  const vuoto = page.locator('#oggiWrap').getByText('Nessuna dose da prendere oggi');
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
