// Foto del profilo (F-06): una miniatura quadrata JPEG salvata nel documento del profilo (campo `foto`),
// non in Storage. Così arriva con il profilo (anche ai familiari che lo seguono), finisce nell'esportazione,
// con la Protezione avanzata è cifrata come il nome, e sparisce quando si cancella il profilo o l'account.
// Non va mai nei widget, sull'orologio, nelle notifiche o sulla schermata di blocco.

export const LATO = 192;            // pixel della miniatura
export const MAX_CARATTERI = 60000; // tetto anche nelle regole di Firestore

// Solo un'immagine JPEG o PNG in base64, non troppo grande: finisce in un attributo src.
export function fotoValida(s) {
  return typeof s === 'string' && s.length <= MAX_CARATTERI
    && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(s);
}

// Ritaglio centrale quadrato: [sx, sy, lato] dell'originale.
export function ritaglioQuadrato(w, h) {
  const l = Math.min(w, h);
  return [Math.round((w - l) / 2), Math.round((h - l) / 2), l];
}

// Dal file scelto (foto o galleria) alla miniatura. Solo nel browser / nell'app.
export async function fotoDaFile(file) {
  if (!file || !/^image\//.test(file.type || 'image/')) throw new Error('Non è un\'immagine');
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
  const [sx, sy, l] = ritaglioQuadrato(img.width, img.height);
  const tela = document.createElement('canvas');
  tela.width = tela.height = LATO;
  const c = tela.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, LATO, LATO);
  c.drawImage(img, sx, sy, l, l, 0, 0, LATO, LATO);
  img.close?.();
  for (const q of [0.82, 0.7, 0.55]) {
    const url = tela.toDataURL('image/jpeg', q);
    if (fotoValida(url)) return url;
  }
  throw new Error('Foto troppo grande');
}
