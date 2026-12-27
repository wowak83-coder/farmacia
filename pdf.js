// Generatore PDF minimo, senza librerie: pagine A4, testo in Helvetica (normale e grassetto),
// linee e rettangoli pieni. Basta per un riepilogo da stampare o mandare al medico.
// Il testo usa la codifica WinAnsi: lettere accentate italiane, €, ·, – e — sono supportati;
// gli altri caratteri diventano "?".

const LARGHEZZE = [ // Helvetica, caratteri 32..126 (millesimi di em)
  278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,
  278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,
  611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,
  556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const LARGHEZZE_BOLD = [
  278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,
  333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,
  611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,
  611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
// Caratteri fuori da Latin-1 che WinAnsi ha comunque.
const WINANSI = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94,
  '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99 };

function codice(ch) {
  if (WINANSI[ch]) return WINANSI[ch];
  const c = ch.codePointAt(0);
  if (c >= 32 && c <= 126) return c;
  if (c >= 0xA0 && c <= 0xFF) return c;
  // Emoji, simboli e caratteri "invisibili" che il font del PDF non ha: si saltano (prima uscivano come "?").
  if (c >= 0x1F000 || (c >= 0x2190 && c <= 0x2BFF) || (c >= 0xFE00 && c <= 0xFE0F) || c === 0x200D || c === 0x20E3) return 0;
  return 63; // "?"
}
function baseLatina(c) {
  // Larghezza delle lettere accentate ≈ quella della lettera base.
  const s = String.fromCharCode(c).normalize('NFD')[0];
  const b = s.charCodeAt(0);
  return b >= 32 && b <= 126 ? b : 110; // "n" come media
}
export function larghezzaTesto(testo, size, bold = false) {
  const tab = bold ? LARGHEZZE_BOLD : LARGHEZZE;
  let w = 0;
  for (const ch of String(testo)) {
    let c = codice(ch);
    if (c === 0) continue;
    if (c > 126) c = baseLatina(c);
    w += tab[c - 32] ?? 556;
  }
  return w * size / 1000;
}
function stringaPdf(testo) {
  let out = '';
  for (const ch of String(testo)) {
    const c = codice(ch);
    if (c === 0) continue;
    if (c === 40 || c === 41 || c === 92) out += '\\' + String.fromCharCode(c);
    else if (c < 128) out += String.fromCharCode(c);
    else out += '\\' + c.toString(8).padStart(3, '0');
  }
  return out;
}
// Spezza un testo in righe che stanno nella larghezza data.
export function aCapo(testo, larghezza, size, bold = false) {
  const righe = [];
  for (const paragrafo of String(testo ?? '').split('\n')) {
    let riga = '';
    for (const parola of paragrafo.split(/\s+/).filter(Boolean)) {
      const prova = riga ? riga + ' ' + parola : parola;
      if (larghezzaTesto(prova, size, bold) <= larghezza || !riga) {
        riga = prova;
        // Parola più lunga della riga: la tagliamo.
        while (larghezzaTesto(riga, size, bold) > larghezza && riga.length > 1) {
          let i = riga.length - 1;
          while (i > 1 && larghezzaTesto(riga.slice(0, i), size, bold) > larghezza) i--;
          righe.push(riga.slice(0, i)); riga = riga.slice(i);
        }
      } else { righe.push(riga); riga = parola; }
    }
    righe.push(riga);
  }
  return righe;
}

const colore = hex => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => (v / 255).toFixed(3)).join(' ');
};

export class DocumentoPdf {
  constructor({ margine = 48 } = {}) {
    this.L = 595.28; this.H = 841.89; this.m = margine;
    this.pagine = [];
    this.immagini = [];   // JPEG (F-20b): { bytes, w, h }
    this.nuovaPagina();
  }
  get larghezzaUtile() { return this.L - 2 * this.m; }
  nuovaPagina() { this.op = []; this.pagine.push(this.op); this.y = this.m; }
  // Va a capo pagina se non c'è spazio per `altezza` punti.
  spazio(altezza) { if (this.y + altezza > this.H - this.m - 24) { this.nuovaPagina(); return true; } return false; }
  testo(x, y, t, { size = 10, bold = false, colore: c = '#17201C' } = {}) {
    this.op.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${colore(c)} rg ${x.toFixed(2)} ${(this.H - y).toFixed(2)} Td (${stringaPdf(t)}) Tj ET`);
  }
  linea(x1, y1, x2, y2, { colore: c = '#E6E8E5', spessore = 0.75 } = {}) {
    this.op.push(`${colore(c)} RG ${spessore} w ${x1.toFixed(2)} ${(this.H - y1).toFixed(2)} m ${x2.toFixed(2)} ${(this.H - y2).toFixed(2)} l S`);
  }
  rettangolo(x, y, w, h, c) {
    this.op.push(`${colore(c)} rg ${x.toFixed(2)} ${(this.H - y - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  }
  // Paragrafo che va a capo da solo e passa alla pagina dopo se serve.
  paragrafo(t, { x = this.m, larghezza = this.larghezzaUtile, size = 10, bold = false, colore: c, interlinea = 1.35 } = {}) {
    for (const riga of aCapo(t, larghezza, size, bold)) {
      this.spazio(size * interlinea);
      this.testo(x, this.y + size, riga, { size, bold, colore: c });
      this.y += size * interlinea;
    }
  }
  // Una foto JPEG (RGB) in una pagina nuova, con una riga di titolo sopra, ridotta per stare nella pagina.
  paginaImmagine(bytes, w, h, titolo = '') {
    this.nuovaPagina();
    if (titolo) { this.testo(this.m, this.m + 10, titolo, { size: 10, bold: true }); this.y = this.m + 22; }
    const maxW = this.larghezzaUtile, maxH = this.H - this.y - this.m - 24;
    const s = Math.min(maxW / w, maxH / h);
    const dw = w * s, dh = h * s;
    this.immagini.push({ bytes, w, h });
    const n = this.immagini.length;
    this.op.push(`q ${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${(this.m + (maxW - dw) / 2).toFixed(2)} ${(this.H - this.y - dh).toFixed(2)} cm /Im${n} Do Q`);
    this.y += dh;
  }
  // Restituisce i byte del file PDF.
  salva({ piede } = {}) {
    const tot = this.pagine.length;
    const oggetti = [];
    const add = s => { oggetti.push(s); return oggetti.length; };
    const catalogo = add(null), radicePagine = add(null);
    const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    // Le foto: il flusso JPEG va così com'è (DCTDecode), un byte per carattere.
    const xobj = this.immagini.map(im => {
      let bin = '';
      for (let i = 0; i < im.bytes.length; i += 8192) bin += String.fromCharCode.apply(null, im.bytes.subarray(i, i + 8192));
      return add(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>\nstream\n${bin}\nendstream`);
    });
    const risorseImm = xobj.length ? ` /XObject << ${xobj.map((o, i) => `/Im${i + 1} ${o} 0 R`).join(' ')} >>` : '';
    const kids = [];
    this.pagine.forEach((op, i) => {
      const extra = [];
      if (piede) {
        const t = `${piede} · Pagina ${i + 1} di ${tot}`;
        extra.push(`BT /F1 8 Tf ${colore('#9AA19D')} rg ${this.m} ${(this.m - 16).toFixed(2)} Td (${stringaPdf(t)}) Tj ET`);
      }
      const contenuto = [...op, ...extra].join('\n');
      const stream = add(`<< /Length ${contenuto.length} >>\nstream\n${contenuto}\nendstream`);
      kids.push(add(`<< /Type /Page /Parent ${radicePagine} 0 R /MediaBox [0 0 ${this.L} ${this.H}] ` +
        `/Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >>${op.some(x => / Do Q$/.test(x)) ? risorseImm : ''} >> /Contents ${stream} 0 R >>`));
    });
    oggetti[catalogo - 1] = `<< /Type /Catalog /Pages ${radicePagine} 0 R >>`;
    oggetti[radicePagine - 1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
    // Il testo è ASCII (i caratteri accentati sono scritti come \ooo) e le foto un byte per carattere: 1 carattere = 1 byte.
    let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
    const offset = [];
    oggetti.forEach((o, i) => { offset.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = pdf.length;
    pdf += `xref\n0 ${oggetti.length + 1}\n0000000000 65535 f \n` +
      offset.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') +
      `trailer\n<< /Size ${oggetti.length + 1} /Root ${catalogo} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const bytes = new Uint8Array(pdf.length);
    for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 255;
    return bytes;
  }
}
