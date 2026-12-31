// Prove della 1.0.8 che prima erano "a mano" e si possono fare nel browser.
// Visore PDF delle app (visorepdf.js, pdf.js 6): un documento di più pagine va disegnato tutto, pagina per pagina.
// Nel WebView dell'iPhone un PDF in un iframe mostrava solo la prima pagina: per questo le app usano pdf.js.
import { test, expect, elenco, aggiungiFarmaco, nuovaTerapia } from './aiuti.mjs';

test('[DOC-30] visore PDF: un PDF di più pagine si vede tutto, una pagina sotto l\'altra', async ({ page }) => {
  await page.goto('/privacy.html');
  const r = await page.evaluate(async () => {
    // Un PDF di 3 pagine fatto con lo stesso generatore dei PDF dell'app (pdf.js della radice, non pdf.js di Mozilla).
    const { DocumentoPdf } = await import('/pdf.js');
    const doc = new DocumentoPdf();
    for (let n = 1; n <= 3; n++) { if (n > 1) doc.nuovaPagina(); doc.testo(48, 80, `Pagina di prova ${n}`, { size: 28, bold: true }); doc.rettangolo(48, 120, 300, 200, '#1F6F55'); }
    const b = doc.salva();
    const { mostraPdf } = await import('/visorepdf.js');
    const box = document.createElement('div');
    box.style.width = '390px';
    document.body.prepend(box);
    const totale = await mostraPdf(box, { data: b instanceof Uint8Array ? b : new Uint8Array(await new Response(b).arrayBuffer()) }, { nome: 'Referto di prova' });
    const tele = [...box.querySelectorAll('canvas')];
    // Una pagina disegnata ha pixel non bianchi.
    const disegnate = tele.filter(c => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < d.length; i += 4 * 97) if (d[i] < 200 || d[i + 1] < 200 || d[i + 2] < 200) return true;
      return false;
    }).length;
    return { totale, pagine: tele.length, disegnate, nome: box.querySelector('[role="document"]')?.getAttribute('aria-label') };
  });
  expect(r.totale, 'pagine del PDF').toBe(3);
  expect(r.pagine, 'pagine nel visore').toBe(3);
  expect(r.disegnate, 'pagine con contenuto').toBe(3);
  expect(r.nome).toBe('Referto di prova');
});

// PR 188: una dose di oggi segnata come presa toglie subito la sua quantità dalle scorte (prima calava da domani).
// La dose è tra qualche minuto, così viene dopo l'ultimo aggiornamento delle scorte (scorteTs = quando si crea il farmaco).
test('[ARM-35] una dose di oggi segnata come presa cala subito dalle scorte; tolto il segno, torna', async ({ utente: page }) => {
  const ora = d => d.toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', hour12: false });
  const tra = new Date(Date.now() + 3 * 60_000);
  test.skip(ora(tra) < ora(new Date()), 'a cavallo della mezzanotte la dose cadrebbe domani');
  const oggi = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
  const medId = await aggiungiFarmaco(page, 'Scorte subito', { quantita: 20 });
  await nuovaTerapia(page, 'Prova scorte', medId, [ora(tra)]);
  let terId;
  for (let i = 0; i < 40 && !terId; i++) {
    terId = (await elenco(`users/${page.uid}/profili/${page.profilo}/terapie`))[0]?.id;
    if (!terId) await page.waitForTimeout(400);
  }
  expect(terId, 'terapia non salvata').toBeTruthy();
  const scorte = async () => {
    await page.evaluate(id => apriModificaMed(id), medId);
    const v = await page.inputValue('#mQuantita');
    await page.evaluate(() => { document.getElementById('modalMed').style.display = 'none'; });
    return v;
  };
  const aspetta = async (atteso, msg) => {
    for (let i = 0; i < 30; i++) { if (await scorte() === atteso) return; await page.waitForTimeout(500); }
    expect(await scorte(), msg).toBe(atteso);
  };
  await aspetta('20', 'Prima di segnarla la dose non deve calare');
  const chiave = `${medId}@${ora(tra)}`;
  // segnaDose non fa niente finché la terapia non è arrivata dal database: si riprova finché il segno è salvato.
  const segnata = async () => JSON.stringify((await elenco(`users/${page.uid}/profili/${page.profilo}/terapie`))[0]?.campi.prese || {}).includes(chiave);
  for (let i = 0; i < 10 && !(await segnata()); i++) {
    await page.evaluate(([t, c, g]) => segnaDose(t, c, g), [terId, chiave, oggi]);
    await page.waitForTimeout(800);
  }
  expect(await segnata(), 'il segno della dose non è stato salvato').toBe(true);
  await aspetta('19', 'Dose segnata come presa: le scorte non sono calate subito');
  await page.evaluate(([t, c, g]) => segnaDose(t, c, g), [terId, chiave, oggi]);
  await aspetta('20', 'Tolto il segno, le scorte non sono tornate');
});
