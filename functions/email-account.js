// F-07: email di conferma, nuova password e cambio email con i link di Cerottino (www.cerottino.it/azione.html)
// invece di quelli di Firebase (farmacia-di-casa-eu.firebaseapp.com). Firebase non permette di cambiare
// l'URL azione dei modelli (EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED): la funzione emailAccount crea il link con
// Firebase Admin, ne prende il codice e manda l'email da sé, via SMTP. Qui solo la logica pura (testata).

export const PAGINA_AZIONE = 'https://www.cerottino.it/azione.html';
export const RITORNO = 'https://www.cerottino.it/login.html';
export const TIPI = ['verifica', 'reset', 'cambio'];
const MODO = { verifica: 'verifyEmail', reset: 'resetPassword', cambio: 'verifyAndChangeEmail' };

// Dal link di Firebase (…/__/auth/action?mode=…&oobCode=…&apiKey=…) al nostro, con lo stesso codice.
export function linkNostro(linkFirebase, tipo) {
  const u = new URL(linkFirebase);
  const codice = u.searchParams.get('oobCode');
  if (!codice) throw new Error('Link senza codice');
  const q = new URLSearchParams({ mode: u.searchParams.get('mode') || MODO[tipo], oobCode: codice, lang: 'it', continueUrl: RITORNO });
  const k = u.searchParams.get('apiKey'); if (k) q.set('apiKey', k);
  return `${PAGINA_AZIONE}?${q}`;
}

export function emailValida(s) {
  return typeof s === 'string' && s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Testo dell'email (italiano, senza dati sanitari). nuova: per il cambio email, l'indirizzo nuovo.
export function testoEmail(tipo, link, { nuova = '' } = {}) {
  const T = {
    verifica: { oggetto: 'Conferma la tua email per Cerottino', titolo: 'Conferma la tua email',
      corpo: 'Tocca il pulsante per confermare che questo indirizzo è tuo. Poi torna in Cerottino.', tasto: 'Conferma email' },
    reset: { oggetto: 'Nuova password per Cerottino', titolo: 'Scegli una nuova password',
      corpo: 'Hai chiesto di cambiare la password di Cerottino. Tocca il pulsante per sceglierne una nuova. Il link vale per un\'ora.', tasto: 'Scegli la password' },
    cambio: { oggetto: 'Conferma il nuovo indirizzo per Cerottino', titolo: 'Conferma il nuovo indirizzo',
      corpo: `Hai chiesto di usare ${nuova || 'questo indirizzo'} per accedere a Cerottino. Tocca il pulsante per confermare.`, tasto: 'Conferma indirizzo' },
  }[tipo];
  if (!T) throw new Error('Tipo non valido');
  const nota = 'Se non sei stato tu, ignora questa email: non cambia niente.';
  const text = `${T.titolo}\n\n${T.corpo}\n\n${link}\n\n${nota}\n\nCerottino · www.cerottino.it`;
  const html = `<!DOCTYPE html><html lang="it"><body style="margin:0;background:#F5F6F4;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#17201C">
<div style="max-width:480px;margin:0 auto;padding:32px 20px"><div style="background:#fff;border-radius:16px;padding:28px 24px">
<h1 style="font-size:22px;margin:0 0 12px">${esc(T.titolo)}</h1>
<p style="font-size:16px;line-height:1.5;color:#3C4541;margin:0 0 22px">${esc(T.corpo)}</p>
<p style="margin:0 0 22px"><a href="${esc(link)}" style="display:inline-block;background:#1F6F55;color:#fff;text-decoration:none;font-weight:600;font-size:16px;padding:13px 22px;border-radius:12px">${esc(T.tasto)}</a></p>
<p style="font-size:13px;line-height:1.5;color:#5F6863;margin:0">${esc(nota)}<br>Se il pulsante non funziona, copia questo link nel browser:<br><span style="word-break:break-all">${esc(link)}</span></p>
</div><p style="font-size:12px;color:#5F6863;text-align:center;margin:16px 0 0">Cerottino · www.cerottino.it</p></div></body></html>`;
  return { subject: T.oggetto, text, html };
}

// Limite per indirizzo: al massimo `max` email ogni `finestraMs` (contro chi usa il reset per mandare spam).
export function puoInviare(storia = [], adesso = Date.now(), { max = 5, finestraMs = 3600000, distanzaMs = 60000 } = {}) {
  const recenti = (storia || []).filter(t => adesso - t < finestraMs);
  if (recenti.length >= max) return false;
  if (recenti.some(t => adesso - t < distanzaMs)) return false;
  return true;
}

// Mittente da SMTP_FROM in un oggetto { name, address }: nodemailer dalla 11 rifiuta gli indirizzi scritti
// in modo non perfetto (virgolette, spazi, testo dopo l'indirizzo), quindi qui teniamo solo l'indirizzo
// e il nome, comunque sia scritto. Senza un indirizzo valido si usa il mittente di riserva.
export function mittente(testo, riserva = 'noreply@cerottino.it') {
  const s = String(testo || '').trim();
  const trovato = s.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  const address = trovato ? trovato[0] : riserva;
  const name = (trovato ? s.replace(trovato[0], '') : s).replace(/[<>"']/g, '').replace(/\s+/g, ' ').trim() || 'Cerottino';
  return { name, address };
}
