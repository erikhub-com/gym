// Rechenfunktionen (ohne Oberfläche, damit testbar)
(function (root) {
  'use strict';
  function round2(n) { return Math.round(n * 100) / 100; }
  // "7,5" oder "7:30"
  function toHours(t) {
    t = String(t).trim();
    var m = t.match(/^(\d{1,2}):([0-5]\d)$/), n;
    if (m) n = +m[1] + m[2] / 60;
    else if (/^(\d{1,2}([.,]\d*)?|[.,]\d+)$/.test(t)) n = parseFloat(t.replace(',', '.'));
    else return null;
    return n > 0 && n <= 24 ? n : null;
  }
  // Geldbetrag; leer = 0, ungültig = null
  function toMoney(t) {
    t = String(t).trim();
    if (t === '') return 0;
    return /^\d{1,5}([.,]\d{0,2})?$/.test(t) ? parseFloat(t.replace(',', '.')) : null;
  }
  // Stunden aus Von/Bis/Pause; Ende vor Beginn = über Mitternacht
  function span(from, to, brk) {
    var re = /^([01]\d|2[0-3]):([0-5]\d)$/, a = re.exec(from), b = re.exec(to);
    if (!a || !b) return null;
    var min = (+b[1] * 60 + +b[2]) - (+a[1] * 60 + +a[2]);
    if (min < 0) min += 1440;
    min -= brk || 0;
    return min > 0 ? min / 60 : null;
  }
  function rateOf(e, std) { return e.rate != null ? e.rate : std; }
  function pay(e, std) { return round2(e.h * rateOf(e, std)); }
  function total(e, std) { return round2(pay(e, std) + e.tip); }
  // Lohn für einen noch nicht gespeicherten Tag: der zuletzt davor gespeicherte gilt weiter
  function rateFor(days, day, std) {
    var ks = Object.keys(days).filter(function (k) { return days[k].rate != null; }).sort();
    var before = ks.filter(function (k) { return k < day; });
    if (before.length) return days[before[before.length - 1]].rate;
    if (std) return std;
    return ks.length ? days[ks[0]].rate : 0;
  }
  var L = { rateFor: rateFor, round2: round2, toHours: toHours, toMoney: toMoney, span: span, rateOf: rateOf, pay: pay, total: total };
  if (typeof module !== 'undefined') module.exports = L; else root.L = L;
})(this);
