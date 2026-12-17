// MT5-BROKER (Demo): gleiche Schnittstelle wie broker.js, aber ausgeführt wird über die MT5-Brücke (mt5_bridge/bridge.py),
// die auf dem Rechner mit dem MetaTrader-5-Terminal läuft. Die Brücke holt Befehle ab (GET /api/mt5/poll) und meldet
// Konto, Positionen, Orders, geschlossene Trades und Broker-Kurse zurück (POST /api/mt5/sync) – nur ausgehende Verbindungen.
// Preise: Der Bot rechnet mit seinen Kursdaten (Yahoo); der Broker kann leicht abweichen (z. B. Gold-Future vs. Spot).
// Deshalb gehen Stop/Ziel als ABSTAND zum Einstieg raus und Kursniveaus werden über einen laufenden Versatz je Symbol umgerechnet.
'use strict';
const fs = require('fs'), path = require('path'), U = require('./util'), I = require('./instruments');
const DIR = process.env.DATA_DIR || '/tmp/cloude-skill', FILE = path.join(DIR, 'mt5.json');
const MAGIC = +process.env.MT5_MAGIC || 261118, STALE = 60e3;
let S = null, saveT = null, EURUSD = 1.08, DIAG = {};
const DEF_OFF_H = isFinite(+process.env.MT5_SERVER_UTC_OFFSET_H) && process.env.MT5_SERVER_UTC_OFFSET_H !== '' ? +process.env.MT5_SERVER_UTC_OFFSET_H : 2;
const note = o => { DIAG = { ...DIAG, ...o }; if (o.poll || o.hello) DIAG.authFail = DIAG.authFail && Math.max(o.poll || 0, o.hello || 0) > DIAG.authFail ? null : DIAG.authFail; };
const blank = () => ({ v: 1, seq: 1, meta: {}, hist: [], curve: [], dayStart: null, start: null, queue: [], account: null, positions: [], orders: [], lastSync: 0, offset: {}, events: [], seen: [] });
function load() { if (S) return acc(); try { S = { ...blank(), ...JSON.parse(fs.readFileSync(FILE, 'utf8')), positions: [], orders: [], account: null, lastSync: 0, events: [] }; } catch (_) { S = blank(); } return acc(); }
function save(now) { if (!S) return; syncSl(); const w = () => { try { fs.mkdirSync(DIR, { recursive: true }); const { positions, orders, events, ...keep } = S; fs.writeFileSync(FILE + '.tmp', JSON.stringify(keep)); fs.renameSync(FILE + '.tmp', FILE); } catch (e) { console.warn('mt5 save', e.message); } };
  if (now) return w(); clearTimeout(saveT); saveT = setTimeout(w, 1500); }
const connected = () => !!S && Date.now() - S.lastSync < STALE;
const ccyRate = () => { const c = S.account && S.account.currency; return !c || c === 'EUR' ? 1 : c === 'USD' ? EURUSD : 1; };   // Kontowährung -> EUR
const toAcc = eur => eur * ccyRate(), toEur = v => v / ccyRate();
const off = sym => S.offset[sym] || 0;
// Markt beim Broker zu / keine Kurse (z. B. Wochenende, Feiertag): MT5 lehnt mit 10018/10021 ab. Dann 15 Min. nichts mehr für
// dieses Symbol senden – sonst schickt der Bot jede Minute dieselbe Stop-Änderung und jede Ablehnung wird zur Push-Mitteilung.
const CLOSED_RE = /retcode (10018|10021)\b|market closed|no prices|no quotes|markt geschlossen|kein kurs/i, CLOSED_MS = 15 * 60e3;
const closedFor = sym => !!(S && S.closedUntil && S.closedUntil[sym] > Date.now());
const BOOT = Date.now().toString(36);   // Befehls-IDs eindeutig über Server-Neustarts (Brücke merkt sich erledigte IDs 15 Min.)
const cmd = c => { c.id = 'c' + BOOT + '-' + (S.seq++); c.t = Date.now(); S.queue.push(c); save(); return c; };
// Order-Kommentar trägt Strategie, Risiko (€) und Stop-Abstand – so kennt der Bot seine MT5-Trades auch nach einem Server-Neustart
// (Render Free löscht /tmp). Format: TS<T|R>|<risiko>|<stopabstand>, max. 26 Zeichen.
const CODE = { 'Trend-Rücksetzer': 'T', 'RSI-2-Rückkehr': 'R' }, NAMEOF = { T: 'Trend-Rücksetzer', R: 'RSI-2-Rückkehr' };
const enc = (by, riskEur, sl0Dist) => `TS${CODE[by] || 'X'}|${(+riskEur || 0).toFixed(2)}|${+(+sl0Dist).toPrecision(6)}`.slice(0, 26);
function dec(c) { const m = /^TS([TRX])\|([\d.]+)\|([\d.eE+-]+)/.exec(String(c || '')); return m ? { by: NAMEOF[m[1]] || 'MT5', riskEur: +m[2] || null, sl0Dist: +m[3] || null } : null; }
// ---------- Schnittstelle wie broker.js ----------
function open({ sym, dir, sl, tp, mid, by, plan, meta, riskEur }) {
  const c = cmd({ cmd: 'open', type: 'market', sym, dir, slDist: Math.abs(mid - sl), tpDist: Math.abs(tp - mid), risk: U.round(toAcc(riskEur || 0), 2), magic: MAGIC, comment: enc(by, riskEur, Math.abs(mid - sl)) });
  S.meta[c.id] = { by, meta, sl0Dist: Math.abs(mid - sl), riskEur };
  return { id: c.id, sym, dir, lots: '≈', entry: mid, sl, tp, queued: true };
}
function placeLimit({ sym, dir, limit, sl, tp, by, plan, meta, riskEur, ttl = 6 * 3600e3 }) {
  const c = cmd({ cmd: 'open', type: 'limit', sym, dir, price: limit + off(sym), slDist: Math.abs(limit - sl), tpDist: Math.abs(tp - limit), risk: U.round(toAcc(riskEur || 0), 2), magic: MAGIC, expires: Date.now() + ttl, comment: enc(by, riskEur, Math.abs(limit - sl)) });
  S.meta[c.id] = { by, meta, sl0Dist: Math.abs(limit - sl), riskEur, expires: c.expires };
  return { id: c.id, sym, dir, limit, sl, tp, queued: true };
}
function close(p, mid, reason) {
  if (!closedFor(p.sym) && !S.queue.some(c => c.cmd === 'close' && c.ticket === p.id)) cmd({ cmd: 'close', ticket: p.id, sym: p.sym, reason });
  p.closing = reason;
  return { id: p.id, sym: p.sym, dir: p.dir, lots: p.lots, entry: p.entry, exit: mid, pnl: U.round(p.upnl || 0, 2), R: p.riskEur ? U.round((p.upnl || 0) / p.riskEur, 2) : 0, reason: reason + ' (an MT5 gesendet)', by: p.by };
}
function cancel(o) { if (!S.queue.some(c => c.cmd === 'cancel' && c.order === o.id)) cmd({ cmd: 'cancel', order: o.id, sym: o.sym }); }
// Ausstieg-Helfer verschiebt p.sl -> als SLTP-Änderung an MT5
function syncSl() { for (const p of S.positions) { if (p.closing || closedFor(p.sym)) continue; const want = p.sl + off(p.sym), have = p._brokerSl;
  const tick = (I.get(p.sym) || {}).spread || 0; if (have == null || Math.abs(want - have) > tick * .5) { if (!S.queue.some(c => c.cmd === 'modify' && c.ticket === p.id && Math.abs(c.sl - want) < 1e-9)) { cmd({ cmd: 'modify', ticket: p.id, sym: p.sym, sl: want }); p._brokerSl = want; } } } }
function tick(prices) {
  if (!S) return []; for (const p of S.positions) if (prices[p.sym] != null) p.last = prices[p.sym];
  for (const o of S.orders) if (o.expires && Date.now() > o.expires && !S.queue.some(c => c.cmd === 'cancel' && c.order === o.id)) cmd({ cmd: 'cancel', order: o.id, sym: o.sym });
  const ev = S.events; S.events = []; return ev;
}
function equity() { if (!S.account) return S.curve.length ? S.curve[S.curve.length - 1][1] : 0; return toEur(S.account.equity); }
function mark(prices, t = Date.now()) { const eq = equity(), d = U.berlin(t).date; if (!eq) return eq;
  if (!S.dayStart || S.dayStart.date !== d) S.dayStart = { date: d, eq }; if (S.start == null) S.start = eq;
  const l = S.curve[S.curve.length - 1]; if (!l || t - l[0] > 10 * 60e3) { S.curve.push([t, U.round(eq, 2)]); if (S.curve.length > 3000) S.curve = S.curve.filter((_, i) => i % 2 === 0); save(); } else l[1] = U.round(eq, 2); return eq; }
function stats() { const H = S.hist, w = H.filter(h => h.pnl > 0), l = H.filter(h => h.pnl <= 0), gw = w.reduce((s, h) => s + h.pnl, 0), gl = Math.abs(l.reduce((s, h) => s + h.pnl, 0));
  let pk = S.start || 0, dd = 0; for (const [, e] of S.curve) { pk = Math.max(pk, e); if (pk) dd = Math.max(dd, (pk - e) / pk); } const since = ms => H.filter(h => h.close > Date.now() - ms).reduce((s, h) => s + h.pnl, 0);
  return { n: H.length, wins: w.length, losses: l.length, winrate: H.length ? w.length / H.length : null, pf: gl ? gw / gl : (gw ? 99 : null), avgR: H.length ? U.mean(H.map(h => h.R || 0)) : null,
    best: H.length ? Math.max(...H.map(h => h.pnl)) : null, worst: H.length ? Math.min(...H.map(h => h.pnl)) : null, maxDD: dd, week: U.round(since(7 * 864e5), 2), month: U.round(since(30 * 864e5), 2) }; }
// Gesendete, noch nicht von MT5 bestätigte Eröffnungen: zählen für Risiko-/Tageslimit schon mit (sonst könnten in einem Zyklus zwei volle Trades durchgehen)
const pending = () => S ? S.queue.filter(c => c.cmd === 'open').map(c => { const m = S.meta[c.id] || {}; return { id: c.id, sym: c.sym, dir: c.dir, riskEur: m.riskEur || 0, open: c.t, pending: true }; }) : [];
function acc() { if (!S) return null; const eq = equity();
  return { start: S.start ?? eq, balance: S.account ? toEur(S.account.balance) : eq, pos: S.positions, orders: S.orders, hist: S.hist, curve: S.curve, dayStart: S.dayStart || { date: U.berlin().date, eq }, src: null, mt5: true, pend: pending() }; }
// ---------- Brücke ----------
// ---------- Broker-Kursdaten (Brücke ab 1.5) ----------
// Ersatz-Datenquelle, wenn Yahoo nicht liefert (z. B. HTTP 429): Stunden- und Tageskerzen direkt vom MT5-Terminal.
// Nur im Speicher (nach einem Server-Neustart fordert der Server die volle Historie neu an). Stundenkerzen: Serverzeit → UTC,
// Tageskerzen behalten das Datum des Broker-Tages (00:00 UTC des Datums).
const FEED = {}, FEED_MAX = { h1: 20000, d1: 2000 }, FEED_MIN = 220, FEED_STALE = 10 * 60e3;
function feedPut(sym, tf, rows, now) { const f = FEED[sym] = FEED[sym] || { h1: [], d1: [], t: 0 }, off = (S.srvOffH ?? DEF_OFF_H) * 3600e3;
  const bars = (Array.isArray(rows) ? rows : []).filter(r => Array.isArray(r) && r.length >= 5 && r.slice(0, 5).every(x => isFinite(+x)) && +r[2] >= +r[3] && +r[4] > 0)
    .map(r => ({ t: +r[0] * 1000 - (tf === 'h1' ? off : 0), o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] || 0 })).sort((a, b) => a.t - b.t);
  if (!bars.length) return; const from = bars[0].t; f[tf] = f[tf].filter(b => b.t < from).concat(bars).slice(-FEED_MAX[tf]); f.t = now; }
function feed(sym, now = Date.now()) { const f = FEED[sym]; if (!f || f.h1.length < FEED_MIN || f.d1.length < 30 || now - f.t > FEED_STALE) return null;
  const px = S && S.lastPx && S.lastPx[sym]; return { h1: f.h1.map(b => ({ ...b })), d1: f.d1.map(b => ({ ...b })), price: px || f.h1[f.h1.length - 1].c, src: 'mt5' }; }
function bars(b) { if (!S) load(); const now = Date.now(); let n = 0; for (const [sym, x] of Object.entries(b || {}).slice(0, 3)) if (I.get(sym) && x) { feedPut(sym, 'h1', x.h1, now); feedPut(sym, 'd1', x.d1, now); n++; } return { ok: true, n }; }
const feedStatus = () => Object.fromEntries(Object.entries(FEED).map(([k, f]) => [k, { h1: f.h1.length, d1: f.d1.length, ageS: Math.round((Date.now() - f.t) / 1000) }]));
// Welche Märkte braucht der Server? „full“ = noch keine Historie → Brücke schickt die lange Historie, sonst nur die letzten Kerzen
const feedWant = () => { const w = I.watchlist().filter(x => !S || !S.brokerSyms || S.brokerSyms.includes(x)); return { want: w, full: w.filter(x => !FEED[x] || FEED[x].h1.length < FEED_MIN || FEED[x].d1.length < 30) }; };
function poll() { if (!S) load(); const now = Date.now(); S.queue = S.queue.filter(c => now - c.t < 10 * 60e3); return { cmds: S.queue, magic: MAGIC, watch: I.watchlist(), feed: feedWant() }; }
function sync(b, ourPrices = {}) {
  if (!S) load();
  const now = Date.now(); S.lastSync = now; DIAG.bridgeError = null; DIAG.authFail = null; const a = b.account || {};
  if (a.trade_mode !== 0 && a.trade_mode !== 'DEMO') { S.account = null; S.blocked = 'Kein Demo-Konto – Brücke gesperrt'; return { ok: false, error: S.blocked }; }
  S.blocked = null; S.account = { login: a.login, server: String(a.server || '').slice(0, 60), company: String(a.company || '').slice(0, 60), currency: a.currency || 'EUR', balance: +a.balance || 0, equity: +a.equity || 0, leverage: a.leverage };
  if (ourPrices.EURUSD) EURUSD = ourPrices.EURUSD;
  // Prop-Gesamtlimit (nachziehend): Höchststand des Kontos in Kontowährung. Die Brücke merkt ihn sich auf dem PC (überlebt Server-Neustarts).
  S.peakAcc = Math.max(S.peakAcc || 0, +b.peak || 0, S.account.equity, S.account.balance);
  // Tagesergebnisse des ganzen Kontos (Brücke ab 1.4) – für die Konsistenz-Regel
  if (b.daypnl && typeof b.daypnl === 'object') S.dayPnl = Object.fromEntries(Object.entries(b.daypnl).filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && isFinite(+v)).slice(-120).map(([k, v]) => [k, +v]));
  if (b.bars && typeof b.bars === 'object') for (const [sym, x] of Object.entries(b.bars)) if (I.get(sym) && x) { feedPut(sym, 'h1', x.h1, now); feedPut(sym, 'd1', x.d1, now); }
  S.lastPx = Object.fromEntries(Object.entries(b.prices || {}).filter(([, v]) => +v > 0).map(([k, v]) => [k, +v]));
  if (b.prices && Object.keys(b.prices).length) S.brokerSyms = Object.keys(b.prices).sort();   // Märkte, die der Broker tatsächlich anbietet (Brücke liefert Kurse)
  // Versatz Broker-Kurs vs. Bot-Kurs je Symbol (geglättet)
  for (const [sym, px] of Object.entries(b.prices || {})) { const o = ourPrices[sym]; if (!(px > 0) || !(o > 0)) continue; const d = px - o; if (Math.abs(d) / o > .05) continue; S.offset[sym] = S.offset[sym] == null ? d : S.offset[sym] * .8 + d * .2; }
  // Ergebnisse der Befehle
  for (const r of b.results || []) { const c = S.queue.find(x => x.id === r.id); S.queue = S.queue.filter(x => x.id !== r.id); if (!c) continue;
    if (c.cmd === 'open' && r.ok && r.ticket) { const m = S.meta[c.id] || {}; S.meta['t' + r.ticket] = { ...m, open: now, comment: c.comment }; delete S.meta[c.id]; if (c.type === 'market') S.events.push({ type: 'fill', p: { id: r.ticket, sym: c.sym, dir: c.dir, lots: r.volume, entry: r.price - off(c.sym), sl: r.sl - off(c.sym), tp: r.tp - off(c.sym) } }); }
    else if (!r.ok) { const error = String(r.error || 'Fehler').slice(0, 140), closed = !!r.closed || CLOSED_RE.test(error);
      if (closed) { S.closedUntil = S.closedUntil || {}; S.closedUntil[c.sym] = now + CLOSED_MS; S.queue = S.queue.filter(x => x.sym !== c.sym || x.cmd === 'open'); }
      S.events.push({ type: 'reject', c, error, closed }); } }
  // MT5 meldet Zeiten in SERVERZEIT (z. B. MetaQuotes-Demo UTC+2/+3). Versatz selbst messen: Zeit der Position minus unsere
  // Bestätigungszeit der Order (meta.open), auf volle Stunden gerundet. Bis zur ersten Messung: MT5_SERVER_UTC_OFFSET_H (Standard 2).
  for (const x of b.positions || []) { const m = S.meta['t' + x.ticket]; if (m && m.open && x.time) { const d = Math.round((x.time * 1000 - m.open) / 3600e3); if (Math.abs(d) <= 14) S.srvOffH = d; } }
  const srv = t => t ? t * 1000 - (S.srvOffH ?? DEF_OFF_H) * 3600e3 : t;
  // Positionen (nur eigene Magic)
  const prev = new Map(S.positions.map(p => [p.id, p]));
  S.positions = (b.positions || []).filter(x => x.magic === MAGIC && I.get(x.sym)).map(x => { const p = prev.get(x.ticket) || {}, m = S.meta['t' + x.ticket] || dec(x.comment) || {}, o = off(x.sym), dir = x.type === 0 ? 1 : -1;
    const entry = x.price_open - o, sl0Dist = m.sl0Dist || Math.abs(x.price_open - (x.sl || x.price_open)) || 1, upnl = toEur((+x.profit || 0) + (+x.swap || 0));
    const riskEur = m.riskEur || p.riskEur || null;
    const q = Object.assign(p, { id: x.ticket, sym: x.sym, dir, lots: x.volume, entry, sl: x.sl ? x.sl - o : entry - dir * sl0Dist, tp: x.tp ? x.tp - o : null, sl0: entry - dir * sl0Dist, open: srv(x.time), last: (x.price_current || x.price_open) - o, upnl: U.round(upnl, 2), by: m.by || 'MT5', meta: m.meta, riskEur, broker: x.symbol });
    q._brokerSl = x.sl || null; if (q.be == null) q.be = dir * ((x.sl || 0) - x.price_open) >= 0 && !!x.sl; q.maxR = Math.max(q.maxR || 0, dir * (q.last - entry) / sl0Dist); return q; });
  S.orders = (b.orders || []).filter(x => x.magic === MAGIC && I.get(x.sym)).map(x => ({ id: x.ticket, sym: x.sym, dir: x.type % 2 === 0 ? 1 : -1, lots: x.volume, limit: x.price - off(x.sym), sl: x.sl - off(x.sym), tp: x.tp - off(x.sym), by: (x.comment || '').replace(/^TS /, ''), expires: (S.meta['t' + x.ticket] || {}).expires || null, dp: I.get(x.sym).dp }));
  // geschlossene Trades
  // erste Meldung nach einem frischen Start: alte geschlossene Trades still übernehmen (keine doppelten Push-Mitteilungen)
  const quiet = !S.importDone; S.importDone = true;
  for (const h of (b.closed || []).slice().sort((x, y) => x.time - y.time)) { if (h.magic !== MAGIC || S.seen.includes(h.position)) continue; S.seen.push(h.position); if (S.seen.length > 2000) S.seen = S.seen.slice(-1000);
    const m = S.meta['t' + h.position] || {}, o = off(h.sym), pnl = U.round(toEur(h.pnl), 2);
    const rec = { id: h.position, sym: h.sym, dir: h.dir, lots: h.volume, entry: h.entry - o, exit: h.exit - o, sl: null, tp: null, open: srv(h.time_open), close: srv(h.time), pnl, R: m.sl0Dist ? U.round(h.dir * (h.exit - h.entry) / m.sl0Dist, 2) : null, reason: h.reason || 'geschlossen', by: m.by || 'MT5', meta: m.meta };
    S.hist.unshift(rec); S.hist = S.hist.slice(0, 500); delete S.meta['t' + h.position]; if (!quiet) S.events.push({ type: 'close', h: rec }); }
  save(); return { ok: true, ...poll() };
}
const dayPnl = () => S && S.dayPnl ? Object.fromEntries(Object.entries(S.dayPnl).map(([k, v]) => [k, toEur(v)])) : null;
const peakEur = () => S && S.peakAcc ? toEur(S.peakAcc) : 0;
const ensure = () => { if (!S) load(); };
const offered = sym => !S || !S.brokerSyms || S.brokerSyms.includes(sym);
const status = () => S ? { feed: feedStatus(), brokerSyms: S.brokerSyms || null, srvOffH: S.srvOffH ?? null, diag: { ...DIAG }, connected: connected(), lastSync: S.lastSync || null, account: S.account, blocked: S.blocked || null, queue: S.queue.length, magic: MAGIC, offset: Object.fromEntries(Object.entries(S.offset).map(([k, v]) => [k, U.round(v, 5)])) } : { connected: false };
module.exports = { mode: 'mt5', load, save, reset() { throw new Error('MT5-Konto kann nicht zurückgesetzt werden – im Demo-Konto beim Broker zurücksetzen'); }, open, placeLimit, close, tick, equity, mark, stats, acc,
  setFx: p => { if (p > .5 && p < 2) EURUSD = p; }, toEur: require('./broker').toEur, poll, sync, status, connected, cancel, note, offered, peakEur, closedFor, CLOSED_RE, dayPnl, feed, feedStatus, bars, MAGIC, _S: () => S };
