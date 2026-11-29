'use strict';
/* محرك الحساب: التواريخ، اكتشاف الدورات، التنبؤ بالحيض والإباضة ونافذة الخصوبة */

const DAY_MS = 864e5;
const toKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const daysBetween = (a, b) => Math.round((b - a) / DAY_MS); // b - a
const sameDay = (a, b) => toKey(a) === toKey(b);
const fmt = (d, o = { day: 'numeric', month: 'long' }) => d.toLocaleDateString('ar-EG-u-nu-latn', o);
const fmtHijri = d => {
  try { return d.toLocaleDateString('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }); }
  catch { return ''; }
};
const hijriDay = d => {
  try { return d.toLocaleDateString('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric' }); }
  catch { return ''; }
};

const BLEED = new Set(['light', 'medium', 'heavy']);
const isBleed = e => !!e && BLEED.has(e.flow);

const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const median = a => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const stdev = a => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };

/**
 * يحلّل سجلات ملف شخصي ويعيد الدورات الفعلية والتوقعات.
 * - أيام النزيف المتتالية (مع السماح بفجوة يوم واحد) تُعدّ حيضة واحدة.
 * - الدورات الأقصر من 15 يوماً أو الأطول من 60 يوماً تُستبعد من المتوسط
 *   (مثل الانقطاع بسبب الحبوب أو الحمل) حتى لا تُفسد التوقعات.
 */
function analyze(profile) {
  const s = profile.settings;
  const logs = profile.logs;
  const bleedKeys = Object.keys(logs).filter(k => isBleed(logs[k])).sort();

  const periods = [];
  for (const k of bleedKeys) {
    const d = fromKey(k);
    const last = periods[periods.length - 1];
    if (last && daysBetween(last.end, d) <= 2) last.end = d;
    else periods.push({ start: d, end: d });
  }
  periods.forEach(p => { p.length = daysBetween(p.start, p.end) + 1; });

  const cycles = [];
  for (let i = 0; i < periods.length - 1; i++) {
    const length = daysBetween(periods[i].start, periods[i + 1].start);
    cycles.push({ start: periods[i].start, length, periodLength: periods[i].length, valid: length >= 15 && length <= 60 });
  }
  const valid = cycles.filter(c => c.valid).slice(-6).map(c => c.length);
  const periodLens = periods.slice(-6).map(p => p.length).filter(l => l >= 1 && l <= 12);

  // إذا كانت الحيضة الأخيرة جارية (اليوم أو أمس) لا نحتسب طولها بعد
  const t = today();
  const lastP = periods[periods.length - 1];
  const ongoing = lastP && daysBetween(lastP.end, t) <= 1;
  const completedLens = ongoing ? periods.slice(-7, -1).map(p => p.length) : periodLens;

  const avgCycle = valid.length ? Math.round(mean(valid)) : s.cycleLen;
  const avgPeriod = completedLens.length ? Math.round(mean(completedLens)) : s.periodLen;
  const luteal = s.luteal || 14;

  const result = {
    periods, cycles, avgCycle, avgPeriod, luteal,
    variation: valid.length > 1 ? { min: Math.min(...valid), max: Math.max(...valid), sd: stdev(valid) } : null,
    validCount: valid.length,
    lastStart: lastP ? lastP.start : null,
    ongoing,
  };
  if (!lastP) return Object.assign(result, emptyPredictions());

  // --- الدورة الحالية
  const cycleDay = daysBetween(lastP.start, t) + 1;
  let nextStart = addDays(lastP.start, avgCycle);
  const late = daysBetween(nextStart, t); // > 0 يعني تأخر
  const isLate = late > 0 && !ongoing;
  const projectionStart = isLate ? addDays(t, 1) : nextStart;

  // --- الإباضة في الدورة الحالية: اختبار LH إيجابي أو ارتفاع حرارة الجسم القاعدية يغلبان التقدير
  let ovulation = addDays(lastP.start, avgCycle - luteal);
  let ovSource = 'calendar';
  const lh = findPositiveLH(logs, lastP.start, t);
  const shift = detectTempShift(logs, lastP.start, t);
  if (lh) { ovulation = addDays(lh, 1); ovSource = 'lh'; }
  else if (shift) { ovulation = shift; ovSource = 'bbt'; }

  // --- خرائط الأيام للتقويم
  const periodLogged = new Set(bleedKeys);
  const predictedPeriod = new Set();
  const fertile = new Set();
  const ovDays = new Set();
  const starts = periods.map(p => p.start);

  const markWindow = ov => {
    ovDays.add(toKey(ov));
    for (let i = -5; i <= 1; i++) fertile.add(toKey(addDays(ov, i)));
  };
  // دورات سابقة مكتملة
  cycles.forEach(c => { if (c.valid) markWindow(addDays(c.start, c.length - luteal)); });
  // الدورة الحالية
  markWindow(ovulation);
  // دورات مستقبلية متوقعة (12 دورة)
  const futureStarts = [];
  for (let i = 0; i < 12; i++) {
    const st = addDays(projectionStart, i * avgCycle);
    futureStarts.push(st);
    for (let j = 0; j < avgPeriod; j++) {
      const k = toKey(addDays(st, j));
      if (!periodLogged.has(k) && addDays(st, j) >= t) predictedPeriod.add(k);
    }
    markWindow(addDays(st, avgCycle - luteal));
  }

  return Object.assign(result, {
    cycleDay, nextStart: projectionStart, originalNext: nextStart, isLate, lateDays: isLate ? late : 0,
    ovulation, ovSource, periodLogged, predictedPeriod, fertile, ovDays,
    allStarts: [...starts, ...futureStarts],
  });
}

function emptyPredictions() {
  return { cycleDay: null, nextStart: null, periodLogged: new Set(), predictedPeriod: new Set(), fertile: new Set(), ovDays: new Set(), allStarts: [] };
}

function findPositiveLH(logs, from, to) {
  for (let d = new Date(from); d <= to; d = addDays(d, 1)) {
    const e = logs[toKey(d)];
    if (e && e.lh === 'pos') return new Date(d);
  }
  return null;
}

/** قاعدة 3 فوق 6: ثلاث قراءات متتالية أعلى بـ 0.2° من أعلى قراءة في الست السابقة */
function detectTempShift(logs, from, to) {
  const temps = [];
  for (let d = new Date(from); d <= to; d = addDays(d, 1)) {
    const e = logs[toKey(d)];
    if (e && e.bbt) temps.push({ d: new Date(d), t: Number(e.bbt) });
  }
  for (let i = 6; i + 2 < temps.length; i++) {
    const base = Math.max(...temps.slice(i - 6, i).map(x => x.t));
    if (temps[i].t >= base + 0.2 && temps[i + 1].t >= base + 0.2 && temps[i + 2].t >= base + 0.2) {
      return addDays(temps[i].d, -1);
    }
  }
  return null;
}

/** حالة يوم معيّن: المرحلة، يوم الدورة، احتمال الحمل */
function dayInfo(a, date) {
  const k = toKey(date);
  const info = { key: k, period: a.periodLogged.has(k) ? 'logged' : a.predictedPeriod.has(k) ? 'predicted' : null, fertile: a.fertile.has(k), ovulation: a.ovDays.has(k) };
  let start = null;
  for (const st of a.allStarts) { if (st <= date) start = st; else break; }
  info.cycleDay = start ? daysBetween(start, date) + 1 : null;

  if (info.period) info.phase = 'menstrual';
  else if (info.ovulation) info.phase = 'ovulation';
  else if (info.fertile) info.phase = 'fertile';
  else if (start) {
    // قبل أو بعد الإباضة ضمن نفس الدورة
    let ovBefore = false;
    for (let d = new Date(start); d < date; d = addDays(d, 1)) if (a.ovDays.has(toKey(d))) { ovBefore = true; break; }
    info.phase = ovBefore ? 'luteal' : 'follicular';
  } else info.phase = 'follicular';

  // احتمال الحمل بناءً على البعد عن الإباضة الأقرب
  let chance = 'low';
  if (!info.period) {
    for (let off = -1; off <= 5; off++) {
      if (a.ovDays.has(toKey(addDays(date, off)))) {
        chance = off <= 2 && off >= 0 ? 'high' : 'medium';
        break;
      }
    }
  }
  info.chance = chance;
  return info;
}

const CHANCE_LABEL = { low: 'منخفضة', medium: 'متوسطة', high: 'مرتفعة' };

/** تكرار الأعراض والمزاج في آخر N يوم */
function frequency(profile, field, daysBack = 180) {
  const since = addDays(today(), -daysBack);
  const counts = {};
  for (const [k, e] of Object.entries(profile.logs)) {
    if (fromKey(k) < since || !Array.isArray(e[field])) continue;
    e[field].forEach(id => { counts[id] = (counts[id] || 0) + 1; });
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1]);
}

/** الأعراض الأكثر شيوعاً حسب يوم الدورة: هل تتكرر قبل الحيض؟ */
function pmsPattern(profile, a) {
  const counts = {};
  let cyclesSeen = 0;
  a.cycles.filter(c => c.valid).slice(-4).forEach(c => {
    cyclesSeen++;
    const seen = new Set();
    for (let i = 1; i <= 5; i++) {
      const e = profile.logs[toKey(addDays(c.start, c.length - i))];
      (e?.symptoms || []).forEach(id => seen.add(id));
    }
    seen.forEach(id => { counts[id] = (counts[id] || 0) + 1; });
  });
  if (cyclesSeen < 2) return [];
  return Object.entries(counts).filter(([, n]) => n >= Math.ceil(cyclesSeen / 2)).map(([id]) => id);
}

function pregnancyInfo(lmp) {
  const t = today();
  const days = daysBetween(lmp, t);
  const week = Math.floor(days / 7);
  const day = days % 7;
  const due = addDays(lmp, 280);
  const trimester = week < 13 ? 1 : week < 28 ? 2 : 3;
  let size = null;
  for (const [w, label] of BABY_SIZE) if (w <= week) size = label;
  let tip = PREG_TIPS[0][1];
  for (const [w, txt] of PREG_TIPS) if (w <= week) tip = txt;
  return { days, week, day, due, trimester, size, tip, remaining: daysBetween(t, due), progress: Math.min(1, Math.max(0, days / 280)) };
}
