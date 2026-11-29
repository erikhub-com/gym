(function () {
'use strict';
var KEY = 'dschungel-zeit-v1';
var $ = function (i) { return document.getElementById(i); };
function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function parse(s) { var p = s.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
function num(n) { return String(L.round2(n)).replace('.', ','); }
function hrs(n) { return L.round2(n).toLocaleString('de-DE') + ' h'; }
function eur(n) { return n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' }); }
function nice(s) { return parse(s).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }); }
function monday(s) { var d = parse(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); }

var state = { rate: 0, days: {}, extra: [] }, broken = false, editId = null;
var tab = 'tag', day = iso(new Date()), month = day.slice(0, 7);

// Prüft gespeicherte oder importierte Daten
function clean(s) {
  if (!s || typeof s !== 'object' || !s.days || typeof s.days !== 'object') throw new Error('Format');
  var out = { rate: s.rate >= 0 ? +s.rate : 0, days: {}, extra: [] };
  (s.extra || []).forEach(function (x) {
    if (!x || !x.id || !/^\d{4}-\d\d-\d\d$/.test(x.date) || !(x.amt > 0)) throw new Error('Format');
    out.extra.push({ id: String(x.id), date: x.date, amt: +x.amt, n: String(x.n || '') });
  });
  Object.keys(s.days).forEach(function (k) {
    var e = s.days[k];
    if (!/^\d{4}-\d\d-\d\d$/.test(k) || !e || !(e.h >= 0 && e.h <= 24) || !(e.tip >= 0)) throw new Error('Format');
    out.days[k] = { h: +e.h, tip: +e.tip, rate: e.rate == null ? null : (+e.rate || 0), from: String(e.from || ''), to: String(e.to || ''), brk: +e.brk || 0, n: String(e.n || '') };
  });
  return out;
}
try { var raw = localStorage.getItem(KEY); if (raw) state = clean(JSON.parse(raw)); } catch (e) { broken = true; }

function commit(next, msg) {
  if (broken) { toast('Speicher nicht lesbar, es wird nichts überschrieben'); return false; }
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) { toast('Nicht gespeichert'); return false; }
  state = next; render(); toast(msg); return true;
}
function copy() { return JSON.parse(JSON.stringify(state)); }
function blank() { return { h: 0, tip: 0, rate: null, from: '', to: '', brk: 0, n: '' }; }
function putDay(k, e, msg) {
  var s = copy();
  if (e && (e.h > 0 || e.tip > 0 || e.n)) s.days[k] = e; else delete s.days[k];
  month = k.slice(0, 7);
  return commit(s, msg);
}

function keys(f) { return Object.keys(state.days).filter(f || function () { return true; }).sort(); }
function sums(list) {
  return list.reduce(function (a, k) {
    var e = state.days[k];
    a.h += e.h; a.pay += L.pay(e, state.rate); a.tip += e.tip; a.total += L.total(e, state.rate);
    if (e.h > 0) a.work++;
    return a;
  }, { h: 0, pay: 0, tip: 0, total: 0, work: 0 });
}

function extras(f) { return state.extra.filter(function (x) { return !f || f(x.date); }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }); }
// Arbeit (Lohn + Trinkgeld) plus Zusatzverdienst für einen Zeitraum
function period(f) {
  var s = sums(keys(f));
  s.extra = extras(f).reduce(function (a, x) { return a + x.amt; }, 0);
  s.all = L.round2(s.total + s.extra);
  return s;
}

function toast(t) { var e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { e.hidden = true; }, 2500); }
function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function html(cls, h) { var e = el('div', cls); e.innerHTML = h; return e; }

function entryList(list) {
  var c = el('div', 'card');
  if (!list.length) { c.appendChild(el('div', 'empty', 'Noch keine Einträge.')); return c; }
  list.forEach(function (k) {
    var e = state.days[k], b = el('button', 'item'), l = el('span', null, nice(k)), info = [];
      if (e.from && e.to) info.push(e.from + '–' + e.to + (e.brk ? ' (' + e.brk + ' min Pause)' : ''));
      if (e.h) info.push(hrs(e.h));
      if (e.tip) info.push('Trinkgeld ' + eur(e.tip));
      if (e.n) info.push(e.n);
    if (info.length) l.appendChild(el('span', 'muted', info.join(' · ')));
    b.appendChild(l);
    b.appendChild(el('b', null, eur(L.total(e, state.rate))));
    b.onclick = function () { day = k; show('tag'); window.scrollTo(0, 0); };
    c.appendChild(b);
  });
  return c;
}

var DATEROW = '<div class="row"><button class="small" id="prev" aria-label="Tag zurück">‹</button><input type="date" id="date" aria-label="Datum"><button class="small" id="next" aria-label="Tag vor">›</button></div>';
function bindDate() {
  $('date').value = day;
  $('date').onchange = function () { if (this.value) { day = this.value; render(); } };
  function step(n) { var d = parse(day); d.setDate(d.getDate() + n); day = iso(d); render(); }
  $('prev').onclick = function () { step(-1); };
  $('next').onclick = function () { step(1); };
}

function viewDay(v) {
  var cur = state.days[day], e = cur || blank();
  var f = html('card', DATEROW +
    '<div class="grid3"><div><label class="f" for="from">Von</label><input type="time" id="from"></div><div><label class="f" for="to">Bis</label><input type="time" id="to"></div><div><label class="f" for="brk">Pause (min)</label><input id="brk" inputmode="numeric" placeholder="0" autocomplete="off"></div></div>' +
    '<label class="f" for="hrs" id="hlabel"></label><input id="hrs" placeholder="0" autocomplete="off">' +
    '<label class="f" for="rate">Stundenlohn (€) – gilt auch für die folgenden neuen Tage</label><input id="rate" inputmode="decimal" placeholder="0" autocomplete="off">' +
    '<label class="f" for="tip">Trinkgeld (€)</label><input id="tip" inputmode="decimal" placeholder="0" autocomplete="off"><div class="quick four"></div>' +
    '<label class="f" for="note">Notiz (optional)</label><input id="note" maxlength="200" autocomplete="off">' +
    '<div class="money"><span class="muted">Verdienst des Tages</span><b id="mtotal"></b><span class="muted" id="mparts"></span></div>' +
    '<button class="btn" id="save">Speichern</button><button class="btn dng" id="del">Tag löschen</button>');
  v.appendChild(f);
  bindDate();
  $('from').value = e.from; $('to').value = e.to; $('brk').value = e.brk || '';
  $('hrs').value = e.h ? num(e.h) : '';
  var r = cur ? L.rateOf(e, state.rate) : L.rateFor(state.days, day, state.rate);
  $('rate').value = r ? num(r) : '';
  $('tip').value = e.tip ? num(e.tip) : '';
  $('note').value = e.n;
  [1, 2, 5, 10].forEach(function (a) {
    var b = el('button', 'small', '+' + a + ' €');
    b.onclick = function () { var c = L.toMoney($('tip').value); if (c !== null) { $('tip').value = num(c + a); update(); } };
    f.querySelector('.quick').appendChild(b);
  });
  $('del').hidden = !cur;

  function read() {
    var from = $('from').value, to = $('to').value, bt = $('brk').value.trim();
    var brk = /^\d{0,4}$/.test(bt) ? +bt : null;
    var timed = !!(from || to), h;
    if (timed) h = brk === null ? null : L.span(from, to, brk);
    else h = $('hrs').value.trim() === '' ? 0 : L.toHours($('hrs').value);
    return { from: from, to: to, brk: brk, timed: timed, h: h, rate: L.toMoney($('rate').value), noRate: $('rate').value.trim() === '', tip: L.toMoney($('tip').value) };
  }
  function update() {
    var x = read();
    $('hrs').readOnly = x.timed;
    $('hlabel').textContent = x.timed ? 'Stunden (aus Von/Bis berechnet)' : 'Stunden (oder oben Von/Bis eintragen)';
    if (x.timed) $('hrs').value = x.h ? num(x.h) : '';
    var t = { h: x.h || 0, tip: x.tip || 0, rate: x.rate === null || x.noRate ? 0 : x.rate };
    $('mtotal').textContent = eur(L.total(t, state.rate));
    $('mparts').textContent = 'Lohn ' + eur(L.pay(t, state.rate)) + ' + Trinkgeld ' + eur(t.tip);
  }
  ['from', 'to', 'brk', 'hrs', 'rate', 'tip'].forEach(function (id) { $(id).oninput = update; $(id).onchange = update; });
  var wasTimed = !!(e.from || e.to);
  ['from', 'to'].forEach(function (id) {
    $(id).addEventListener('input', function () {
      // Von und Bis wieder geleert: berechnete Stunden nicht stehen lassen
      var now = !!($('from').value || $('to').value);
      if (wasTimed && !now) { $('hrs').value = ''; update(); }
      wasTimed = now;
    });
  });
  update();

  $('save').onclick = function () {
    var x = read();
    if (x.timed && !x.h) { toast('Bitte Von, Bis und Pause prüfen'); return; }
    if (x.h === null) { toast('Bitte Stunden zwischen 0 und 24 eingeben'); return; }
    if (x.tip === null) { toast('Bitte Trinkgeld prüfen'); return; }
    if (!x.h && !x.tip) { toast('Bitte Zeiten, Stunden oder Trinkgeld eingeben'); return; }
    if (x.rate === null) { toast('Bitte Stundenlohn prüfen'); return; }
    var n = { h: x.h, tip: x.tip, rate: x.noRate ? null : x.rate, from: x.from, to: x.to, brk: x.timed ? x.brk : 0, n: $('note').value.trim() };
    putDay(day, n, x.h && x.noRate && !state.rate ? 'Gespeichert. Stundenlohn fehlt noch' : 'Gespeichert');
  };
  var armed = false;
  $('del').onclick = function () { if (!armed) { armed = true; this.textContent = 'Wirklich löschen? Nochmal tippen'; return; } putDay(day, null, 'Gelöscht'); };

  var wk = monday(day), list = keys(function (k) { return monday(k) === wk; }), s = sums(list);
  v.appendChild(el('h3', null, 'Diese Woche · ' + hrs(s.h) + ' · ' + eur(s.total)));
  v.appendChild(entryList(list));
}

function monthHead(c) {
  var r = el('div', 'row'), p = el('button', 'small', '‹'), n = el('button', 'small', '›');
  var t = el('div', null, parse(month + '-01').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }));
  p.setAttribute('aria-label', 'Monat zurück'); n.setAttribute('aria-label', 'Monat vor');
  t.style.cssText = 'flex:1;text-align:center;font-weight:700';
  function mv(x) { var d = parse(month + '-01'); d.setMonth(d.getMonth() + x); month = iso(d).slice(0, 7); render(); }
  p.onclick = function () { mv(-1); }; n.onclick = function () { mv(1); };
  r.append(p, t, n); c.appendChild(r);
}
function centered(text) { var d = el('div', 'muted', text); d.style.textAlign = 'center'; return d; }
function inMonth(k) { return k.slice(0, 7) === month; }

function extraList(list) {
  var c = el('div', 'card');
  if (!list.length) { c.appendChild(el('div', 'empty', 'Noch kein Zusatzverdienst.')); return c; }
  list.forEach(function (x) {
    var b = el('button', 'item'), l = el('span', null, nice(x.date));
    if (x.n) l.appendChild(el('span', 'muted', x.n));
    b.append(l, el('b', 'tip', eur(x.amt)));
    b.onclick = function () { editId = x.id; day = x.date; month = day.slice(0, 7); show('zusatz'); window.scrollTo(0, 0); };
    c.appendChild(b);
  });
  return c;
}

function viewExtra(v) {
  var cur = state.extra.filter(function (x) { return x.id === editId; })[0];
  if (!cur) editId = null;
  var f = html('card', DATEROW +
    '<label class="f" for="amt">Betrag (€)</label><input id="amt" inputmode="decimal" placeholder="0" autocomplete="off">' +
    '<label class="f" for="xnote">Wofür? (optional)</label><input id="xnote" maxlength="200" autocomplete="off">' +
    '<button class="btn" id="save"></button><button class="btn sec" id="cancel">Abbrechen</button><button class="btn dng" id="del">Eintrag löschen</button>');
  v.appendChild(f);
  bindDate();
  $('amt').value = cur ? num(cur.amt) : '';
  $('xnote').value = cur ? cur.n : '';
  $('save').textContent = cur ? 'Änderung speichern' : 'Hinzufügen';
  $('cancel').hidden = $('del').hidden = !cur;
  // Datumswechsel baut die Ansicht neu auf: Eingaben dabei behalten
  function keep(fn) { return function () { var a = $('amt').value, n = $('xnote').value; fn.apply(this); $('amt').value = a; $('xnote').value = n; }; }
  $('date').onchange = keep($('date').onchange); $('prev').onclick = keep($('prev').onclick); $('next').onclick = keep($('next').onclick);
  $('save').onclick = function () {
    var a = L.toMoney($('amt').value);
    if (!a) { toast('Bitte Betrag eingeben'); return; }
    var s = copy(), item = { id: editId || Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: day, amt: a, n: $('xnote').value.trim() };
    s.extra = s.extra.filter(function (x) { return x.id !== item.id; }).concat(item);
    month = day.slice(0, 7);
    var was = editId; editId = null;
    if (!commit(s, was ? 'Geändert' : 'Hinzugefügt')) editId = was;
  };
  $('cancel').onclick = function () { editId = null; render(); };
  var armed = false;
  $('del').onclick = function () {
    if (!armed) { armed = true; this.textContent = 'Wirklich löschen? Nochmal tippen'; return; }
    var s = copy(), was = editId; s.extra = s.extra.filter(function (x) { return x.id !== was; });
    editId = null;
    if (!commit(s, 'Gelöscht')) editId = was;
  };
  var c = el('div', 'card'); monthHead(c);
  c.appendChild(el('div', 'big', eur(period(inMonth).extra)));
  c.appendChild(centered('Zusatzverdienst im Monat · gesamt ' + eur(period().extra)));
  v.appendChild(c);
  v.appendChild(extraList(extras(inMonth)));
}

function viewSum(v) {
  var list = keys(inMonth), s = period(inMonth);
  var c = el('div', 'card'); monthHead(c);
  c.appendChild(el('div', 'big', eur(s.all)));
  c.appendChild(centered('Lohn ' + eur(s.pay) + ' + Trinkgeld ' + eur(s.tip) + ' + Zusatz ' + eur(s.extra)));
  c.appendChild(centered(hrs(s.h) + ' · ' + s.work + (s.work === 1 ? ' Arbeitstag' : ' Arbeitstage')));
  v.appendChild(c);
  var g = el('div', 'grid2'), now = monday(iso(new Date()));
  [['Diese Woche', period(function (k) { return monday(k) === now; })], ['Gesamt', period()]].forEach(function (x) {
    var q = el('div', 'card'); q.append(el('span', 'muted', x[0]), el('b', null, eur(x[1].all)), el('span', 'muted', hrs(x[1].h))); g.appendChild(q);
  });
  v.appendChild(g);
  v.appendChild(el('h3', null, 'Einträge im Monat'));
  v.appendChild(entryList(list));
  v.appendChild(el('h3', null, 'Zusatzverdienst im Monat'));
  v.appendChild(extraList(extras(inMonth)));
  var b = html('card', '<button class="btn sec" id="exp" style="margin-top:0">Sicherung herunterladen</button><button class="btn sec" id="imp">Sicherung einspielen</button><input type="file" id="file" accept=".json,application/json" hidden>');
  v.appendChild(el('h3', null, 'Datensicherung'));
  v.appendChild(b);
  $('exp').onclick = function () {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
    a.download = 'dschungel-zeit-' + iso(new Date()) + '.json';
    a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  };
  $('imp').onclick = function () { $('file').click(); };
  $('file').onchange = function () {
    var file = this.files[0]; if (!file) return;
    file.text().then(function (t) {
      var inc = clean(JSON.parse(t)), n = copy();
      // zusammenführen: gleiche Tage kommen aus der Sicherung, andere bleiben erhalten
      Object.assign(n.days, inc.days);
      var ids = inc.extra.map(function (x) { return x.id; });
      n.extra = n.extra.filter(function (x) { return ids.indexOf(x.id) < 0; }).concat(inc.extra);
      if (!n.rate) n.rate = inc.rate;
      commit(n, Object.keys(inc.days).length + ' Tage und ' + inc.extra.length + ' Zusatzverdienste eingespielt');
    }).catch(function () { toast('Datei ist keine gültige Sicherung'); });
  };
}

function render() {
  var v = $('view'); v.textContent = '';
  var cm = iso(new Date()).slice(0, 7);
  $('sumtab').textContent = 'Summe · ' + eur(period(function (k) { return k.slice(0, 7) === cm; }).all);
  $('sub').textContent = new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  if (broken) v.appendChild(html('card', 'Die gespeicherten Daten sind nicht lesbar. Es wird nichts überschrieben.'));
  ({ tag: viewDay, zusatz: viewExtra, summe: viewSum })[tab](v);
}
function show(t) { tab = t; document.querySelectorAll('.tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === t); }); render(); }
document.querySelectorAll('.tabs button').forEach(function (b) { b.onclick = function () { editId = null; month = day.slice(0, 7); show(b.dataset.tab); }; });
render();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
})();
