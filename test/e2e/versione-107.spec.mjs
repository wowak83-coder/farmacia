// Prove della 1.0.7 che prima erano "a mano" e si possono fare nel browser: rubrica sul sito (F-27),
// tasto "Non ancora" leggibile con il telefono in modalità scura e il tema chiaro (PR 134),
// tasto per chiamare il medico in un appuntamento da prenotare (F-28).
import { test, expect } from './aiuti.mjs';

// Rapporto di contrasto WCAG fra il colore del testo e lo sfondo effettivo (il primo non trasparente risalendo).
const contrasto = (page, sel) => page.evaluate(s => {
  const rgb = c => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const el = document.querySelector(s);
  let n = el, sfondo = null;
  while (n && n.nodeType === 1) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length >= 3 && (c[3] ?? 1) > 0.5) { sfondo = c; break; } n = n.parentElement; }
  const a = lum(rgb(getComputedStyle(el).color)), b = lum(sfondo || [255, 255, 255]);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}, sel);

test('[CNT-21] "Dalla rubrica" sul sito: nascosto senza Contact Picker, con il selettore riempie nome e numero', async ({ utente: page }) => {
  await page.evaluate(() => apriContatto('medico'));
  await expect(page.locator('#modalContatto')).toBeVisible();
  await expect(page.getByText('Dalla rubrica del telefono')).toHaveCount(0);
  await page.evaluate(() => closeModal('modalContatto'));
  // Contact Picker finto, come quello di Chrome su Android: restituisce solo il contatto scelto.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'contacts', { configurable: true, value: { select: async () => [{ name: ['Anna Bianchi'], tel: ['+39 333 1234567'], email: [], address: [] }] } });
  });
  await page.reload(); await page.waitForFunction(() => typeof window.apriContatto === 'function', null, { timeout: 30_000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => apriContatto('medico'));
  await page.getByText('Dalla rubrica del telefono').click();
  await expect(page.locator('#ctNome')).toHaveValue(/Anna Bianchi/);
  await expect(page.locator('#ctTelefono')).toHaveValue(/333\s*1234567/);
});

test('[SVE-18] "Non ancora, ricordamelo" leggibile con il sistema scuro e il tema chiaro', async ({ utente: page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.evaluate(() => { scegliTema('chiaro'); document.getElementById('modalDosePresa').style.display = 'flex'; });
  await expect(page.locator('#dpNo')).toBeVisible();
  const r = await contrasto(page, '#dpNo');
  expect(r, `contrasto ${r.toFixed(2)} (serve almeno 4,5)`).toBeGreaterThanOrEqual(4.5);
  // Anche con il tema scuro.
  await page.evaluate(() => scegliTema('scuro'));
  const r2 = await contrasto(page, '#dpNo');
  expect(r2, `contrasto con tema scuro ${r2.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
});

test('[PRE-04] da prenotare con il medico: tasto per chiamare il medico salvato in Contatti', async ({ utente: page }) => {
  await page.evaluate(() => apriContatto('medico'));
  await page.fill('#ctNome', 'Dott. Verdi');
  await page.fill('#ctTelefono', '02 1234567');
  await page.evaluate(() => salvaContatto());
  await expect(page.locator('#modalContatto')).toBeHidden({ timeout: 20_000 });
  await page.evaluate(() => {
    showPage('Agenda'); apriNuovoAppuntamento();
    document.getElementById('appTitolo').value = 'Visita da prenotare';
    const c = document.getElementById('appDaPren'); c.checked = true; aggiornaDaPrenotareForm(); scegliPrenotaCon('medico'); salvaAppuntamento();
  });
  const riga = page.locator('#listaAgenda').getByText('Visita da prenotare');
  await expect(riga).toBeVisible({ timeout: 20_000 });
  await riga.click();
  const tasto = page.locator('#modalAppDettaglio a[href^="tel:"]');
  await expect(tasto).toContainText('Dott. Verdi');
  expect(await tasto.getAttribute('href')).toMatch(/^tel:\+?[\d]*021234567$/);
});
