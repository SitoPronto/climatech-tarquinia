/* Climatech — script del sito (nessun cookie, nessun tracciamento) */
(function () {
  'use strict';

  var WA_NUMBER = '393332633845';

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function limita(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function virgola(v) { return v.toFixed(1).replace('.', ','); }
  function elenco(v) { return v.length < 2 ? v.join('') : v.slice(0, -1).join(', ') + ' e ' + v[v.length - 1]; }
  function pulisci(s) { return String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim(); }
  var ridotto = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- il termostato: da 14 a 22 gradi, a 20 le finestre sono tutte accese ---------- */
  function initTermostato() {
    var hero = $('[data-termo]');
    if (!hero) return;
    var MIN = 14, MAX = 22, TUTTE = 20, DA = 172, A = 8; // DA/A: angoli della manopola
    var scena = $('[data-scena]', hero), presa = $('[data-presa]', hero), zona = $('[data-zona]', hero);
    var campo = $('input', presa);
    var gradi = $('[data-gradi]', hero), decimi = $('[data-decimi]', hero), accese = $('[data-accese]', hero);
    var gruppi = $$('[data-finestre]', hero).map(function (g) { return $$('path', g); });
    var quante = +hero.getAttribute('data-recensioni'); // una finestra accesa per ogni recensione
    var tacche = $$('[data-tacca]', hero);
    var luci = 0, valore = MIN, corsa = 0;

    function mostra(v) {
      valore = v;
      var t = limita((v - MIN) / (TUTTE - MIN), 0, 1);
      var ang = (DA + (A - DA) * (v - MIN) / (MAX - MIN)) * Math.PI / 180;
      var s = hero.style;
      s.setProperty('--t', t.toFixed(3));
      s.setProperty('--f', (Math.round(t * 14) / 14).toFixed(3));
      s.setProperty('--e', limita((v - TUTTE) / (MAX - TUTTE), 0, 1).toFixed(3));
      s.setProperty('--kx', Math.cos(ang).toFixed(4));
      s.setProperty('--ky', (-Math.sin(ang)).toFixed(4));

      var n = Math.round(quante * t);
      if (n !== luci) {
        var su = n > luci, da = Math.min(n, luci), a = Math.max(n, luci);
        gruppi.forEach(function (g) { for (var i = da; i < a; i++) g[i].classList.toggle('on', su); });
        luci = n;
      }
      accese.textContent = n === quante ? quante + ' finestre accese' : n + (n === 1 ? ' finestra accesa' : ' finestre accese') + ' su ' + quante;

      var r = Math.round(v * 2) / 2;
      gradi.textContent = String(Math.floor(r));
      decimi.textContent = r % 1 ? ',5' : ',0';
      tacche.forEach(function (x) { x.classList.toggle('on', +x.getAttribute('data-tacca') <= r + 0.01); });
    }
    function scrivi(v) { // scelta di chi usa la pagina: ferma la corsa iniziale
      window.cancelAnimationFrame(corsa); corsa = 0;
      v = limita(Math.round(v * 2) / 2, MIN, MAX);
      campo.value = v;
      campo.setAttribute('aria-valuetext', virgola(v).replace(',0', '') + ' gradi, ' + Math.round(quante * limita((v - MIN) / (TUTTE - MIN), 0, 1)) + ' finestre accese su ' + quante);
      mostra(v);
    }

    function daPunto(ev) {
      var r = scena.getBoundingClientRect(), st = window.getComputedStyle(scena);
      function perc(n) { return parseFloat(st.getPropertyValue(n)) / 100; }
      var x = ev.clientX - r.left - r.width * perc('--cx');
      var y = r.top + r.height * perc('--cy') - ev.clientY;
      var raggio = r.width * perc('--rx');
      var a = Math.atan2(y, x) * 180 / Math.PI;
      if (a < A || a > DA) a = x < 0 ? DA : A;
      return { v: MIN + (DA - a) / (DA - A) * (MAX - MIN), dist: Math.sqrt(x * x + y * y) / raggio };
    }
    // sulla manopola il valore cambia subito; sul bordo del sole solo con un tocco o un
    // trascinamento orizzontale, così chi scorre la pagina non spegne le finestre
    function trascina(el, subito) {
      el.addEventListener('pointerdown', function (ev) {
        if (ev.button) return;
        var p = daPunto(ev), x0 = ev.clientX, attivo = !!subito;
        if (!subito && !(p.dist > 0.84 && p.dist < 1.3)) return;
        if (attivo) { scrivi(p.v); ev.preventDefault(); }
        campo.focus({ preventScroll: true });
        try { el.setPointerCapture(ev.pointerId); } catch (e) { /* puntatore già rilasciato */ }
        function muovi(e2) {
          if (!attivo && Math.abs(e2.clientX - x0) < 8) return;
          attivo = true;
          scrivi(daPunto(e2).v);
        }
        function fine(e3) {
          if (!attivo && e3.type === 'pointerup') scrivi(p.v);
          el.removeEventListener('pointermove', muovi);
          el.removeEventListener('pointerup', fine);
          el.removeEventListener('pointercancel', fine);
        }
        el.addEventListener('pointermove', muovi);
        el.addEventListener('pointerup', fine);
        el.addEventListener('pointercancel', fine);
      });
    }
    trascina(presa, true);
    trascina(zona);
    campo.addEventListener('input', function () { scrivi(+campo.value); });
    $$('[data-passo]', hero).forEach(function (b) {
      b.addEventListener('click', function () { scrivi((Math.round(valore * 2) + +b.getAttribute('data-passo')) / 2); });
    });

    if (ridotto) { scrivi(TUTTE); hero.classList.add('is-pronto'); return; }

    // all'arrivo la casa si scalda da sola, da 14 a 20 gradi
    mostra(MIN);
    hero.classList.add('is-pronto');
    var inizio = null, durata = 4200;
    function passo(ora) {
      if (inizio === null) inizio = ora;
      var x = limita((ora - inizio) / durata, 0, 1);
      var dolce = x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
      if (x >= 1) { scrivi(TUTTE); return; }
      mostra(MIN + (TUTTE - MIN) * dolce);
      corsa = window.requestAnimationFrame(passo);
    }
    window.setTimeout(function () { if (valore === MIN) corsa = window.requestAnimationFrame(passo); }, 700);
  }

  /* ---------- quello che chi scrive ha già controllato ---------- */
  var fatti = { controlli: [], bar: null };
  var aggiorna = function () { };

  function initControlli() {
    var box = $('[data-controlli]');
    if (!box) return;
    var caselle = $$('input[type="checkbox"]', box);
    function leggi() {
      fatti.controlli = caselle.filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
      aggiorna();
    }
    box.addEventListener('change', leggi);
    leggi();
  }

  /* ---------- manometro ---------- */
  function letturaPressione(b) {
    if (b < 0.8) return 'Bassa: così la caldaia può bloccarsi.';
    if (b < 1) return 'Un po’ bassa: a impianto freddo di solito sta tra 1 e 1,5\u00a0bar.';
    if (b <= 1.5) return 'Di solito va bene così: a impianto freddo sta tra 1 e 1,5\u00a0bar.';
    if (b <= 2.2) return 'Con i termosifoni caldi è normale che salga un po’. Se è così anche a freddo, segnalalo.';
    return 'Alta: la caldaia potrebbe perdere acqua dalla valvola di sicurezza. Segnalalo.';
  }

  function initPressione() {
    var box = $('[data-pressione]');
    if (!box) return;
    var cursore = $('[data-pressione-cursore]', box), esito = $('[data-pressione-esito]', box);
    var ago = $('[data-ago]', box), quadrante = $('.manometro', box), metti = $('[data-pressione-aggiungi]', box);
    var dentro = false;

    function disegna() {
      var b = +cursore.value;
      ago.style.transform = 'rotate(' + (-135 + b / 4 * 270).toFixed(1) + 'deg)';
      esito.textContent = '';
      var forte = document.createElement('b');
      forte.textContent = virgola(b) + ' bar. ';
      esito.appendChild(forte);
      esito.appendChild(document.createTextNode(letturaPressione(b)));
      cursore.setAttribute('aria-valuetext', virgola(b) + ' bar');
      if (dentro) { fatti.bar = b; aggiorna(); }
    }
    function premi(si) {
      dentro = si;
      metti.setAttribute('aria-pressed', si ? 'true' : 'false');
      metti.textContent = si ? 'È nel messaggio' : 'Metti nel messaggio';
      fatti.bar = si ? +cursore.value : null;
      aggiorna();
    }
    function tocca(ev) {
      var r = quadrante.getBoundingClientRect();
      var a = Math.atan2(ev.clientX - r.left - r.width / 2, r.top + r.height / 2 - ev.clientY) * 180 / Math.PI;
      cursore.value = (Math.round(limita((a + 135) / 270 * 4, 0, 4) * 10) / 10).toFixed(1);
      disegna();
    }
    var partenza = null;
    quadrante.addEventListener('pointerdown', function (ev) {
      partenza = ev.clientX;
      try { quadrante.setPointerCapture(ev.pointerId); } catch (e) { /* puntatore già rilasciato */ }
    });
    quadrante.addEventListener('pointermove', function (ev) {
      if (partenza === null || (!box.classList.contains('is-trascinato') && Math.abs(ev.clientX - partenza) < 6)) return;
      box.classList.add('is-trascinato');
      tocca(ev);
    });
    ['pointerup', 'pointercancel'].forEach(function (n) {
      quadrante.addEventListener(n, function (ev) {
        if (n === 'pointerup' && partenza !== null && !box.classList.contains('is-trascinato')) tocca(ev); // tocco semplice
        partenza = null;
        box.classList.remove('is-trascinato');
      });
    });
    cursore.addEventListener('input', disegna);
    metti.addEventListener('click', function () { premi(!dentro); });
    disegna();
  }

  /* ---------- compositore del messaggio WhatsApp ---------- */
  var INIZIO = {
    spenta: 'la caldaia non si accende.',
    fredda: 'la caldaia va ma non esce acqua calda.',
    perde: 'la caldaia perde acqua.',
    rumore: 'la caldaia fa un rumore strano.',
    codice: 'la caldaia mostra un codice di errore',
    controllo: 'vorrei far controllare la caldaia.',
    nuova: 'vorrei informazioni per una caldaia nuova.'
  };
  var QUANDO = { presto: 'Mi servirebbe il prima possibile.', giorni: 'Va bene nei prossimi giorni.', calma: 'Non c’è fretta.' };
  var NOMI = { corrente: 'la corrente', gas: 'il gas', termostato: 'il termostato', display: 'il display' };
  var DISPLAY = { spenta: '', fredda: '12°', perde: '0,4', rumore: '', codice: 'E--', controllo: 'OK', nuova: 'ciao' };

  function initCompositore() {
    var box = $('[data-compositore]');
    if (!box) return;
    var parete = $('[data-parete]', box), display = $('[data-display]', box);
    var anteprima = $('[data-anteprima]', box), link = $('[data-wa-link]', box);
    var campoCodice = $('[data-campo-codice]', box);
    var codice = $('#codice', box), modello = $('#modello', box), comune = $('#comune', box), altro = $('#altro', box);

    function scelto(nome) { var x = $('input[name="' + nome + '"]:checked', box); return x ? x.value : ''; }

    function componi() {
      var p = scelto('problema') || 'spenta';
      var guasto = p !== 'controllo' && p !== 'nuova';
      var cod = pulisci(codice.value).toUpperCase(), mod = pulisci(modello.value), com = pulisci(comune.value), nota = pulisci(altro.value);
      var righe = ['Buongiorno, ' + INIZIO[p] + (p === 'codice' ? (cod ? ': ' + cod + '.' : '.') : '')];
      if (mod) righe.push((p === 'nuova' ? 'Adesso ho questa: ' : 'Marca e modello: ') + mod + '.');
      if (guasto && fatti.controlli.length) righe.push('Ho già guardato ' + elenco(fatti.controlli.map(function (c) { return NOMI[c]; })) + '.');
      if (p !== 'nuova' && fatti.bar !== null) righe.push('Il manometro segna ' + virgola(fatti.bar) + ' bar.');
      if (nota) righe.push(nota.charAt(0).toUpperCase() + nota.slice(1) + (/[.!?…]$/.test(nota) ? '' : '.'));
      if (com) righe.push('Comune: ' + com + '.');
      if (QUANDO[scelto('quando')]) righe.push(QUANDO[scelto('quando')]);
      if (righe.length > 1) righe.push('Grazie!');
      var testo = righe.join('\n');
      if (anteprima.textContent !== testo) anteprima.textContent = testo;
      link.href = 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(testo);

      campoCodice.hidden = p !== 'codice';
      if (parete.getAttribute('data-stato') !== p) parete.setAttribute('data-stato', p);
      var scritta = p === 'codice' && cod ? cod.slice(0, 6) : DISPLAY[p];
      if (display.textContent !== scritta) display.textContent = scritta;
    }

    aggiorna = componi;
    box.addEventListener('input', componi);
    box.addEventListener('change', componi);
    componi();

    // "Descrivi il guasto", "Chiedi un controllo", "Chiedi una caldaia nuova": preparano la scelta
    $$('[data-scegli]').forEach(function (a) {
      a.addEventListener('click', function () {
        var r = $('input[name="problema"][value="' + a.getAttribute('data-scegli') + '"]', box);
        if (r) { r.checked = true; componi(); }
      });
    });
  }

  /* ---------- menu del telefono ---------- */
  function initMenu() {
    var dlg = $('#menu');
    var apri = $('[data-menu-open]');
    if (!dlg || !apri) return;
    if (typeof dlg.showModal !== 'function') {
      apri.addEventListener('click', function () { location.hash = '#indirizzo'; });
      return;
    }
    apri.addEventListener('click', function () {
      dlg.showModal();
      apri.setAttribute('aria-expanded', 'true');
    });
    dlg.addEventListener('close', function () { apri.setAttribute('aria-expanded', 'false'); });
    $('[data-menu-close]', dlg).addEventListener('click', function () { dlg.close(); });
    $$('a[href^="#"]', dlg).forEach(function (a) {
      a.addEventListener('click', function () { dlg.close(); });
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth >= 1000 && dlg.open) dlg.close();
    });
  }

  /* ---------- testata: il filo in basso si scalda scorrendo ---------- */
  function initTestata() {
    var t = $('[data-testata]');
    if (!t) return;
    var attesa = false;
    function controlla() {
      var y = window.scrollY, tutto = document.documentElement.scrollHeight - window.innerHeight;
      t.classList.toggle('is-mossa', y > 70);
      t.style.setProperty('--corsa', tutto > 0 ? limita(y / tutto, 0, 1).toFixed(4) : '0');
      attesa = false;
    }
    window.addEventListener('scroll', function () {
      if (!attesa) { attesa = true; window.requestAnimationFrame(controlla); }
    }, { passive: true });
    window.addEventListener('resize', controlla);
    controlla();
  }

  /* ---------- le animazioni girano solo quando si vedono ---------- */
  function initVista() {
    var tutti = $$('[data-termo], [data-parete]');
    if (!('IntersectionObserver' in window)) { tutti.forEach(function (x) { x.classList.add('in-vista'); }); return; }
    var io = new IntersectionObserver(function (voci) {
      voci.forEach(function (v) { v.target.classList.toggle('in-vista', v.isIntersecting); });
    });
    tutti.forEach(function (x) { io.observe(x); });
  }

  function init() {
    var anno = $('[data-year]'); if (anno) anno.textContent = String(new Date().getFullYear());
    initVista();
    initTermostato();
    initCompositore();
    initControlli();
    initPressione();
    initMenu();
    initTestata();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
