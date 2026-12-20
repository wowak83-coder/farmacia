// Testo dinamico di iOS (Impostazioni › Schermo e luminosità › Dimensioni testo, o Accessibilità).
// L'interfaccia usa misure in px, quindi non ingrandiamo solo le scritte: ingrandiamo tutta la pagina
// in proporzione, come uno zoom, fino a MAX. Il layout si calcola su una larghezza più stretta
// (larghezza dello schermo / rapporto), così niente esce dai bordi.
// WebKit dà a "-apple-system-body" la dimensione scelta dall'utente: 17 px è quella standard.
// Script normale (non modulo) caricato nel <head>, prima che la pagina si disegni. Solo nell'app iOS.
(function () {
  var C = window.Capacitor;
  if (!(C && C.isNativePlatform && C.isNativePlatform() && C.getPlatform && C.getPlatform() === 'ios')) return;
  var MAX = 1.3, BASE = 17;
  var NORMALE = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';

  function rapporto(pxNativo) {
    if (pxNativo > 0) return Math.min(MAX, Math.max(1, Math.round(pxNativo / BASE * 20) / 20));
    var s = document.createElement('span');
    s.style.cssText = 'font:-apple-system-body;position:absolute;visibility:hidden';
    (document.body || document.documentElement).appendChild(s);
    var px = parseFloat(getComputedStyle(s).fontSize) || BASE;
    s.parentNode.removeChild(s);
    // Solo ingrandire (le dimensioni più piccole restano come oggi), a passi di 0,05.
    return Math.min(MAX, Math.max(1, Math.round(px / BASE * 20) / 20));
  }

  var attuale = 1;
  function applica(pxNativo) {
    var m = document.querySelector('meta[name=viewport]');
    if (!m) return;
    var r = rapporto(pxNativo);
    if (r === attuale) return;
    attuale = r;
    var larghezza = Math.round(Math.min(screen.width, screen.height) / r);
    m.setAttribute('content', r === 1 ? NORMALE
      : 'width=' + larghezza + ', initial-scale=' + r + ', minimum-scale=' + r + ', maximum-scale=' + r + ', user-scalable=no, viewport-fit=cover');
    document.documentElement.setAttribute('data-testo', String(r));
  }

  applica();
  // Se la dimensione cambia mentre l'app è in background, la riprendiamo al ritorno (BUG-49).
  // WebKit aggiorna -apple-system-body con un po' di ritardo: rileggiamo anche dopo un attimo.
  // In più l'app iOS ci passa la dimensione giusta appena cambia (CerottinoViewController).
  window.cerottinoTesto = function (px) { applica(px); };
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') return;
    applica(); setTimeout(applica, 400); setTimeout(applica, 1500);
  });
})();
