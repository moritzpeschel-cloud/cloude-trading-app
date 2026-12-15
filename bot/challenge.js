// CHALLENGE-SIMULATOR (Prop-Firma): Wie oft hätte der Bot mit seinen echten Regeln die Challenge-Grenzen verletzt?
// Grundlage: die Trades des Rückblicks (backtest.js, echte Kursdaten, nach Kosten) aller gehandelten Märkte, nach Zeit sortiert.
// Für jedes Risiko je Trade wird ab jeder Woche der Historie ein Zeitfenster (Standard 60 Tage) durchgespielt – mit denselben Regeln
// wie live: Gesamtgrenze nachziehend vom Höchststand, Tagesgrenze vom Tagesbeginn, je Trade höchstens ¼ des freien Spielraums (minus Puffer).
// Näherung: Trades werden nacheinander verbucht (gleichzeitig offene Trades und Verluste innerhalb eines Trades fließen nicht ein) –
// das echte Risiko ist eher etwas höher. Ergebnis: Verletzungsquote je Risiko-Stufe und eine Empfehlung.
'use strict';
const U = require('./util');
const DAY = 864e5;

function window1(trades, from, to, r, o) {
  let eq = 0, peak = 0, dKey = null, dStart = 0, n = 0, fail = null;
  for (const t of trades) { if (t.t < from) continue; if (t.t >= to) break;
    const k = o.dayKey(t.t); if (k !== dKey) { dKey = k; dStart = eq; }
    const room = eq - (peak - o.maxL), free = Math.max(0, room - o.maxL * .1), dayFree = Math.max(0, eq - (dStart - o.dayL) - o.dayL * .1);
    const risk = Math.min(r, o.share * free, dayFree); if (risk < o.minRisk) continue;   // Bot würde den Trade auslassen (zu klein)
    eq += t.R * risk; n++; peak = Math.max(peak, eq);
    if (eq <= peak - o.maxL) { fail = 'Gesamtgrenze'; break; }
    if (eq <= dStart - o.dayL) { fail = 'Tagesgrenze'; break; } }
  return { eq, n, fail };
}

function run(trades, opt = {}) {
  const o = { maxL: 600, dayL: 300, share: .25, minRisk: 5, windowD: 60, stepD: 7, levels: [50, 100, 150, 200, 250, 300], maxFail: .1,
    dayKey: t => new Date(t + 2 * 3600e3).toISOString().slice(0, 10), ...opt };
  const tr = trades.filter(t => isFinite(t.R) && isFinite(t.t)).sort((a, b) => a.t - b.t);
  if (tr.length < 30) return { ok: false, note: `zu wenig Trades im Rückblick (${tr.length})` };
  const first = tr[0].t, last = tr[tr.length - 1].t, W = o.windowD * DAY;
  if (last - first < W + 4 * 7 * DAY) return { ok: false, note: 'Historie zu kurz für die Simulation' };
  const rows = o.levels.map(r => { const res = [];
    for (let s = first; s + W <= last; s += o.stepD * DAY) res.push(window1(tr, s, s + W, r, o));
    const fails = res.filter(x => x.fail), eqs = res.map(x => x.eq).sort((a, b) => a - b);
    return { risk: r, windows: res.length, failRate: fails.length / res.length, failTotal: fails.filter(x => x.fail === 'Gesamtgrenze').length / res.length,
      failDay: fails.filter(x => x.fail === 'Tagesgrenze').length / res.length, median: U.round(eqs[Math.floor(eqs.length / 2)], 0),
      p10: U.round(eqs[Math.floor(eqs.length * .1)], 0), trades: U.round(U.mean(res.map(x => x.n)), 1) }; });
  const okRows = rows.filter(x => x.failRate <= o.maxFail), best = okRows.length ? okRows.reduce((a, b) => b.median > a.median ? b : a) : null;
  return { ok: true, rows, best: best ? best.risk : null, trades: tr.length, from: first, to: last, windowD: o.windowD, maxFail: o.maxFail };
}
module.exports = { run };
