// Selbsttest Trader-Skill (offline, Simulator): node test_skill.js
'use strict';
const os = require('os'), path = require('path'), fs = require('fs'), assert = require('assert');
process.env.DATA_SOURCE = 'sim'; process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-skill-')); delete process.env.ANTHROPIC_API_KEY;
const U = require('./bot/util'), T = require('./bot/ta'), MC = require('./bot/montecarlo'), B = require('./bot/broker'), N = require('./bot/news'), E = require('./bot/engine'), M = require('./bot/market');
(async () => {
  // Indikatoren gegen Handrechnung
  assert.deepEqual(T.sma([1, 2, 3, 4], 2).slice(1), [1.5, 2.5, 3.5]);
  const r = T.rsi(Array.from({ length: 30 }, (_, i) => i)); assert.ok(r[29] > 99, 'RSI nur steigend ~100');
  // Monte-Carlo: symmetrisches Ziel/Grenze ohne Drift -> ~50/50, deterministisch bei gleichem Seed
  const bars = []; let p = 100; const rr = U.rng(7); for (let i = 0; i < 700; i++) { const o = p; p *= Math.exp(U.gauss(rr) * .004); bars.push({ t: i, o, h: Math.max(o, p) * 1.001, l: Math.min(o, p) * .999, c: p }); }
  const a = MC.run({ bars, entry: p, stop: p * .98, target: p * 1.02, dir: 1, horizon: 400, n: 4000, seed: 3 }), b = MC.run({ bars, entry: p, stop: p * .98, target: p * 1.02, dir: 1, horizon: 400, n: 4000, seed: 3 });
  assert.equal(a.pTarget, b.pTarget); assert.ok(Math.abs(a.pTarget - a.pStop) < .08, `symmetrisch ${a.pTarget} vs ${a.pStop}`); assert.ok(Math.abs(a.pTarget + a.pStop + a.pNone - 1) < 1e-9);
  // News-Stimmung
  assert.ok(N.score('Apple beats estimates, stock surges', 'AAPL') > 0); assert.ok(N.score('Tesla shares plunge after recall', 'TSLA') < 0);
  assert.equal(N.parseRss('<rss><item><title><![CDATA[A &amp; B]]></title><link>https://x.y/z</link><pubDate>Mon, 16 Nov 2026 10:00:00 GMT</pubDate></item></rss>')[0].title, 'A & B');
  // Engine: echter Zyklus mit Simulator
  const sent = []; E.start({ notify: e => sent.push(e) }); E.stop(); while (!E._S.last) await new Promise(r => setTimeout(r, 50));
  let s = E.snapshot(); assert.equal(s.meta.length, 11, '11 Helfer'); for (const [k] of s.meta) assert.ok(s.helpers[k], 'Bericht von ' + k);
  assert.equal(s.data.source, 'sim'); assert.ok(s.scanner.length >= 10); assert.ok(s.focus && s.focus.tm.mc.n === 10000, '10.000 Durchläufe');
  // Handelsweg erzwingen: BTCUSD (24/7) mit Signal, lockere Schwellen -> Trade wird eröffnet
  E.setConfig({ minEV: -0.2, minScore: 0.4 }); const m = E._S.markets.BTCUSD, bar = m.h1[m.h1.length - 2].t;
  outer: for (const sym of ['BTCUSD', 'ETHUSD']) for (const dir of [1, -1]) for (const setup of ['Trend-Rücksetzer', 'Rückkehr zur Mitte']) {
    const mm = E._S.markets[sym]; E._S.inject = [{ sym, bar: mm.h1[mm.h1.length - 2].t + dir + setup.length, sig: { dir, setup, q: .8 } }]; await E.cycle(); if (B.acc().pos.length || B.acc().orders.length) break outer; }
  const acc = B.acc(); s = E.snapshot(); const j = s.journal[0];
  assert.ok(j, 'Journal-Eintrag'); console.log('  Entscheidung:', j.text);
  if (acc.pos.length) {
    const pos = acc.pos[0]; assert.ok(sent.some(e => e.kind === 'open'), 'Push bei Eröffnung'); assert.ok(pos.sl !== pos.entry && pos.tp !== pos.entry);
    const limR = s.cfg.riskMode === 'eur' ? B.ccyToEur(s.cfg.riskEur, s.cfg.riskCcy) : s.acc.equity * s.cfg.riskPct / 100; assert.ok(Math.abs(pos.riskEur) <= limR * 1.05, 'Risiko ≤ Limit');
    const ev = B.tick({ [pos.sym]: pos.tp + pos.dir * Math.abs(pos.tp - pos.entry) }); assert.equal(ev[0].type, 'close'); assert.equal(ev[0].h.reason, 'Ziel erreicht'); assert.ok(ev[0].h.pnl > 0, 'Gewinn am Ziel');
  } else assert.ok(/nicht gehandelt|Limit/.test(j.text) || acc.orders.length, 'begründet');
  // Broker direkt: Grenze + Kosten
  const q = B.open({ sym: 'EURUSD', dir: 1, lots: 1, sl: 1.07, tp: 1.1, mid: 1.08, by: 'Test' }); const c = B.tick({ EURUSD: 1.0695 })[0];
  assert.equal(c.h.reason, 'Grenze (Stop)'); assert.ok(c.h.pnl < 0 && c.h.pnl > -1100, 'Verlust ≈ 1 Lot × 100 Pips in EUR'); assert.ok(q.id);
  // Risiko-Veto bei Not-Aus
  E.setConfig({ kill: true }); E._S.inject = [{ sym: 'ETHUSD', bar: 1, sig: { dir: 1, setup: 'Ausbruch', q: .9 } }]; const n0 = B.acc().pos.length; await E.cycle();
  assert.equal(B.acc().pos.length, n0, 'Not-Aus verhindert Trades'); assert.equal(E.snapshot().helpers.risiko.s, 'veto');
  // Konfig-Grenzen
  assert.equal(E.setConfig({ riskPct: 99 }).riskPct, 3, 'Risiko gedeckelt');
  // Alarm
  const px = E._S.markets.XAUUSD.price, al = E.addAlarm({ sym: 'XAUUSD', price: px * 1.01 }); assert.equal(al.dir, 1);
  await E._alarms({ XAUUSD: px * 1.005 }, 10000); assert.ok(!E.snapshot().alarmLog.some(x => x.id === 'al:' + al.id), 'noch nicht');
  await E._alarms({ XAUUSD: px * 1.02 }, 10000); assert.ok(E.snapshot().alarmLog.some(x => x.id === 'al:' + al.id), 'Kurs-Alarm ausgelöst');
  // MT5 gewählt, Brücke nie da -> nach 10 Min. zurück auf Paper
  E.setConfig({ kill: false, broker: 'mt5' }); assert.equal(E.cfg().broker, 'mt5'); E._S.mt5Since = Date.now() - 11 * 60e3; await E.cycle();
  assert.equal(E.cfg().broker, 'paper', 'Rückfall auf Paper'); assert.ok(E.snapshot().journal.some(j => /Paper-Konto weiter/.test(j.text)));
  // Playbook: Devisen/Aktien nur beobachten, Trend-Trailing zieht nach
  const SG = require('./bot/strategy'); assert.equal(SG.playOf('EURUSD'), null); assert.equal(SG.playOf('XAUUSD'), 'trend'); assert.equal(SG.playOf('US500'), 'rsi2');
  assert.equal(SG.signal('EURUSD', E._S.markets.EURUSD), null, 'kein Handel ohne bewährte Strategie');
  const H2 = require('./bot/helpers'), mx = E._S.markets.ETHUSD, px0 = mx.h1[mx.h1.length - 30].c;
  const fake = { sym: 'ETHUSD', dir: 1, entry: px0, sl: px0 * .5, sl0: px0 * .5, open: mx.h1[mx.h1.length - 30].t };
  const acts = H2.manage([fake], E._S.markets, E._S.analysts, E.cfg(), Date.now()); assert.ok(fake.sl > px0 * .5, 'Trailing-Stop nachgezogen'); assert.ok(acts.length >= 1);
  // halbes Risiko für RSI-2, Verlust-Bremse
  const ctxB = { cfg: E.cfg(), eq: 10000 }, plB = { risk: 50, entry: 6000 }, tmB = { bt: { winrate: .6, avgW: 1, avgL: 1 } };
  const bT = H2.budget('XAUUSD', { risk: 20, entry: 2700 }, tmB, ctxB), bR = H2.budget('US500', plB, tmB, ctxB); assert.equal(bT.mul, 1); assert.equal(bR.mul, .5, 'RSI-2 mit halbem Risiko');
  const bD = H2.budget('US500', plB, tmB, { ...ctxB, ddMul: .5 }); assert.equal(bD.mul, .25, 'Verlust-Bremse halbiert');
  const rk = H2.risiko('XAUUSD', { dir: 1, tf: '1h' }, { risk: 20 }, { adj: { evR: .3 }, edge: .3, bt: { n: 30 } }, { bias: .5 }, {}, { cfg: E.cfg(), acc: { dayStart: { eq: 10000 }, orders: [] }, eq: 10000, positions: [], open: true, dd: .22 });
  assert.ok(!rk.ok && rk.checks.some(c => c.name === 'Verlust-Bremse' && !c.ok), 'ab 20 % Rückgang Pause');
  assert.ok(E.snapshot().perf && E.snapshot().perf.status, 'Leistungs-Check im Snapshot');
  // Euro-Limits (5 €/Trade, 10 €/Tag, max. 3 Trades) – wie trader-budget/trader-risk
  const C0 = E.cfg(); assert.equal(C0.riskMode, 'eur'); assert.equal(C0.riskCcy, 'USD'); assert.equal(C0.riskEur, 200); assert.equal(C0.maxDailyLossEur, 200); assert.equal(C0.maxTradesDay, 10);
  // Prop-Firma: 200 $ je Trade, 200 $ je Tag
  { const PB2 = v => B.ccyToEur(v, 'USD'), tm0 = { bt: { winrate: .3, avgW: 3, avgL: 1 } }, cx = { cfg: C0, eq: 100000 }, lim = B.ccyToEur(200, 'USD');
    const g = H2.budget('XAUUSD', { risk: 37, entry: 3757 }, tm0, cx); assert.ok(g.ok && g.riskEur <= lim + 1e-6, 'Gold mit 200 $ handelbar, nie mehr als 200 $');
    const bP = { cfg: C0, acc: { dayStart: { eq: 1e5 }, orders: [] }, eq: 1e5, positions: [], open: true, dd: 0 }, aP = ['ETHUSD', { dir: 1, tf: '1h' }, { risk: 32 }, { adj: { evR: .3 }, edge: .3, bt: { n: 30 } }, { bias: .5 }, {}];
    const ck = (own, nr) => H2.risiko(...aP, { ...bP, own: { realizedLoss: 0, openRisk: 0, entriesToday: 0, symsToday: [], ...own }, newRisk: nr });
    assert.ok(ck({}, g.riskEur).ok, 'erster 200-$-Trade erlaubt');
    const r2 = ck({ openRisk: g.riskEur }, g.riskEur); assert.ok(!r2.ok && /200 \$/.test(JSON.stringify(r2)), '2. voller Trade sprengt 200 $ Tageslimit');
    assert.ok(!ck({ realizedLoss: PB2(150) }, PB2(60)).ok, '150 $ Verlust + 60 $ > 200 $ → Stopp');
    assert.ok(!ck({ realizedLoss: PB2(200) }, PB2(5)).ok, 'nach einem vollen Verlust (200 $) ist der Tag vorbei');
    assert.ok(ck({ realizedLoss: PB2(100) }, PB2(99)).ok, '100 $ Verlust + 99 $ ≤ 200 $ → erlaubt');
    const rG = ck({ used24: PB2(160), gbk24: PB2(160), open24: 0 }, PB2(60)); assert.ok(!rG.ok && /24-h/.test(JSON.stringify(rG)), '160 $ zurückgegebener Buchgewinn + 60 $ > 200 $ → Stopp, auch ohne gebuchten Verlust');
    assert.ok(ck({ used24: PB2(100), gbk24: PB2(100), open24: 0 }, PB2(90)).ok, '100 $ Rückgabe + 90 $ ≤ 200 $ → erlaubt'); }
  { const ob = E._ownBook(); assert.ok(ob.used24 >= 0 && ob.gbk24 >= 0 && ob.open24 >= 0, '24-h-Buchführung liefert Werte'); assert.ok(E._eq24().length >= 1, 'Bilanz-Verlauf wird aufgezeichnet'); }
  const C = { ...C0, riskCcy: 'EUR', riskEur: 5, maxDailyLossEur: 10 };
  const ctxE = { cfg: C, eq: 100000 }, tmE = { bt: { winrate: .3, avgW: 3, avgL: 1 } };
  const bGold = H2.budget('XAUUSD', { risk: 37, entry: 3757 }, tmE, ctxE); assert.ok(!bGold.ok, 'Gold bei 5 € nicht handelbar (Min-Lot zu groß)'); assert.match(bGold.t, /kleinste Größe/);
  const bSpx = H2.budget('US500', { risk: 335, entry: 6910 }, tmE, ctxE); assert.ok(bSpx.ok && bSpx.riskEur <= 5 && bSpx.lots >= .01, 'S&P 500 mit 5 € handelbar');
  const bEth = H2.budget('ETHUSD', { risk: 32, entry: 1766 }, tmE, ctxE); assert.ok(bEth.ok && bEth.riskEur <= 5 && bEth.riskEur > 4, 'ETH nutzt die 5 € fast voll, nie mehr');
  assert.ok(H2.budget('ETHUSD', { risk: 32, entry: 1766 }, tmE, { ...ctxE, eq: 10000 }).riskEur <= 5, 'unabhängig von der Kontogröße');
  const base = { cfg: C, acc: { dayStart: { eq: 1e5 }, orders: [] }, eq: 1e5, positions: [], open: true, dd: 0 }, okArgs = ['ETHUSD', { dir: 1, tf: '1h' }, { risk: 32 }, { adj: { evR: .3 }, edge: .3, bt: { n: 30 } }, { bias: .5 }, {}];
  const chk = (own, newRisk) => H2.risiko(...okArgs, { ...base, own: { realizedLoss: 0, openRisk: 0, entriesToday: 0, symsToday: [], ...own }, newRisk });
  assert.ok(chk({}, 4.9).ok, 'normaler Fall erlaubt');
  assert.ok(!chk({ realizedLoss: 6 }, 4.9).ok, '6 € Verlust + 4,9 € neues Risiko > 10 € → Stopp');
  assert.ok(!chk({ openRisk: 6 }, 4.9).ok, 'offenes Risiko zählt mit');
  assert.ok(!chk({ entriesToday: 10 }, 1).ok, 'max. 10 Trades je Tag');
  assert.ok(!chk({ symsToday: ['ETHUSD'] }, 1).ok, 'kein 2. Einstieg im selben Markt am selben Tag');
  assert.ok(E.snapshot().own && typeof E.snapshot().own.openRisk === 'number', 'eigene Tagesbilanz im Snapshot');
  // News-Pause: Wirtschaftskalender (Forex-Factory-Format) + Kurssprung
  const N2 = require('./bot/news'), t0 = Date.parse('2026-11-25T13:30:00Z');
  const ev = N2.parseCalendar([{ title: 'Core CPI m/m', country: 'USD', date: '2026-11-25T08:30:00-05:00', impact: 'High' }, { title: 'German Ifo', country: 'EUR', date: '2026-11-25T04:00:00-05:00', impact: 'High' }, { title: 'Crude Oil Inventories', country: 'USD', date: '2026-11-25T10:30:00-05:00', impact: 'Medium' }]);
  assert.equal(ev.length, 1, 'nur hochwichtige USD-Termine'); assert.equal(ev[0].t, t0);
  assert.ok(N2.calendarPause(t0 - 31 * 60e3, ev).paused === false && N2.calendarPause(t0 - 29 * 60e3, ev).paused, '30 Min. vorher Pause');
  assert.ok(N2.calendarPause(t0 + 59 * 60e3, ev).paused && !N2.calendarPause(t0 + 61 * 60e3, ev).paused, 'bis 60 Min. nachher');
  const calP = N2.calendarPause(t0, ev), rkCal = H2.risiko(...okArgs, { ...base, own: { realizedLoss: 0, openRisk: 0, entriesToday: 0, symsToday: [] }, newRisk: 4 }).ok;
  assert.ok(rkCal, 'ohne Termin frei');
  const argsCal = [...okArgs]; argsCal[5] = { cal: calP };
  const rkPause = H2.risiko(...argsCal, { ...base, own: { realizedLoss: 0, openRisk: 0, entriesToday: 0, symsToday: [] }, newRisk: 4 });
  assert.ok(!rkPause.ok && rkPause.checks.some(c => /Wirtschafts-Termine/.test(c.name) && !c.ok), 'Termin → keine neuen Einstiege');
  const rkShock = H2.risiko(...okArgs, { ...base, own: { realizedLoss: 0, openRisk: 0, entriesToday: 0, symsToday: [] }, newRisk: 4, shock: { on: true, atr: 3.4, leftMin: 90 } });
  assert.ok(!rkShock.ok && rkShock.checks.some(c => /Kurssprung/.test(c.name)), 'Kurssprung → Pause');
  // MT5 nach Server-Neustart: Daten aus dem Order-Kommentar, alte Trades still übernehmen
  const MT = require('./bot/mt5'); MT.load();
  const acct = { login: 1, server: 'x', currency: 'EUR', balance: 1e5, equity: 1e5, trade_mode: 'DEMO' };
  const old = { position: 77, sym: 'ETHUSD', dir: 1, volume: .18, entry: 1700, exit: 1680, pnl: -4.2, time_open: 1, time: 2, reason: 'Grenze (Stop)', magic: MT.MAGIC };
  MT.sync({ account: acct, positions: [{ ticket: 88, symbol: 'ETHUSD', sym: 'ETHUSD', type: 0, volume: .18, price_open: 1766, price_current: 1770, sl: 1733.75, tp: 2100, profit: .7, swap: 0, time: 1, magic: MT.MAGIC, comment: 'TST|4.89|32.25' }], orders: [], closed: [old], prices: {} }, {});
  const pp = MT.acc().pos[0]; assert.equal(pp.riskEur, 4.89, 'Risiko aus Kommentar'); assert.equal(pp.by, 'Trend-Rücksetzer'); assert.ok(Math.abs(pp.sl0 - (1766 - 32.25)) < 1e-6, 'Stop-Abstand aus Kommentar');
  assert.equal(MT.tick({}).length, 0, 'alte Trades nach Neustart ohne Push'); assert.equal(MT.acc().hist.length, 1);
  MT.sync({ account: acct, positions: [], orders: [], closed: [old, { ...old, position: 88, time: 3 }], prices: {} }, {});
  const evs = MT.tick({}); assert.equal(evs.length, 1, 'neuer geschlossener Trade meldet sich'); assert.equal(evs[0].h.id, 88);
  // Tages-Routine (07:00): Bericht, Befunde, nur schützende Selbst-Anpassung
  const DY = require('./bot/daily'); DY._reset(); const nowR = Date.parse('2026-11-24T06:30:00Z'), yd = Date.parse('2026-11-23T12:00:00Z');   // 07:30 Berlin
  assert.ok(DY.due(nowR) && !DY.due(Date.parse('2026-11-24T05:30:00Z')), 'fällig erst ab 07:00 Berlin');
  const mk = (n, R, sym = 'ETHUSD', t0 = yd - 40 * 864e5, step = 864e5) => Array.from({ length: n }, (_, k) => ({ sym, R, pnl: R * 5, open: t0 + k * step, close: t0 + k * step + 3600e3 }));
  let rep = DY.build({ hist: [...mk(3, -1, 'BTCUSD', yd - 6 * 3600e3, 3600e3)], journal: [{ kind: 'skip', t: yd, text: 'ETHUSD KAUF (x) – nicht gehandelt: Risiko-Veto: Tageslimit (eigene Trades)' }], expect: { ETHUSD: .2 }, cfg: { riskMode: 'eur', riskEur: 5, maxDailyLossEur: 10 }, scanner: [{ sym: 'XAUUSD', play: 'x', tradeable: false }] }, nowR);
  assert.equal(rep.date, '2026-11-23'); assert.equal(rep.trades.closed, 3); assert.equal(rep.trades.pnl, -15);
  assert.ok(rep.findings.some(f => /Tageslimit/.test(f.text)), 'Tageslimit-Befund'); assert.ok(rep.findings.some(f => /XAUUSD/.test(f.text)), 'nicht handelbare Märkte genannt');
  assert.ok(rep.findings.some(f => /Ausgelassene Signale/.test(f.text)), 'ausgelassene Signale gezählt'); assert.equal(rep.actions.length, 0, 'keine Schutz-Aktion bei 3 Trades');
  assert.ok(!DY.due(nowR), 'nur einmal pro Tag');
  DY._reset(); rep = DY.build({ hist: mk(20, -.3), expect: { ETHUSD: .2 } }, nowR); assert.equal(rep.actions.length, 0, 'leicht schwächer = Zufall, keine Pause');
  DY._reset(); rep = DY.build({ hist: mk(20, -1.2), expect: { ETHUSD: .2 } }, nowR); assert.equal(rep.actions.length, 1, 'deutlich schwächer über 20 Trades → Pause');
  assert.ok(DY.pausedUntil('ETHUSD', nowR) > nowR + 13 * 864e5);
  const rkP = H2.risiko(...okArgs, { ...base, own: { realizedLoss: 0, openRisk: 0, entriesToday: 0, symsToday: [] }, newRisk: 4, autoPause: DY.pausedUntil('ETHUSD', nowR) });
  assert.ok(!rkP.ok && rkP.checks.some(c => /Markt-Pause/.test(c.name)), 'pausierter Markt wird nicht gehandelt');
  DY._reset(); rep = DY.build({ hist: [], journal: [] }, nowR); assert.ok(rep.findings[0].lvl === 'ok', 'ruhiger Tag ohne Befund');
  DY.note('reject', { why: 'retcode 10019: No money' }); DY._reset();
  // MT5-Serverzeit (UTC+2) wird erkannt und umgerechnet
  MT.load(); const tFill = Date.parse('2026-12-08T10:00:00Z'); MT._S().meta['t' + 991] = { open: tFill, sl0Dist: 30, riskEur: 4.5, by: 'Trend-Rücksetzer' };
  MT.sync({ account: acct, positions: [{ ticket: 991, symbol: 'ETHUSD', sym: 'ETHUSD', type: 0, volume: .1, price_open: 1800, price_current: 1801, sl: 1770, tp: 2100, profit: 0, swap: 0, time: tFill / 1000 + 2 * 3600 + 5, magic: MT.MAGIC, comment: 'TST|4.50|30' }], orders: [], closed: [], prices: {} }, {});
  const p991 = MT.acc().pos.find(x => x.id === 991); assert.equal(MT.status().srvOffH, 2, 'Serverzeit-Versatz erkannt'); assert.ok(Math.abs(p991.open - tFill) < 60e3, 'Eröffnungszeit in echter UTC-Zeit');
  // Live-Kerzen: die laufende Stunde gilt NICHT als abgeschlossen
  const nowK = Date.parse('2026-12-08T10:25:00Z'), bk = [{ t: Date.parse('2026-12-08T09:00:00Z'), c: 1 }, { t: Date.parse('2026-12-08T10:00:00Z'), c: 2 }];
  M.markLive(bk, 3600e3, nowK); assert.equal(H2.lastClosed(bk), 0, 'laufende Kerze wird übersprungen');
  M.markLive(bk, 3600e3, Date.parse('2026-12-08T11:00:01Z')); assert.equal(H2.lastClosed(bk), 1, 'nach Stundenende zählt sie');
  // Märkte, die der Broker nicht anbietet, werden nicht als Order geschickt
  MT.sync({ account: acct, positions: [], orders: [], closed: [], prices: { US500: 6900, XAUUSD: 3700 } }, {});
  assert.ok(MT.offered('US500') && !MT.offered('ETHUSD'), 'Broker-Angebot erkannt');
  const rkNo = H2.risiko(...okArgs, { ...base, own: { realizedLoss: 0, openRisk: 0, entriesToday: 0, symsToday: [] }, newRisk: 4, brokerOffers: false });
  assert.ok(!rkNo.ok && rkNo.checks.some(c => /Beim Broker handelbar/.test(c.name)), 'nicht angebotener Markt → keine Order');
  DY._reset(); rep = DY.build({ hist: [], journal: [{ kind: 'skip', t: yd, text: 'ETHUSD VERKAUF (Trend-Rücksetzer, Note 60) – nicht gehandelt: Risiko-Veto: Beim Broker handelbar, Tageslimit (eigene Trades)' }] }, nowR);
  assert.ok(rep.skips['Beim Broker handelbar'] === 1, 'echter Veto-Grund gezählt'); assert.ok(rep.findings.some(f => /nicht anbietet/.test(f.text)), 'verpasste Signale wegen Broker im Bericht');
  // Prop-Limit im MT5-Modus: an MT5 gesendete, noch nicht bestätigte Eröffnungen zählen sofort mit
  // (sonst gingen im selben Zyklus zwei volle Trades durch, z. B. RSI-2 auf S&P 500 und Nasdaq gleichzeitig)
  E.setConfig({ broker: 'mt5' }); Object.assign(MT._S(), { queue: [], positions: [], orders: [], hist: [] });
  const r0 = E._ownBook().openRisk, cq = MT.open({ sym: 'US500', dir: 1, sl: 6850, tp: 7000, mid: 6900, by: 'RSI-2-Rückkehr', riskEur: 4.5 });
  assert.ok(/^c[0-9a-z]+-\d+$/.test(cq.id), 'Befehls-ID eindeutig über Neustarts');
  const obP = E._ownBook(); assert.ok(Math.abs(obP.openRisk - r0 - 4.5) < 1e-9, 'schwebende Order zählt als offenes Risiko');
  assert.ok(obP.symsToday.includes('US500') && obP.entriesToday >= 1, 'schwebende Order zählt als Einstieg heute');
  assert.ok(!chk({ openRisk: obP.openRisk }, 6).ok, 'zweiter voller Trade im selben Zyklus → Tageslimit-Stopp');
  const rkSame = H2.risiko('US500', { dir: 1, tf: '1d' }, { risk: 32 }, { adj: { evR: .3 }, edge: .3, bt: { n: 30 } }, { bias: .5 }, {}, { ...base, positions: [...MT.acc().pend], own: { realizedLoss: 0, openRisk: 0, entriesToday: 0, symsToday: [] }, newRisk: 1 });
  assert.ok(!rkSame.ok && rkSame.checks.some(c => /Nur 1 Trade je Markt/.test(c.name) && !c.ok), 'schwebende Order sperrt denselben Markt');
  MT._S().queue = []; E.setConfig({ broker: 'paper' });
  // Prop-Gesamtlimit (Upcomers 10K: max. 6 % = 600 $, nachziehend): Untergrenze, Puffer, ¼-Regel, Notbremse
  { const C1 = E.cfg(); assert.ok(C1.propOn && C1.propMaxLoss === 600 && C1.propRiskShare === .25, 'Prop-Standard: 600 $, ¼ des Spielraums');
    E._propReset(); const st = E.snapshot().acc, pr = E._prop(st.equity), $ = v => B.ccyToEur(v, 'USD');
    assert.ok(pr.on && Math.abs(pr.floor - (pr.peak - $(600))) < 1e-6, 'Untergrenze = Höchststand − 600 $');
    assert.ok(Math.abs(pr.free - Math.max(0, pr.room - pr.open - .1 * $(600))) < 1e-6 && Math.abs(pr.cap - .25 * pr.free) < 1e-6, 'frei = Abstand − offenes Risiko − Puffer; je Trade ¼ davon');
    const P = (room, open = 0) => { const maxL = $(600), buf = .1 * maxL, free = Math.max(0, room - open - buf); return { on: true, peak: 1e4, floor: 1e4 - maxL, room, open, buf, free, cap: .25 * free, maxL }; };
    const bCap = H2.budget('ETHUSD', { risk: 32, entry: 1766 }, { bt: { winrate: .3, avgW: 3, avgL: 1 } }, { cfg: C1, eq: 1e5, prop: P($(600)) });
    assert.ok(bCap.riskEur <= .25 * ($(600) - $(60)) + 1e-6, 'frisches Konto: höchstens ¼ von 540 $ ≈ 135 $ statt 200 $');
    const bLow = H2.budget('ETHUSD', { risk: 32, entry: 1766 }, { bt: { winrate: .3, avgW: 3, avgL: 1 } }, { cfg: C1, eq: 1e5, prop: P($(300)) });
    assert.ok(bLow.riskEur < bCap.riskEur, 'nach Verlusten automatisch kleineres Risiko');
    const rkP = (prop, nr) => H2.risiko(...okArgs, { ...base, cfg: { ...C0, kill: false }, own: { realizedLoss: 0, openRisk: 0, entriesToday: 0, symsToday: [] }, newRisk: nr, prop });
    assert.ok(rkP(P($(600)), $(100)).ok, 'genug Abstand → erlaubt');
    const rkF = rkP(P($(150), $(80)), $(50)); assert.ok(!rkF.ok && rkF.checks.some(c => c.name === 'Prop-Gesamtlimit' && !c.ok), 'Abstand 150 − offen 80 − Puffer 60 < 50 → Stopp'); }
  // Einstellungen überleben Server-Neustarts: neuere Fassung von der Brücke wird übernommen, ältere nicht
  { const acctR = { login: 5, server: 'x', currency: 'USD', balance: 1e4, equity: 1e4, trade_mode: 'DEMO' }, r0 = E.cfg().riskEur;
    const res = E.mt5Sync({ account: acctR, positions: [], orders: [], closed: [], prices: {}, cfg: { ...E.cfg(), riskEur: 77, kill: true, cfgT: Date.now() + 5000 } });
    assert.equal(E.cfg().riskEur, 77, 'Einstellung von der Brücke wiederhergestellt'); assert.ok(E.cfg().kill, 'Not-Aus überlebt Neustart'); assert.ok(res.cfg && res.cfg.cfgT > 0, 'Server schickt Einstellungen an die Brücke');
    E.mt5Sync({ account: acctR, positions: [], orders: [], closed: [], prices: {}, cfg: { ...E.cfg(), riskEur: 11, cfgT: 1 } }); assert.equal(E.cfg().riskEur, 77, 'ältere Fassung wird ignoriert');
    E.setConfig({ riskEur: r0, kill: false, broker: 'paper' }); }
  // Prop-Tagesgrenze (3 % = 300 $ vom Tagesbeginn): Budget kürzt auf den freien Tages-Spielraum, Risiko stoppt, Tagespause
  { const C1 = E.cfg(), $ = v => B.ccyToEur(v, 'USD'); assert.equal(C1.propDayLoss, 300, 'Tagesgrenze 300 $'); assert.equal(C1.propConsist, 20, 'Konsistenz 20 %');
    const P = room => { const maxL = $(600), buf = .1 * maxL, free = Math.max(0, room - buf); return { on: true, room, open: 0, buf, free, cap: .25 * free, maxL }; };
    const PD = (room, open = 0, paused = false) => ({ on: true, d: 'x', lim: $(300), room, open, buf: $(30), free: Math.max(0, room - open - $(30)), paused });
    const bt = { bt: { winrate: .3, avgW: 3, avgL: 1 } };
    const bD = H2.budget('ETHUSD', { risk: 32, entry: 1766 }, bt, { cfg: C1, eq: 1e5, prop: P($(600)), propDay: PD($(100)) });
    assert.ok(bD.riskEur <= $(70) + 1e-6, 'Budget höchstens freier Tages-Spielraum (100 − 30 Puffer = 70 $): ' + bD.riskEur);
    const rk = (pd, nr) => H2.risiko(...okArgs, { ...base, cfg: { ...C0, kill: false }, own: { realizedLoss: 0, openRisk: 0, entriesToday: 0, symsToday: [] }, newRisk: nr, prop: P($(600)), propDay: pd });
    assert.ok(rk(PD($(300)), $(100)).ok, 'Tag frisch → erlaubt');
    assert.ok(rk(PD($(60)), $(50)).checks.some(c => c.name === 'Prop-Tagesgrenze' && !c.ok), 'nur 30 $ frei → Stopp');
    assert.ok(rk(PD($(300), 0, true), $(10)).checks.some(c => c.name === 'Prop-Tagespause' && !c.ok), 'Tagespause → Stopp');
    // Engine: Tageswert wird gesetzt; Tages-Notbremse schließt alles und pausiert bis morgen
    const eq0 = E.snapshot().acc.equity, pr0 = E._prop(eq0), d0 = E._propDay(eq0, pr0);
    assert.ok(d0.on && Math.abs(d0.floor - (d0.ref - $(300))) < 1e-6, 'Tages-Untergrenze = Tagesbeginn − 300 $');
    E.cfg().propDay.ref = eq0 + $(290); E._S.prop = null; await E.cycle(); const s2 = E.snapshot();
    assert.ok(s2.prop.day && s2.prop.day.paused, 'Tages-Notbremse: Pause gesetzt'); assert.ok(sent.some(x => /^propday:/.test(x.id)), 'Push bei Tages-Notbremse');
    assert.ok(s2.journal.some(j => /Prop-Tagesgrenze/.test(j.text)));
    delete E.cfg().propDay; delete E.cfg().pauseDay; }
  // Konsistenz-Regel: bester Tag ≤ 20 % des Gesamtgewinns; wie viel heute noch dazukommen darf
  { const acc = B.acc(), h0 = acc.hist; const dk = t => U.berlin(t).date, now = Date.now();
    acc.hist = [1, 2, 3, 4].map(i => ({ sym: 'XAUUSD', close: now - i * 864e5, pnl: 100 })).concat([{ sym: 'XAUUSD', close: now - 5 * 864e5, pnl: 200 }]);
    const c = E._consistency(now); assert.equal(c.total, 600); assert.equal(c.best, 200); assert.ok(Math.abs(c.share - 1 / 3) < 1e-9 && !c.ok, 'bester Tag 33 % > 20 % → Verstoß');
    assert.equal(c.maxToday, 150, 'heute höchstens 600 / 4 = 150 $'); acc.hist.push({ sym: 'XAUUSD', close: now - 6 * 864e5, pnl: 400 });
    assert.ok(!E._consistency(now).ok); acc.hist = h0; void dk; }
  // Markt beim Broker zu (10018/10021): kein Spam – 15 Min. Ruhe für das Symbol, keine roten Push-Mitteilungen, kein Schließen-Befehl
  { E.setConfig({ broker: 'mt5' }); const S5 = MT._S(); Object.assign(S5, { queue: [], positions: [], orders: [], hist: [], closedUntil: {}, events: [] });
    const acctR = { login: 5, server: 'x', currency: 'USD', balance: 1e4, equity: 1e4, trade_mode: 'DEMO' };
    S5.queue.push({ id: 'cX', cmd: 'modify', ticket: 9, sym: 'XAUUSD', sl: 1, t: Date.now() }, { id: 'cY', cmd: 'modify', ticket: 8, sym: 'US500', sl: 1, t: Date.now() });
    MT.sync({ account: acctR, positions: [], orders: [], closed: [], prices: {}, results: [{ id: 'cX', ok: false, error: 'retcode 10021: No prices' }, { id: 'cY', ok: false, error: 'retcode 10019: No money' }] });
    assert.ok(MT.closedFor('XAUUSD') && !MT.closedFor('US500'), 'nur 10021 gilt als „Markt zu“');
    const n0 = S5.queue.length; MT.close({ id: 9, sym: 'XAUUSD', upnl: 0 }, 1, 'Zeit'); assert.equal(S5.queue.length, n0, 'kein Schließen-Befehl bei geschlossenem Markt');
    const nPush = sent.length; await E.cycle(); const s3 = E.snapshot(), pushed = sent.slice(nPush);
    assert.ok(!pushed.some(x => /^rej:XAUUSD/.test(x.id)), 'keine Push-Mitteilung für „Markt zu“'); assert.ok(pushed.some(x => /^rej:US500/.test(x.id)), 'echte Ablehnung meldet sich weiter');
    assert.ok(s3.journal.some(j => /XAUUSD: Markt beim Broker gerade geschlossen/.test(j.text)));
    S5.closedUntil = {}; S5.queue = []; E.setConfig({ broker: 'paper' }); }
  // Challenge-Simulator: Verletzungsquote steigt mit dem Risiko; Empfehlung bleibt unter der Grenze
  { const CHs = require('./bot/challenge'), rr = U.rng(11), t0 = Date.UTC(2025, 0, 1), tr = [];
    for (let i = 0; i < 700; i++) tr.push({ t: t0 + i * 864e5 * .9, R: rr() < .32 ? 2.6 : -1 });
    const res = CHs.run(tr); assert.ok(res.ok && res.rows.length === 6, 'Simulator läuft');
    assert.ok(res.rows[0].failRate <= res.rows[5].failRate, 'mehr Risiko → öfter verletzt');
    if (res.best != null) assert.ok(res.rows.find(x => x.risk === res.best).failRate <= .1, 'Empfehlung ≤ 10 % Verletzungen');
    assert.ok(!CHs.run(tr.slice(0, 10)).ok, 'zu wenig Trades → keine Aussage');
    const sim = E._sim(true); assert.ok(sim.ok || sim.note, 'Simulator in der Engine'); assert.equal(E._sim().at, sim.at, 'Ergebnis wird 6 h zwischengespeichert'); }
  // Schutz: im MT5-Modus nie mit simulierten Kursen handeln; RSI-2 nicht mit Broker-Tageskerzen
  { const ctxS = { ...base, cfg: { ...C0, kill: false }, own: { realizedLoss: 0, openRisk: 0, entriesToday: 0, symsToday: [] }, newRisk: 1 };
    assert.ok(H2.risiko(...okArgs, { ...ctxS, mt5: true, src: 'sim' }).checks.some(c => c.name === 'Echte Kursdaten' && !c.ok), 'MT5 + Simulator → Stopp');
    assert.ok(!H2.risiko(...okArgs, { ...ctxS, mt5: false, src: 'sim' }).checks.some(c => c.name === 'Echte Kursdaten'), 'Paper darf mit Simulator üben');
    assert.ok(H2.risiko('US500', { dir: 1, tf: '1d' }, { risk: 32 }, { adj: { evR: .3 }, edge: .3, bt: { n: 30 } }, { bias: .5 }, {}, { ...ctxS, mt5: true, src: 'mt5' }).checks.some(c => c.name === 'Getestete Datenbasis' && !c.ok), 'RSI-2 nicht mit Broker-Tageskerzen');
    // Engine: MT5-Modus mit Simulator-Kursen → offene Position wird NICHT nachgezogen/geschlossen
    E.setConfig({ broker: 'mt5' }); const S6 = MT._S(); Object.assign(S6, { queue: [], orders: [], closedUntil: {}, events: [] });
    const pz = { id: 77, sym: 'XAUUSD', dir: 1, lots: .1, entry: 100, sl: 1, sl0: 1, open: Date.now() - 400 * 3600e3, last: 100, upnl: 0, riskEur: 50, _brokerSl: 1 };
    S6.positions = [pz]; S6.lastSync = Date.now(); S6.account = { login: 5, currency: 'USD', balance: 1e4, equity: 1e4 };
    await E.cycle(); assert.ok(!S6.queue.some(c => c.ticket === 77), 'keine Befehle für Position bei simulierten Kursen: ' + JSON.stringify(S6.queue));
    S6.positions = []; S6.queue = []; E.setConfig({ broker: 'paper' }); }
  // Ersatzquelle Broker-Kerzen: liefert Yahoo nicht, nimmt der Bot die MT5-Kerzen (Stunden: Serverzeit → UTC)
  { const S7 = MT._S(); S7.srvOffH = 2; const now = Date.now(), h0 = Math.floor(now / 3600e3) * 3600e3;
    const h1 = Array.from({ length: 300 }, (_, i) => { const t = (h0 - (299 - i) * 3600e3) / 1000 + 7200; return [t, 100 + i * .1, 100.5 + i * .1, 99.5 + i * .1, 100.2 + i * .1, 5]; });
    const d1 = Array.from({ length: 60 }, (_, i) => [Math.floor((now - (59 - i) * 864e5) / 864e5) * 86400, 100, 101, 99, 100 + i * .1, 50]);
    assert.equal(MT.bars({ XAUUSD: { h1, d1 } }).n, 1); S7.lastPx = { XAUUSD: 130.1 };
    process.env.BROKER_FEED = '1'; const c = await M.load('XAUUSD'); delete process.env.BROKER_FEED;
    assert.equal(c.src, 'mt5', 'Broker-Kerzen genutzt'); assert.equal(c.price, 130.1); assert.equal(c.h1[c.h1.length - 1].t, h0, 'Serverzeit → UTC umgerechnet');
    assert.ok(M.status().broker, 'Status zeigt Broker-Kurse');
    const feedFull = MT.poll().feed; assert.ok(!feedFull.full.includes('XAUUSD'), 'volle Historie nicht erneut angefordert'); }
  console.log('trader-skill: alle Tests bestanden'); process.exit(0);
})().catch(e => { console.error('FEHLER', e); process.exit(1); });
