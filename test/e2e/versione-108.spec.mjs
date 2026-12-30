// Prove della 1.0.8 che prima erano "a mano" e si possono fare nel browser.
// Visore PDF delle app (visorepdf.js, pdf.js 6): un documento di più pagine va disegnato tutto, pagina per pagina.
// Nel WebView dell'iPhone un PDF in un iframe mostrava solo la prima pagina: per questo le app usano pdf.js.
import { test, expect } from './aiuti.mjs';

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
