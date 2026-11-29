'use strict';
/* واجهة التطبيق: الحالة، العرض، التسجيل اليومي، التقويم، التحليل، الإعدادات، القفل، التذكيرات */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STORE_KEY = 'dawrati.v1';
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

/** صياغة الأعداد مع المعدود بالعربية: يوم، يومان، 3 أيام، 11 يوماً */
function days(n) {
  if (n === 1) return 'يوم واحد';
  if (n === 2) return 'يومان';
  if (n >= 3 && n <= 10) return `${n} أيام`;
  return `${n} يوماً`;
}
const daysAfter = n => n === 1 ? 'غداً' : n === 2 ? 'بعد يومين' : `بعد ${days(n)}`;

/* ---------------- الحالة والتخزين ---------------- */
const defaultSettings = () => ({
  cycleLen: 28, periodLen: 5, luteal: 14, mode: 'track', pregnancyLmp: null,
  contraception: 'none',
  reminders: { period: true, periodBefore: 2, fertile: false, ovulation: false, pill: false, pillTime: '21:00', log: false, logTime: '20:00', discreet: false, discreetText: 'تذكير يومي' },
});

let state = load();
let ui = { tab: 'home', month: null, editPeriods: false, unlocked: false };

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return migrate(JSON.parse(raw));
  } catch (e) { console.warn('تعذر قراءة البيانات', e); }
  return { profiles: {}, activeId: null, pinHash: null, theme: 'auto', accent: 'rose', hijri: true, weekStart: 6, notified: {} };
}
function migrate(s) {
  s.notified ||= {};
  if (!ACCENTS[s.accent]) s.accent = 'rose';
  for (const p of Object.values(s.profiles || {})) {
    p.settings = Object.assign(defaultSettings(), p.settings);
    p.settings.reminders = Object.assign(defaultSettings().reminders, p.settings.reminders);
    p.logs ||= {};
  }
  return s;
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  catch (e) { toast('تعذر الحفظ: مساحة التخزين ممتلئة أو محظورة'); }
}
const profile = () => state.profiles[state.activeId];
const entry = k => profile().logs[k] || {};
function setEntry(k, patch) {
  const p = profile();
  const e = Object.assign({}, p.logs[k], patch);
  // حذف الحقول الفارغة
  for (const f of Object.keys(e)) {
    const v = e[f];
    if (v === '' || v === null || v === undefined || v === false || (Array.isArray(v) && !v.length) || (f === 'water' && !v) || (f === 'pain' && !v)) delete e[f];
  }
  if (Object.keys(e).length) p.logs[k] = e; else delete p.logs[k];
  save();
}

/* ---------------- أدوات الواجهة ---------------- */
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2600);
}
function openSheet(html, onMount) {
  const sh = $('#sheet'), ov = $('#overlay');
  sh.innerHTML = `<div class="sheet-handle"></div>${html}`;
  sh.hidden = false; ov.hidden = false;
  requestAnimationFrame(() => { sh.classList.add('open'); ov.classList.add('open'); });
  ov.onclick = closeSheet;
  document.body.classList.add('sheet-open');
  onMount && onMount(sh);
  const first = sh.querySelector('h2');
  if (first) { first.setAttribute('tabindex', '-1'); first.focus({ preventScroll: true }); }
}
function closeSheet() {
  const sh = $('#sheet'), ov = $('#overlay');
  document.body.classList.remove('sheet-open');
  sh.classList.remove('open'); ov.classList.remove('open');
  setTimeout(() => { sh.hidden = true; ov.hidden = true; sh.innerHTML = ''; }, 220);
  render();
}
const chip = (group, item, active, extra = '') =>
  `<button type="button" class="chip ${active ? 'on' : ''}" data-group="${group}" data-id="${item.id}" aria-pressed="${active}" ${extra}>${item.emoji ? `<span class="em">${item.emoji}</span>` : ''}${esc(item.label)}</button>`;

function applyTheme() {
  const root = document.documentElement;
  root.dataset.theme = state.theme === 'auto' ? '' : state.theme;
  if (state.theme === 'auto') delete root.dataset.theme;
  const acc = ACCENTS[state.accent] || ACCENTS.rose;
  root.style.setProperty('--accent', acc.main);
  root.style.setProperty('--accent-2', acc.light);
  root.style.setProperty('--accent-soft-light', acc.soft);
  $('meta[name="theme-color"]').content = acc.main;
}

/* ---------------- التنقل ---------------- */
$$('.tabbar button').forEach(b => b.addEventListener('click', () => {
  if (b.dataset.tab === 'log') return openLog(toKey(today()));
  ui.tab = b.dataset.tab;
  render();
  $('#view').scrollTop = 0; window.scrollTo(0, 0);
}));
$('#profileBtn').addEventListener('click', openProfiles);

function render() {
  if (!state.activeId || !profile()) return showOnboarding();
  if (state.pinHash && !ui.unlocked) return showLock();
  applyTheme();
  $$('.tabbar button[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === ui.tab));
  const p = profile();
  $('#hello').textContent = p.name ? `أهلاً ${p.name} 🌸` : 'أهلاً بكِ 🌸';
  $('#profileInitial').textContent = (p.name || 'د').trim().charAt(0);
  const t = today();
  $('#todayLabel').textContent = fmt(t, { weekday: 'long', day: 'numeric', month: 'long' }) + (state.hijri ? ` · ${fmtHijri(t)}` : '');
  const a = analyze(p);
  renderBanners(a);
  const v = $('#view');
  if (ui.tab === 'home') v.innerHTML = p.settings.mode === 'pregnancy' ? homePregnancy(p) : home(p, a);
  if (ui.tab === 'calendar') v.innerHTML = calendar(p, a);
  if (ui.tab === 'stats') v.innerHTML = stats(p, a);
  if (ui.tab === 'settings') v.innerHTML = settings(p);
  bindView(p, a);
}

/* ---------------- الرئيسية ---------------- */
function ring(a, p) {
  const L = Math.max(a.avgCycle, a.cycleDay || 0);
  const R = 92, C = 2 * Math.PI * R;
  const arc = (from, len, color, w = 14) => {
    if (len <= 0) return '';
    const startFrac = (from - 1) / L, lenFrac = len / L;
    return `<circle cx="110" cy="110" r="${R}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"
      stroke-dasharray="${Math.max(0, lenFrac * C - 4)} ${C}" stroke-dashoffset="${-startFrac * C}" transform="rotate(-90 110 110)"/>`;
  };
  const ovDay = daysBetween(a.lastStart, a.ovulation) + 1;
  const fertStart = Math.max(1, ovDay - 5);
  const periodLen = a.periods.length ? Math.max(a.periods[a.periods.length - 1].length, a.ongoing ? 1 : 0) : a.avgPeriod;
  const day = Math.min(a.cycleDay, L);
  const ang = ((day - 0.5) / L) * 2 * Math.PI - Math.PI / 2;
  const dx = 110 + R * Math.cos(ang), dy = 110 + R * Math.sin(ang);

  let big, small;
  if (a.ongoing) { big = `اليوم ${daysBetween(a.periods[a.periods.length - 1].start, today()) + 1}`; small = 'من الحيض'; }
  else if (a.isLate) { big = days(a.lateDays); small = 'تأخر الدورة'; }
  else {
    const left = daysBetween(today(), a.nextStart);
    big = left === 0 ? 'اليوم' : left === 1 ? 'غداً' : days(left);
    small = left <= 1 ? 'موعد الدورة المتوقع' : 'على الدورة القادمة';
  }
  const phase = dayInfo(a, today()).phase;
  return `
  <div class="ring-wrap">
    <svg viewBox="0 0 220 220" class="ring" role="img" aria-label="${esc(small)} ${esc(big)}">
      <defs><radialGradient id="ringFill" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="var(--surface)"/><stop offset="1" stop-color="var(--accent-soft)"/></radialGradient></defs>
      <circle cx="110" cy="110" r="${R - 14}" fill="url(#ringFill)"/>
      <circle cx="110" cy="110" r="${R}" fill="none" stroke="var(--track)" stroke-width="14"/>
      ${arc(1, periodLen, 'var(--period)')}
      ${arc(fertStart, Math.min(7, L - fertStart + 1), 'var(--fertile)')}
      ${arc(ovDay, 1, 'var(--ovulation)', 18)}
      <circle cx="${dx}" cy="${dy}" r="11" fill="var(--surface)" stroke="var(--accent)" stroke-width="4"/>
    </svg>
    <div class="ring-center">
      <div class="ring-small">${GREETINGS[phase]}</div>
      <div class="ring-small">يوم ${a.cycleDay} من الدورة</div>
      <div class="ring-big">${big}</div>
      <div class="ring-small">${small}</div>
      <button class="btn-pill" data-act="togglePeriodToday">${a.ongoing ? 'سجّلي نزيف اليوم' : 'بدأت الدورة اليوم؟'}</button>
    </div>
  </div>`;
}

function home(p, a) {
  if (!a.lastStart) {
    return `<section class="card center"><h2>لا توجد بيانات حيض بعد</h2><p class="muted">سجّلي أول يوم لآخر دورة لتبدأ التوقعات.</p>
      <button class="btn" data-act="logToday">سجّلي اليوم</button></section>`;
  }
  const t = today();
  const info = dayInfo(a, t);
  const ph = PHASES[info.phase];
  const tip = ph.tips[t.getDate() % ph.tips.length];
  const e = entry(toKey(t));
  const mode = p.settings.mode;
  const fertEnd = addDays(a.ovulation, 1), fertStart = addDays(a.ovulation, -5);
  const nextOv = a.ovulation >= t ? a.ovulation : addDays(a.nextStart, a.avgCycle - a.luteal);
  const pms = pmsPattern(p, a);
  const daysToNext = daysBetween(t, a.nextStart);

  const chanceCard = (mode === 'ttc' || mode === 'avoid' || mode === 'track') ? `
    <div class="stat chance-${info.chance}">
      <div class="stat-label">${mode === 'avoid' ? 'خطر الحمل اليوم' : 'احتمال الحمل اليوم'}</div>
      <div class="stat-value">${CHANCE_LABEL[info.chance]}</div>
    </div>` : '';

  const logged = [];
  if (e.flow) logged.push(FLOWS.find(f => f.id === e.flow).label);
  (e.symptoms || []).forEach(id => { const s = SYMPTOMS.find(x => x.id === id); s && logged.push(s.emoji + ' ' + s.label); });
  (e.moods || []).forEach(id => { const s = MOODS.find(x => x.id === id); s && logged.push(s.emoji + ' ' + s.label); });
  if (e.pain) logged.push(`ألم ${e.pain}/10`);
  if (e.energy) logged.push('⚡ طاقة ' + ENERGY.find(x => x.id === e.energy).label);
  if (e.mucus) logged.push('💧 ' + MUCUS.find(x => x.id === e.mucus).label);
  if (e.lh) logged.push('🧪 إباضة: ' + TEST.find(x => x.id === e.lh).label);
  if (e.preg) logged.push('🧪 حمل: ' + TEST.find(x => x.id === e.preg).label);
  if (e.bbt) logged.push(`🌡️ ${e.bbt}°`);
  if (e.weight) logged.push(`⚖️ ${e.weight} كغ`);
  if (e.sleep) logged.push(`😴 ${e.sleep} س`);
  if (e.water) logged.push(`🥤 ${e.water}`);
  if (e.notes) logged.push('📝 ملاحظة');

  const pillCard = p.settings.contraception === 'pill' ? `
    <section class="card row-between">
      <div><strong>حبة اليوم</strong><div class="muted small">${e.pill ? 'تم تناولها 👍' : 'لم تُسجّل بعد'}</div></div>
      <button class="switch ${e.pill ? 'on' : ''}" data-act="pillToday" role="switch" aria-checked="${!!e.pill}" aria-label="تناولت حبة اليوم"><span></span></button>
    </section>` : '';

  const peri = mode === 'peri' ? periCard(p) : '';

  return `
  ${mode === 'avoid' ? `<div class="notice">تنبيه: التوقعات تقديرية وليست وسيلة لمنع الحمل. استخدمي وسيلة موثوقة.</div>` : ''}
  ${ring(a, p)}
  <div class="legend"><span><i style="background:var(--period)"></i>حيض</span><span><i style="background:var(--fertile)"></i>خصوبة</span><span><i style="background:var(--ovulation)"></i>إباضة</span></div>

  <div class="grid2">
    <div class="stat phase" style="--c:${ph.color}">
      <div class="stat-label">المرحلة الآن</div>
      <div class="stat-value">${ph.name}</div>
    </div>
    ${chanceCard || `<div class="stat"><div class="stat-label">متوسط الدورة</div><div class="stat-value">${a.avgCycle} يوماً</div></div>`}
  </div>

  <section class="card tip"><div class="tip-ic">💡</div><p>${tip}</p></section>

  ${pillCard}

  <section class="card">
    <div class="row-between"><h3>سجل اليوم</h3><button class="link" data-act="logToday">${logged.length ? 'تعديل' : 'إضافة'}</button></div>
    ${logged.length ? `<div class="tags">${logged.map(x => `<span class="tag">${esc(x)}</span>`).join('')}</div>` : `<p class="muted">كيف تشعرين اليوم؟ سجّلي الأعراض والمزاج والإفرازات.</p>`}
    <div class="quick">
      ${MOODS.slice(0, 5).map(m => `<button class="q ${(e.moods || []).includes(m.id) ? 'on' : ''}" data-act="quickMood" data-id="${m.id}" aria-label="${m.label}" title="${m.label}">${m.emoji}</button>`).join('')}
    </div>
  </section>

  <section class="card">
    <h3>المواعيد القادمة</h3>
    <ul class="timeline">
      <li><i style="background:var(--period)"></i><div><strong>الدورة القادمة</strong><span>${fmt(a.nextStart, { weekday: 'long', day: 'numeric', month: 'long' })}${a.isLate ? ' (متأخرة)' : daysToNext > 0 ? ` · ${daysAfter(daysToNext)}` : ''}</span></div></li>
      <li><i style="background:var(--fertile)"></i><div><strong>نافذة الخصوبة</strong><span>${a.ovulation >= t ? `${fmt(fertStart)} – ${fmt(fertEnd)}` : `${fmt(addDays(nextOv, -5))} – ${fmt(addDays(nextOv, 1))}`}</span></div></li>
      <li><i style="background:var(--ovulation)"></i><div><strong>الإباضة ${a.ovulation >= t ? '' : 'القادمة'}</strong><span>${fmt(nextOv, { weekday: 'long', day: 'numeric', month: 'long' })}${a.ovSource === 'lh' && a.ovulation >= addDays(t, -1) ? ' · حسب اختبار الإباضة' : a.ovSource === 'bbt' ? ' · حسب الحرارة القاعدية' : ''}</span></div></li>
    </ul>
  </section>

  ${pms.length ? `<section class="card"><h3>نمطك قبل الدورة</h3><p class="muted small">أعراض تكررت في الأيام الخمسة الأخيرة من دوراتك السابقة:</p>
    <div class="tags">${pms.map(id => { const s = SYMPTOMS.find(x => x.id === id); return s ? `<span class="tag">${s.emoji} ${s.label}</span>` : ''; }).join('')}</div>
    ${daysToNext > 0 && daysToNext <= 5 ? `<p class="small accent">قد تظهر هذه الأعراض خلال الأيام القادمة.</p>` : ''}</section>` : ''}

  ${peri}

  ${a.isLate && a.lateDays >= 5 ? `<section class="card warn"><strong>تأخرت الدورة ${days(a.lateDays)}</strong><p class="small">التوتر والسفر وتغيّر الوزن قد يؤخر الدورة. إن كان الحمل ممكناً فقد يفيد إجراء اختبار حمل، ويمكنك تسجيل نتيجته في سجل اليوم.</p></section>` : ''}
  `;
}

function periCard(p) {
  const ids = SYMPTOMS.filter(s => s.peri).map(s => s.id).concat(['insomnia', 'swings']);
  const countIn = (from, to) => {
    let n = 0;
    for (let d = from; d < to; d = addDays(d, 1)) {
      const e = p.logs[toKey(d)];
      if (!e) continue;
      n += (e.symptoms || []).filter(x => ids.includes(x)).length + (e.moods || []).filter(x => ids.includes(x)).length;
    }
    return n;
  };
  const t = addDays(today(), 1);
  const now = countIn(addDays(t, -30), t), prev = countIn(addDays(t, -60), addDays(t, -30));
  const trend = now > prev ? 'ارتفاع' : now < prev ? 'انخفاض' : 'ثبات';
  return `<section class="card"><h3>مؤشر أعراض ما قبل انقطاع الطمث</h3>
    <div class="grid2"><div class="stat"><div class="stat-label">آخر 30 يوماً</div><div class="stat-value">${now}</div></div>
    <div class="stat"><div class="stat-label">مقارنة بالشهر السابق</div><div class="stat-value">${trend}</div></div></div>
    <p class="muted small">يحسب عدد مرات تسجيل الهبات الساخنة والتعرق الليلي والأرق وتقلب المزاج وغيرها.</p></section>`;
}

function homePregnancy(p) {
  const lmp = p.settings.pregnancyLmp ? fromKey(p.settings.pregnancyLmp) : analyze(p).lastStart;
  if (!lmp) return `<section class="card center"><p>حددي تاريخ أول يوم من آخر دورة في الإعدادات.</p></section>`;
  const g = pregnancyInfo(lmp);
  return `
  <section class="card preg">
    <div class="preg-week">الأسبوع ${g.week} <small>+ ${g.day} أيام</small></div>
    <div class="muted">الثلث ${['الأول', 'الثاني', 'الثالث'][g.trimester - 1]}</div>
    <div class="progress"><div style="width:${(g.progress * 100).toFixed(1)}%"></div></div>
    <div class="row-between small"><span>${g.days} يوماً مضت</span><span>${Math.max(0, g.remaining)} يوماً متبقية</span></div>
  </section>
  <div class="grid2">
    <div class="stat"><div class="stat-label">موعد الولادة المتوقع</div><div class="stat-value">${fmt(g.due, { day: 'numeric', month: 'long', year: 'numeric' })}</div></div>
    <div class="stat"><div class="stat-label">حجم الجنين تقريباً</div><div class="stat-value">${g.size || 'في مرحلة مبكرة جداً'}</div></div>
  </div>
  <section class="card tip"><div class="tip-ic">🤰</div><p>${g.tip}</p></section>
  <section class="card"><div class="row-between"><h3>سجل اليوم</h3><button class="link" data-act="logToday">إضافة</button></div>
  <p class="muted small">سجّلي الأعراض والوزن والنوم ومستوى الطاقة لمشاركتها مع طبيبتك.</p></section>
  <button class="btn ghost wide" data-act="endPregnancy">إنهاء وضع الحمل</button>`;
}

/* ---------------- التقويم ---------------- */
function calendar(p, a) {
  const t = today();
  const m = ui.month || new Date(t.getFullYear(), t.getMonth(), 1);
  ui.month = m;
  const first = new Date(m.getFullYear(), m.getMonth(), 1);
  const ws = state.weekStart;
  const offset = (first.getDay() - ws + 7) % 7;
  const daysInMonth = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const heads = Array.from({ length: 7 }, (_, i) => WEEKDAYS_SHORT[(ws + i) % 7]);
  let cells = '';
  for (let i = 0; i < offset; i++) cells += '<div class="cell empty"></div>';
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(m.getFullYear(), m.getMonth(), d);
    const k = toKey(date);
    const cls = [];
    if (a.periodLogged.has(k)) cls.push('period');
    else if (a.predictedPeriod.has(k)) cls.push('predicted');
    if (a.ovDays.has(k)) cls.push('ov');
    else if (a.fertile.has(k)) cls.push('fertile');
    if (sameDay(date, t)) cls.push('today');
    if (date > t) cls.push('future');
    const e = p.logs[k];
    const has = e && Object.keys(e).some(f => f !== 'flow');
    const spot = e && e.flow === 'spotting';
    cells += `<button class="cell ${cls.join(' ')}" data-day="${k}" aria-label="${fmt(date, { weekday: 'long', day: 'numeric', month: 'long' })}">
      <span class="num">${d}</span>${state.hijri ? `<span class="hj">${hijriDay(date)}</span>` : ''}
      ${has ? '<span class="dot"></span>' : ''}${spot ? '<span class="spot"></span>' : ''}</button>`;
  }
  const hijriMonth = state.hijri ? (() => { try { return first.toLocaleDateString('ar-SA-u-ca-islamic-umalqura-nu-latn', { month: 'long', year: 'numeric' }) + ' – ' + new Date(m.getFullYear(), m.getMonth(), daysInMonth).toLocaleDateString('ar-SA-u-ca-islamic-umalqura-nu-latn', { month: 'long' }); } catch { return ''; } })() : '';
  return `
  <section class="card cal">
    <div class="cal-head">
      <button class="icon-btn" data-act="monthPrev" aria-label="الشهر السابق">›</button>
      <div class="center"><h2>${fmt(m, { month: 'long', year: 'numeric' })}</h2>${hijriMonth ? `<div class="muted small">${hijriMonth}</div>` : ''}</div>
      <button class="icon-btn" data-act="monthNext" aria-label="الشهر التالي">‹</button>
    </div>
    <div class="cal-grid heads">${heads.map(h => `<div>${h}</div>`).join('')}</div>
    <div class="cal-grid">${cells}</div>
    <div class="legend wrap">
      <span><i class="lg period"></i>حيض مسجّل</span><span><i class="lg predicted"></i>حيض متوقع</span>
      <span><i class="lg fertile"></i>خصوبة</span><span><i class="lg ov"></i>إباضة</span><span><i class="lg dot"></i>يوجد سجل</span>
    </div>
  </section>
  <div class="row gap">
    <button class="btn ${ui.editPeriods ? '' : 'ghost'} wide" data-act="editPeriods">${ui.editPeriods ? 'تم – حفظ أيام الحيض' : 'تعديل أيام الحيض'}</button>
    <button class="btn ghost" data-act="goToday">اليوم</button>
  </div>
  ${ui.editPeriods ? '<p class="muted small center">اضغطي على أي يوم لإضافته إلى أيام الحيض أو إزالته منها.</p>' : '<p class="muted small center">اضغطي على أي يوم لفتح سجله.</p>'}`;
}

/* ---------------- سجل اليوم ---------------- */
function openLog(k) {
  const date = fromKey(k);
  const e = entry(k);
  const p = profile();
  const peri = p.settings.mode === 'peri';
  const symptomsList = peri ? [...SYMPTOMS.filter(s => s.peri), ...SYMPTOMS.filter(s => !s.peri)] : SYMPTOMS;
  const single = (group, list, val) => `<div class="chips">${list.map(it => chip(group, it, val === it.id, 'data-single="1"')).join('')}</div>`;
  const a = analyze(p);
  const info = a.lastStart ? dayInfo(a, date) : null;

  openSheet(`
    <div class="sheet-top">
      <button class="icon-btn" data-nav="-1" aria-label="اليوم السابق">›</button>
      <div class="center"><h2>${fmt(date, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
      <div class="muted small">${info && info.cycleDay ? `يوم ${info.cycleDay} من الدورة · ` : ''}${state.hijri ? fmtHijri(date) : ''}</div></div>
      <button class="icon-btn" data-nav="1" aria-label="اليوم التالي" ${date >= today() ? 'disabled' : ''}>‹</button>
    </div>

    <section class="log-sec"><h4>🩸 الحيض</h4>
      <div class="chips">${FLOWS.map(f => chip('flow', { id: f.id, label: f.label, emoji: '💧'.repeat(Math.max(1, f.drops)) }, e.flow === f.id, 'data-single="1"')).join('')}</div></section>

    <section class="log-sec"><h4>🤒 الأعراض</h4>
      <div class="chips">${symptomsList.map(s => chip('symptoms', s, (e.symptoms || []).includes(s.id))).join('')}</div>
      <label class="range-row">شدة الألم <input type="range" min="0" max="10" value="${e.pain || 0}" data-field="pain"><output>${e.pain || 0}</output></label>
    </section>

    <section class="log-sec"><h4>🙂 المزاج</h4>
      <div class="chips">${MOODS.map(m => chip('moods', m, (e.moods || []).includes(m.id))).join('')}</div></section>

    <section class="log-sec"><h4>⚡ الطاقة</h4>${single('energy', ENERGY, e.energy)}</section>

    <section class="log-sec"><h4>💧 الإفرازات المهبلية</h4>${single('mucus', MUCUS, e.mucus)}</section>

    <section class="log-sec"><h4>❤️ العلاقة الزوجية</h4>${single('sex', SEX, e.sex)}</section>

    <section class="log-sec"><h4>🧪 الاختبارات</h4>
      <div class="sub">اختبار الإباضة (LH)</div>${single('lh', TEST, e.lh)}
      <div class="sub">اختبار الحمل</div>${single('preg', TEST, e.preg)}
    </section>

    <section class="log-sec"><h4>🌡️ القياسات</h4>
      <div class="fields">
        <label>الحرارة القاعدية (°م)<input type="number" step="0.01" min="34" max="40" inputmode="decimal" data-field="bbt" value="${e.bbt ?? ''}" placeholder="36.50"></label>
        <label>الوزن (كغ)<input type="number" step="0.1" min="20" max="300" inputmode="decimal" data-field="weight" value="${e.weight ?? ''}"></label>
        <label>ساعات النوم<input type="number" step="0.5" min="0" max="24" inputmode="decimal" data-field="sleep" value="${e.sleep ?? ''}"></label>
      </div>
      <div class="water"><span>💧 أكواب الماء</span>
        <div class="stepper"><button type="button" data-water="-1" aria-label="إنقاص">−</button><output id="waterOut">${e.water || 0}</output><button type="button" data-water="1" aria-label="زيادة">+</button></div></div>
    </section>

    <details class="log-sec"><summary><h4>🔍 عنق الرحم (متقدم)</h4></summary>
      <div class="sub">الموضع</div>${single('cervixPos', CERVIX_POS, e.cervixPos)}
      <div class="sub">الملمس</div>${single('cervixFirm', CERVIX_FIRM, e.cervixFirm)}
      <div class="sub">الانفتاح</div>${single('cervixOpen', CERVIX_OPEN, e.cervixOpen)}
    </details>

    ${p.settings.contraception === 'pill' ? `<section class="log-sec row-between"><h4>💊 تناولت حبة منع الحمل</h4>
      <button type="button" class="switch ${e.pill ? 'on' : ''}" data-toggle="pill" role="switch" aria-checked="${!!e.pill}"><span></span></button></section>` : ''}

    <section class="log-sec"><h4>📝 ملاحظات</h4>
      <textarea data-field="notes" rows="3" placeholder="أي شيء تودين تذكره…">${esc(e.notes || '')}</textarea></section>

    <button class="btn wide" data-close>تم</button>
  `, sh => {
    sh.querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => {
      const g = b.dataset.group, id = b.dataset.id;
      const cur = entry(k);
      if (b.dataset.single) {
        const val = cur[g] === id ? '' : id;
        setEntry(k, { [g]: val });
        sh.querySelectorAll(`.chip[data-group="${g}"]`).forEach(x => { const on = x.dataset.id === val; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
        if (g === 'preg' && val === 'pos') suggestPregnancy(k);
      } else {
        const arr = new Set(cur[g] || []);
        arr.has(id) ? arr.delete(id) : arr.add(id);
        setEntry(k, { [g]: [...arr] });
        b.classList.toggle('on'); b.setAttribute('aria-pressed', b.classList.contains('on'));
      }
    }));
    sh.querySelectorAll('[data-field]').forEach(inp => inp.addEventListener('input', () => {
      let v = inp.value;
      if (inp.type === 'number' || inp.type === 'range') v = v === '' ? '' : Number(v);
      if (inp.type === 'range') inp.nextElementSibling.textContent = v;
      setEntry(k, { [inp.dataset.field]: v });
    }));
    sh.querySelectorAll('[data-water]').forEach(b => b.addEventListener('click', () => {
      const n = Math.max(0, (entry(k).water || 0) + Number(b.dataset.water));
      setEntry(k, { water: n });
      $('#waterOut').textContent = n;
    }));
    sh.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', () => {
      const f = b.dataset.toggle, v = !entry(k)[f];
      setEntry(k, { [f]: v });
      b.classList.toggle('on', v); b.setAttribute('aria-checked', v);
    }));
    sh.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => {
      const nk = toKey(addDays(date, Number(b.dataset.nav)));
      $('#sheet').classList.remove('open');
      openLog(nk);
    }));
    sh.querySelector('[data-close]').addEventListener('click', closeSheet);
  });
}

function suggestPregnancy(k) {
  const p = profile();
  if (p.settings.mode === 'pregnancy') return;
  setTimeout(() => {
    if (confirm('سجّلتِ اختبار حمل إيجابياً. هل تريدين التبديل إلى وضع الحمل؟')) {
      const a = analyze(p);
      p.settings.mode = 'pregnancy';
      p.settings.pregnancyLmp = a.lastStart ? toKey(a.lastStart) : k;
      save(); closeSheet(); ui.tab = 'home'; render();
    }
  }, 150);
}

/* ---------------- التحليل ---------------- */
function barChart(items, { unit = '', ref = null, h = 140 } = {}) {
  if (!items.length) return '<p class="muted small">لا توجد بيانات كافية بعد.</p>';
  const max = Math.max(...items.map(i => i.v), ref || 0) * 1.15;
  const w = 320, bw = Math.min(34, (w - 20) / items.length - 6);
  const step = (w - 20) / items.length;
  const bars = items.map((it, i) => {
    const bh = (it.v / max) * (h - 30);
    const x = w - 10 - step * (i + 1) + (step - bw) / 2; // من اليمين لليسار
    return `<g><rect x="${x}" y="${h - 20 - bh}" width="${bw}" height="${bh}" rx="5" fill="${it.color || 'var(--accent)'}"><title>${it.label}: ${it.v}${unit}</title></rect>
      <text x="${x + bw / 2}" y="${h - 24 - bh}" text-anchor="middle" class="ch-val">${it.v}</text>
      <text x="${x + bw / 2}" y="${h - 5}" text-anchor="middle" class="ch-lbl">${it.label}</text></g>`;
  }).join('');
  const refLine = ref ? `<line x1="10" x2="${w - 10}" y1="${h - 20 - (ref / max) * (h - 30)}" y2="${h - 20 - (ref / max) * (h - 30)}" class="ch-ref"/>` : '';
  return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img">${refLine}${bars}</svg>`;
}

function lineChart(points, { unit = '', marks = [] } = {}) {
  if (points.length < 2) return '<p class="muted small">سجّلي قراءتين على الأقل لعرض الرسم.</p>';
  const w = 320, h = 150, pad = 26;
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys) - 0.1, maxY = Math.max(...ys) + 0.1;
  const X = x => w - 40 - ((x - minX) / (maxX - minX || 1)) * (w - 40 - pad);
  const Y = y => h - pad - ((y - minY) / (maxY - minY || 1)) * (h - pad * 2);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
  const markEls = marks.map(m => `<line x1="${X(m.x)}" x2="${X(m.x)}" y1="${pad - 8}" y2="${h - pad}" stroke="${m.color}" stroke-dasharray="4 3"/><text x="${X(m.x)}" y="${pad - 12}" text-anchor="middle" class="ch-lbl">${m.label}</text>`).join('');
  return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img">
    <text x="${w - 4}" y="${Y(maxY - 0.1) + 4}" class="ch-lbl" text-anchor="end">${(maxY - 0.1).toFixed(1)}</text>
    <text x="${w - 4}" y="${Y(minY + 0.1) + 4}" class="ch-lbl" text-anchor="end">${(minY + 0.1).toFixed(1)}</text>
    ${markEls}
    <path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>
    ${points.map(p => `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="3.5" fill="var(--surface)" stroke="var(--accent)" stroke-width="2"><title>${p.label}: ${p.y}${unit}</title></circle>`).join('')}
  </svg>`;
}

function stats(p, a) {
  const cyc = a.cycles.slice(-12);
  const regular = a.variation ? (a.variation.max - a.variation.min <= 7 ? 'منتظمة' : 'غير منتظمة') : '—';
  const outOfRange = a.avgCycle < 21 || a.avgCycle > 35;
  const sym = frequency(p, 'symptoms').slice(0, 8);
  const moods = frequency(p, 'moods').slice(0, 6);
  const symMax = sym[0]?.[1] || 1, moodMax = moods[0]?.[1] || 1;

  // الحرارة القاعدية للدورة الحالية
  const bbt = [];
  if (a.lastStart) for (let d = new Date(a.lastStart); d <= today(); d = addDays(d, 1)) {
    const e = p.logs[toKey(d)];
    if (e?.bbt) bbt.push({ x: daysBetween(a.lastStart, d) + 1, y: Number(e.bbt), label: `يوم ${daysBetween(a.lastStart, d) + 1}` });
  }
  const ovX = a.lastStart ? daysBetween(a.lastStart, a.ovulation) + 1 : null;
  const weights = Object.entries(p.logs).filter(([k, e]) => e.weight && fromKey(k) >= addDays(today(), -180)).sort()
    .map(([k, e]) => ({ x: fromKey(k).getTime() / DAY_MS, y: Number(e.weight), label: fmt(fromKey(k)) }));

  return `
  <div class="grid2">
    <div class="stat"><div class="stat-label">متوسط طول الدورة</div><div class="stat-value">${a.avgCycle} <small>يوماً</small></div></div>
    <div class="stat"><div class="stat-label">متوسط مدة الحيض</div><div class="stat-value">${a.avgPeriod} <small>أيام</small></div></div>
    <div class="stat"><div class="stat-label">الانتظام</div><div class="stat-value">${regular}</div>${a.variation ? `<div class="small muted">من ${a.variation.min} إلى ${a.variation.max} يوماً</div>` : ''}</div>
    <div class="stat"><div class="stat-label">دورات مسجلة</div><div class="stat-value">${a.cycles.length}</div>${a.cycles.some(c => !c.valid) ? '<div class="small muted">بعضها مستبعد من المتوسط</div>' : ''}</div>
  </div>
  ${a.validCount < 3 ? `<div class="notice soft">تصبح التوقعات أدق بعد تسجيل 3 دورات على الأقل. حتى الآن تعتمد على ${a.validCount ? a.validCount + ' دورة' : 'الإعدادات الافتراضية'}.</div>` : ''}
  ${outOfRange && a.validCount >= 3 ? `<div class="notice">متوسط دورتك خارج المدى المعتاد (21–35 يوماً). قد يفيد مراجعة الطبيبة.</div>` : ''}

  <section class="card"><h3>أطوال الدورات</h3>
    ${barChart(cyc.map(c => ({ v: c.length, label: fmt(c.start, { month: 'short' }), color: c.valid ? 'var(--accent)' : 'var(--muted-2)' })).reverse(), { unit: ' يوم', ref: a.avgCycle })}
    <p class="muted small">الخط المتقطع = المتوسط. الأعمدة الرمادية دورات غير معتادة مستبعدة من الحساب.</p>
  </section>

  <section class="card"><h3>مدة الحيض</h3>
    ${barChart(a.periods.slice(-12).map(pp => ({ v: pp.length, label: fmt(pp.start, { month: 'short' }), color: 'var(--period)' })).reverse(), { unit: ' يوم' })}
  </section>

  <section class="card"><h3>الحرارة القاعدية – الدورة الحالية</h3>
    ${lineChart(bbt, { unit: '°', marks: ovX ? [{ x: ovX, color: 'var(--ovulation)', label: 'إباضة' }] : [] })}
  </section>

  <section class="card"><h3>الوزن – آخر 6 أشهر</h3>${lineChart(weights, { unit: ' كغ' })}</section>

  <section class="card"><h3>الأعراض الأكثر تكراراً</h3>
    ${sym.length ? sym.map(([id, n]) => { const s = SYMPTOMS.find(x => x.id === id) || { label: id, emoji: '' }; return `<div class="hbar"><span>${s.emoji} ${s.label}</span><div><i style="width:${(n / symMax) * 100}%"></i></div><b>${n}</b></div>`; }).join('') : '<p class="muted small">لم تُسجّل أعراض بعد.</p>'}
  </section>

  <section class="card"><h3>المزاج</h3>
    ${moods.length ? moods.map(([id, n]) => { const s = MOODS.find(x => x.id === id) || { label: id, emoji: '' }; return `<div class="hbar"><span>${s.emoji} ${s.label}</span><div><i style="width:${(n / moodMax) * 100}%;background:var(--luteal)"></i></div><b>${n}</b></div>`; }).join('') : '<p class="muted small">لم يُسجّل مزاج بعد.</p>'}
  </section>

  <section class="card"><h3>سجل الدورات</h3>
    ${a.periods.length ? `<table class="tbl"><thead><tr><th>البداية</th><th>الحيض</th><th>طول الدورة</th></tr></thead><tbody>
    ${a.periods.slice().reverse().slice(0, 24).map((pp, i, arr) => {
      const c = a.cycles.find(c => sameDay(c.start, pp.start));
      return `<tr><td>${fmt(pp.start, { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>${days(pp.length)}</td><td>${c ? days(c.length) + (c.valid ? '' : ' ⚠️') : '<span class="muted">جارية</span>'}</td></tr>`;
    }).join('')}</tbody></table>` : '<p class="muted small">لا توجد دورات.</p>'}
  </section>

  <button class="btn wide" data-act="report">📄 تقرير للطبيبة (طباعة / PDF)</button>`;
}

/* ---------------- الإعدادات ---------------- */
function settings(p) {
  const s = p.settings, r = s.reminders;
  const opt = (list, val) => list.map(x => `<option value="${x.id}" ${x.id === val ? 'selected' : ''}>${x.label}</option>`).join('');
  return `
  <section class="card"><h3>الهدف</h3>
    <div class="modes">${MODES.map(m => `<button class="mode ${s.mode === m.id ? 'on' : ''}" data-mode="${m.id}"><strong>${m.label}</strong><span>${m.desc}</span></button>`).join('')}</div>
    ${s.mode === 'pregnancy' ? `<label class="field">أول يوم من آخر دورة قبل الحمل<input type="date" data-set="pregnancyLmp" value="${s.pregnancyLmp || ''}"></label>` : ''}
  </section>

  <section class="card"><h3>إعدادات الدورة</h3>
    <p class="muted small">تُستخدم حتى تُسجّلي دورات كافية، ثم يحسب التطبيق المتوسط تلقائياً.</p>
    <div class="fields">
      <label>طول الدورة<input type="number" min="15" max="60" data-set="cycleLen" value="${s.cycleLen}"></label>
      <label>مدة الحيض<input type="number" min="1" max="12" data-set="periodLen" value="${s.periodLen}"></label>
      <label>المرحلة الأصفرية<input type="number" min="9" max="18" data-set="luteal" value="${s.luteal}"></label>
    </div>
    <label class="field">وسيلة منع الحمل<select data-set="contraception">${opt(CONTRACEPTION, s.contraception)}</select></label>
  </section>

  <section class="card"><h3>التذكيرات</h3>
    ${toggleRow('period', 'قبل موعد الدورة', r.period, `<select data-rem="periodBefore">${[1, 2, 3, 5].map(n => `<option ${r.periodBefore == n ? 'selected' : ''} value="${n}">${days(n)}</option>`).join('')}</select>`)}
    ${toggleRow('fertile', 'بداية نافذة الخصوبة', r.fertile)}
    ${toggleRow('ovulation', 'يوم الإباضة', r.ovulation)}
    ${toggleRow('pill', 'حبة منع الحمل يومياً', r.pill, `<input type="time" data-rem="pillTime" value="${r.pillTime}">`)}
    ${toggleRow('log', 'تذكير التسجيل اليومي', r.log, `<input type="time" data-rem="logTime" value="${r.logTime}">`)}
    ${toggleRow('discreet', 'نص سري للإشعارات', r.discreet, `<input type="text" data-rem="discreetText" value="${esc(r.discreetText)}" maxlength="40">`)}
    <div class="row gap wrap">
      <button class="btn ghost" data-act="notifPerm">تفعيل الإشعارات</button>
      <button class="btn ghost" data-act="exportIcs">📅 إضافة للتقويم (ics)</button>
    </div>
    <p class="muted small">تظهر الإشعارات عند فتح التطبيق. للحصول على تنبيهات حتى والتطبيق مغلق، أضيفي التذكيرات إلى تقويم الهاتف عبر زر «إضافة للتقويم».</p>
  </section>

  <section class="card"><h3>المظهر</h3>
    <div class="seg">${[['auto', 'تلقائي'], ['light', 'فاتح'], ['dark', 'داكن']].map(([id, l]) => `<button class="${state.theme === id ? 'on' : ''}" data-theme="${id}">${l}</button>`).join('')}</div>
    <div class="accents">${Object.entries(ACCENTS).map(([id, a]) => `<button class="sw ${state.accent === id ? 'on' : ''}" data-accent="${id}" style="--c:${a.main};--c2:${a.light}" aria-label="${a.label}" title="${a.label}"></button>`).join('')}</div>
    <label class="row-between field-inline">عرض التاريخ الهجري<button class="switch ${state.hijri ? 'on' : ''}" data-global="hijri" role="switch" aria-checked="${state.hijri}"><span></span></button></label>
    <label class="field">أول أيام الأسبوع<select data-global-sel="weekStart">${[[6, 'السبت'], [0, 'الأحد'], [1, 'الاثنين']].map(([v, l]) => `<option value="${v}" ${state.weekStart == v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  </section>

  ${isIOS && !isStandalone ? `<section class="card ios-guide"><h3>📲 التثبيت على آيفون</h3>
    <ol><li>افتحي هذه الصفحة في <strong>Safari</strong>.</li>
    <li>اضغطي زر المشاركة <svg class="share-ic" viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4M5 12v8h14v-8"/></svg> أسفل الشاشة.</li>
    <li>اختاري «إضافة إلى الشاشة الرئيسية» ثم «إضافة».</li></ol>
    <p class="muted small">بعد التثبيت يعمل التطبيق بملء الشاشة ودون إنترنت، وتُحفظ بياناتك بشكل دائم وتعمل الإشعارات (iOS 16.4 أو أحدث).</p></section>` : ''}

  <section class="card"><h3>الخصوصية والأمان</h3>
    <p class="muted small">🔒 كل بياناتك محفوظة على هذا الجهاز فقط. لا حسابات، لا خوادم، لا إعلانات، ولا مشاركة مع أي طرف.</p>
    <button class="btn ghost wide" data-act="pin">${state.pinHash ? 'تغيير أو إزالة رمز القفل' : 'تعيين رمز قفل (PIN)'}</button>
  </section>

  <section class="card"><h3>المشاركة</h3>
    <p class="muted small">شاركي ملخص الموعد القادم مع الشريك أو الطبيبة كنص، دون مشاركة أي بيانات أخرى.</p>
    <button class="btn ghost wide" data-act="share">مشاركة ملخص الدورة</button>
  </section>

  <section class="card"><h3>النسخ الاحتياطي</h3>
    <div class="row gap wrap">
      <button class="btn ghost" data-act="exportJson">تصدير نسخة كاملة</button>
      <button class="btn ghost" data-act="importJson">استيراد نسخة</button>
      <button class="btn ghost" data-act="exportCsv">تصدير جدول CSV</button>
    </div>
    <input type="file" id="importFile" accept="application/json,.json" hidden>
  </section>

  <section class="card danger"><h3>منطقة الخطر</h3>
    <button class="btn danger wide" data-act="wipeProfile">حذف بيانات هذا الملف</button>
    <button class="btn danger ghost wide" data-act="wipeAll">حذف كل شيء من هذا الجهاز</button>
  </section>

  <p class="disclaimer">هذا التطبيق للمعلومات العامة فقط ولا يُعد تشخيصاً طبياً أو وسيلة لمنع الحمل. استشيري مختصة صحية عند أي قلق.</p>`;
}
const toggleRow = (id, label, on, extra = '') => `
  <div class="toggle-row"><div class="row-between"><span>${label}</span>
  <button class="switch ${on ? 'on' : ''}" data-remt="${id}" role="switch" aria-checked="${!!on}" aria-label="${label}"><span></span></button></div>
  ${extra && on ? `<div class="toggle-extra">${extra}</div>` : ''}</div>`;

/* ---------------- ربط الأحداث ---------------- */
function bindView(p, a) {
  const v = $('#view');
  v.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => actions[b.dataset.act]?.(b, p, a)));
  v.querySelectorAll('.cell[data-day]').forEach(c => c.addEventListener('click', () => {
    const k = c.dataset.day;
    if (ui.editPeriods) {
      const e = entry(k);
      setEntry(k, { flow: isBleed(e) ? '' : 'medium' });
      render();
    } else openLog(k);
  }));
  v.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
    p.settings.mode = b.dataset.mode;
    if (b.dataset.mode === 'pregnancy' && !p.settings.pregnancyLmp && a.lastStart) p.settings.pregnancyLmp = toKey(a.lastStart);
    save(); render();
  }));
  v.querySelectorAll('[data-set]').forEach(inp => inp.addEventListener('change', () => {
    const f = inp.dataset.set;
    let val = inp.value;
    if (inp.type === 'number') {
      val = Math.round(Number(val));
      const min = Number(inp.min), max = Number(inp.max);
      if (!(val >= min && val <= max)) { toast(`القيمة يجب أن تكون بين ${min} و${max}`); inp.value = p.settings[f]; return; }
    }
    p.settings[f] = val; save(); render();
  }));
  v.querySelectorAll('[data-remt]').forEach(b => b.addEventListener('click', () => {
    const f = b.dataset.remt;
    p.settings.reminders[f] = !p.settings.reminders[f];
    if (p.settings.reminders[f] && f !== 'discreet') requestNotif(true);
    save(); render();
  }));
  v.querySelectorAll('[data-rem]').forEach(inp => inp.addEventListener('change', () => {
    p.settings.reminders[inp.dataset.rem] = inp.type === 'select-one' ? Number(inp.value) : inp.value; save();
  }));
  v.querySelectorAll('[data-theme]').forEach(b => b.addEventListener('click', () => { state.theme = b.dataset.theme; save(); render(); }));
  v.querySelectorAll('[data-accent]').forEach(b => b.addEventListener('click', () => { state.accent = b.dataset.accent; save(); render(); }));
  v.querySelectorAll('[data-global]').forEach(b => b.addEventListener('click', () => { state[b.dataset.global] = !state[b.dataset.global]; save(); render(); }));
  v.querySelectorAll('[data-global-sel]').forEach(s => s.addEventListener('change', () => { state[s.dataset.globalSel] = Number(s.value); save(); render(); }));
  const imp = $('#importFile');
  imp && imp.addEventListener('change', () => importJson(imp.files[0]));
}

const actions = {
  logToday: () => openLog(toKey(today())),
  quickMood: (b) => {
    const k = toKey(today()), e = entry(k), set = new Set(e.moods || []);
    set.has(b.dataset.id) ? set.delete(b.dataset.id) : set.add(b.dataset.id);
    setEntry(k, { moods: [...set] }); render();
  },
  pillToday: () => { const k = toKey(today()); setEntry(k, { pill: !entry(k).pill }); render(); },
  togglePeriodToday: (b, p, a) => {
    const t = today(), k = toKey(t);
    if (a.ongoing) return openLog(k); // أثناء الحيض: تسجيل كمية النزيف لليوم
    setEntry(k, { flow: 'medium' });
    toast('تم تسجيل بداية الدورة 🌸');
    render();
  },
  monthPrev: () => { ui.month = new Date(ui.month.getFullYear(), ui.month.getMonth() - 1, 1); render(); },
  monthNext: () => { ui.month = new Date(ui.month.getFullYear(), ui.month.getMonth() + 1, 1); render(); },
  goToday: () => { ui.month = null; render(); },
  editPeriods: () => { ui.editPeriods = !ui.editPeriods; if (!ui.editPeriods) toast('تم حفظ أيام الحيض'); render(); },
  endPregnancy: (b, p) => {
    if (!confirm('إنهاء وضع الحمل والعودة إلى تتبع الدورة؟')) return;
    p.settings.mode = 'track'; p.settings.pregnancyLmp = null; save(); render();
  },
  report: (b, p, a) => printReport(p, a),
  notifPerm: () => requestNotif(false),
  exportIcs: (b, p, a) => exportIcs(p, a),
  pin: () => setupPin(),
  share: (b, p, a) => shareSummary(p, a),
  exportJson: () => download(`bloom-backup-${toKey(today())}.json`, JSON.stringify({ app: 'bloom', version: 1, exported: new Date().toISOString(), data: { ...state, pinHash: null } }, null, 2), 'application/json'),
  importJson: () => $('#importFile').click(),
  exportCsv: (b, p) => exportCsv(p),
  wipeProfile: (b, p) => {
    if (!confirm('سيتم حذف كل سجلات هذا الملف نهائياً. هل أنتِ متأكدة؟')) return;
    p.logs = {}; save(); toast('تم حذف السجلات'); render();
  },
  wipeAll: () => {
    if (!confirm('سيتم حذف جميع الملفات والإعدادات من هذا الجهاز نهائياً ولا يمكن التراجع. متابعة؟')) return;
    localStorage.removeItem(STORE_KEY); state = load(); ui.unlocked = false; render();
  },
};

/* ---------------- البداية (Onboarding) ---------------- */
function showOnboarding(isNew = false) {
  const v = $('#view');
  document.body.classList.add('onboarding');
  const t = toKey(today());
  v.innerHTML = `
  <section class="onb">
    <div class="onb-logo"><img src="icon.svg" alt="" width="72" height="72"></div>
    <h1>${isNew ? 'ملف جديد' : 'مرحباً بكِ في «Bloom»'}</h1>
    <p class="muted">تطبيق خاص لتتبع الدورة. بياناتك تبقى على جهازك فقط.</p>
    <form id="onbForm" class="card">
      <label class="field">الاسم (اختياري)<input name="name" maxlength="24" autocomplete="off"></label>
      <label class="field">متى بدأت آخر دورة؟<input type="date" name="last" max="${t}" required></label>
      <div class="fields">
        <label>مدة الحيض عادةً<input type="number" name="periodLen" min="1" max="12" value="5" required></label>
        <label>طول الدورة عادةً<input type="number" name="cycleLen" min="15" max="60" value="28" required></label>
      </div>
      <div class="field">ما هدفك؟</div>
      <div class="modes">${MODES.map((m, i) => `<label class="mode"><input type="radio" name="mode" value="${m.id}" ${i === 0 ? 'checked' : ''}><strong>${m.label}</strong><span>${m.desc}</span></label>`).join('')}</div>
      <button class="btn wide" type="submit">ابدئي</button>
      ${isNew ? '<button class="btn ghost wide" type="button" id="onbCancel">إلغاء</button>' : `<button class="btn ghost wide" type="button" id="onbImport">لدي نسخة احتياطية</button><input type="file" id="importFile" accept=".json,application/json" hidden>`}
    </form>
    <p class="disclaimer">ليس بديلاً عن الاستشارة الطبية ولا وسيلة لمنع الحمل.</p>
  </section>`;
  $('#onbForm').addEventListener('submit', ev => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const id = 'p' + Date.now().toString(36);
    const settings = defaultSettings();
    settings.periodLen = Number(f.get('periodLen'));
    settings.cycleLen = Number(f.get('cycleLen'));
    settings.mode = f.get('mode');
    const last = fromKey(f.get('last'));
    const logs = {};
    for (let i = 0; i < settings.periodLen; i++) {
      const d = addDays(last, i);
      if (d <= today()) logs[toKey(d)] = { flow: i === 0 || i === settings.periodLen - 1 ? 'light' : 'medium' };
    }
    if (settings.mode === 'pregnancy') settings.pregnancyLmp = f.get('last');
    state.profiles[id] = { name: String(f.get('name') || '').trim(), settings, logs };
    state.activeId = id;
    save();
    document.body.classList.remove('onboarding');
    ui.tab = 'home'; ui.unlocked = true;
    render();
  });
  $('#onbCancel')?.addEventListener('click', () => { document.body.classList.remove('onboarding'); render(); });
  $('#onbImport')?.addEventListener('click', () => $('#importFile').click());
  $('#importFile')?.addEventListener('change', e => importJson(e.target.files[0]));
}

/* ---------------- الملفات الشخصية ---------------- */
function openProfiles() {
  const list = Object.entries(state.profiles);
  openSheet(`<h2>الملفات الشخصية</h2>
    <p class="muted small">يمكن متابعة أكثر من شخص على نفس الجهاز (مثلاً الأم والابنة).</p>
    <div class="plist">${list.map(([id, pr]) => `<div class="pitem ${id === state.activeId ? 'on' : ''}">
      <button class="pbtn" data-pick="${id}"><span class="av">${esc((pr.name || 'د').charAt(0))}</span>${esc(pr.name || 'بدون اسم')}</button>
      <button class="link" data-rename="${id}">تسمية</button>
      ${list.length > 1 ? `<button class="link danger-t" data-del="${id}">حذف</button>` : ''}</div>`).join('')}</div>
    <button class="btn wide" data-new>+ ملف جديد</button>`, sh => {
    sh.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => { state.activeId = b.dataset.pick; save(); closeSheet(); }));
    sh.querySelectorAll('[data-rename]').forEach(b => b.addEventListener('click', () => {
      const pr = state.profiles[b.dataset.rename];
      const n = prompt('الاسم الجديد', pr.name || '');
      if (n !== null) { pr.name = n.trim().slice(0, 24); save(); closeSheet(); }
    }));
    sh.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
      if (!confirm('حذف هذا الملف وكل سجلاته نهائياً؟')) return;
      delete state.profiles[b.dataset.del];
      if (state.activeId === b.dataset.del) state.activeId = Object.keys(state.profiles)[0];
      save(); closeSheet();
    }));
    sh.querySelector('[data-new]').addEventListener('click', () => {
      $('#sheet').classList.remove('open'); $('#overlay').classList.remove('open');
      setTimeout(() => { $('#sheet').hidden = true; $('#overlay').hidden = true; showOnboarding(true); }, 200);
    });
  });
}

/* ---------------- القفل برمز PIN ---------------- */
async function hashPin(pin) {
  const data = new TextEncoder().encode('dawrati:' + pin);
  if (crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 5381; for (const b of data) h = ((h << 5) + h + b) >>> 0; return 'x' + h.toString(16);
}

function keypad(title, onDone, extra = '') {
  return { html: `<div class="lock"><img src="icon.svg" alt="" width="56" height="56"><h2>${title}</h2>
    <div class="pin-dots">${'<i></i>'.repeat(4)}</div>
    <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(k => k === '' ? '<span></span>' : `<button data-k="${k}">${k}</button>`).join('')}</div>${extra}</div>`,
    bind: root => {
      let val = '';
      const dots = $$('.pin-dots i', root);
      const upd = () => dots.forEach((d, i) => d.classList.toggle('on', i < val.length));
      const press = k => {
        if (k === '⌫') val = val.slice(0, -1);
        else if (val.length < 4) val += k;
        upd();
        if (val.length === 4) { const v = val; setTimeout(async () => { const ok = await onDone(v); if (!ok) { val = ''; upd(); root.querySelector('.pin-dots').classList.add('shake'); setTimeout(() => root.querySelector('.pin-dots')?.classList.remove('shake'), 400); } }, 120); }
      };
      $$('[data-k]', root).forEach(b => b.addEventListener('click', () => press(b.dataset.k)));
      keypad._key = ev => { if (/^[0-9]$/.test(ev.key)) press(ev.key); if (ev.key === 'Backspace') press('⌫'); };
      document.addEventListener('keydown', keypad._key);
    } };
}

function showLock() {
  const v = $('#view');
  document.body.classList.add('locked');
  const kp = keypad('أدخلي رمز القفل', async pin => {
    if (await hashPin(pin) === state.pinHash) {
      ui.unlocked = true; document.body.classList.remove('locked');
      document.removeEventListener('keydown', keypad._key);
      render(); return true;
    }
    return false;
  }, `<button class="link" id="forgot">نسيت الرمز؟</button>`);
  v.innerHTML = kp.html; kp.bind(v);
  $('#forgot').addEventListener('click', () => {
    if (confirm('لا يمكن استرجاع الرمز. لإزالته يجب حذف كل البيانات من هذا الجهاز (يمكنك لاحقاً استيراد نسخة احتياطية). متابعة؟')) {
      localStorage.removeItem(STORE_KEY); state = load(); document.body.classList.remove('locked'); render();
    }
  });
}

function setupPin() {
  let first = null;
  const step = (title) => {
    const kp = keypad(title, async pin => {
      if (!first) { first = pin; document.removeEventListener('keydown', keypad._key); $('#sheet').innerHTML = ''; mount(step('أعيدي إدخال الرمز للتأكيد')); return true; }
      if (pin !== first) { toast('الرمزان غير متطابقين'); first = null; document.removeEventListener('keydown', keypad._key); mount(step('أدخلي رمزاً من 4 أرقام')); return true; }
      state.pinHash = await hashPin(pin); save(); ui.unlocked = true;
      document.removeEventListener('keydown', keypad._key);
      toast('تم تفعيل القفل 🔒'); closeSheet(); return true;
    }, state.pinHash ? '<button class="btn danger ghost" id="removePin">إزالة القفل</button>' : '');
    return kp;
  };
  const mount = kp => {
    const sh = $('#sheet');
    sh.innerHTML = `<div class="sheet-handle"></div>${kp.html}`;
    kp.bind(sh);
    $('#removePin')?.addEventListener('click', () => { state.pinHash = null; save(); document.removeEventListener('keydown', keypad._key); toast('تمت إزالة القفل'); closeSheet(); });
  };
  openSheet('', () => {});
  mount(step('أدخلي رمزاً من 4 أرقام'));
}

/* ---------------- التصدير والاستيراد ---------------- */
async function download(name, content, type) {
  const blob = new Blob([content], { type });
  // على آيفون (خاصة عند التثبيت على الشاشة الرئيسية) التنزيل المباشر غير موثوق، فنستخدم قائمة المشاركة
  if (isIOS && navigator.canShare) {
    const file = new File([blob], name, { type });
    if (navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
  }
  const url = URL.createObjectURL(blob);
  const aEl = document.createElement('a');
  aEl.href = url; aEl.download = name; document.body.appendChild(aEl); aEl.click();
  setTimeout(() => { URL.revokeObjectURL(url); aEl.remove(); }, 500);
  toast('تم تجهيز الملف للتنزيل');
}

function importJson(file) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const obj = JSON.parse(r.result);
      const data = (obj.app === 'bloom' || obj.app === 'dawrati') ? obj.data : obj;
      if (!data.profiles || typeof data.profiles !== 'object') throw new Error('bad');
      if (state.activeId && !confirm('سيتم استبدال البيانات الحالية بالنسخة المستوردة. متابعة؟')) return;
      state = migrate(Object.assign(load(), data, { pinHash: state.pinHash }));
      if (!state.profiles[state.activeId]) state.activeId = Object.keys(state.profiles)[0] || null;
      save(); document.body.classList.remove('onboarding'); ui.unlocked = true; toast('تم الاستيراد بنجاح'); render();
    } catch { toast('الملف غير صالح'); }
  };
  r.readAsText(file);
}

function exportCsv(p) {
  const lbl = (list, id) => list.find(x => x.id === id)?.label || id || '';
  const rows = [['التاريخ', 'النزيف', 'الأعراض', 'المزاج', 'الألم', 'الطاقة', 'الإفرازات', 'العلاقة', 'اختبار الإباضة', 'اختبار الحمل', 'الحرارة', 'الوزن', 'النوم', 'الماء', 'الحبة', 'ملاحظات']];
  Object.keys(p.logs).sort().forEach(k => {
    const e = p.logs[k];
    rows.push([k, lbl(FLOWS, e.flow), (e.symptoms || []).map(i => lbl(SYMPTOMS, i)).join('، '), (e.moods || []).map(i => lbl(MOODS, i)).join('، '),
      e.pain ?? '', lbl(ENERGY, e.energy), lbl(MUCUS, e.mucus), lbl(SEX, e.sex), lbl(TEST, e.lh), lbl(TEST, e.preg),
      e.bbt ?? '', e.weight ?? '', e.sleep ?? '', e.water ?? '', e.pill ? 'نعم' : '', e.notes || '']);
  });
  const csv = '﻿' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  download(`bloom-${toKey(today())}.csv`, csv, 'text/csv;charset=utf-8');
}

function exportIcs(p, a) {
  if (!a.lastStart) return toast('لا توجد بيانات كافية');
  const r = p.settings.reminders;
  const secret = r.discreet ? r.discreetText : null;
  const d8 = d => toKey(d).replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const ev = [];
  let uid = 0;
  const add = (date, title, alarmDays = 0) => {
    ev.push(['BEGIN:VEVENT', `UID:bloom-${d8(date)}-${uid++}@local`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d8(date)}`, `DTEND;VALUE=DATE:${d8(addDays(date, 1))}`,
      `SUMMARY:${secret || title}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${secret || title}`, // التنبيه الساعة 9 صباحاً: قبل الموعد بعدد الأيام المحدد أو في يومه
      `TRIGGER:${alarmDays ? `-P${alarmDays - 1}DT15H` : 'PT9H'}`, 'END:VALARM', 'END:VEVENT'].join('\r\n'));
  };
  const starts = a.allStarts.filter(s => s > today()).slice(0, 6);
  starts.forEach(st => {
    add(st, 'موعد الدورة المتوقع', r.periodBefore || 2);
    const ov = addDays(st, a.avgCycle - a.luteal);
    if (r.fertile) add(addDays(ov, -5), 'بداية نافذة الخصوبة');
    if (r.ovulation) add(ov, 'يوم الإباضة المتوقع');
  });
  if (r.pill) {
    const [hh, mm] = r.pillTime.split(':');
    ev.push(['BEGIN:VEVENT', `UID:bloom-pill@local`, `DTSTAMP:${stamp}`, `DTSTART:${d8(today())}T${hh}${mm}00`, 'DURATION:PT5M', 'RRULE:FREQ=DAILY',
      `SUMMARY:${secret || 'تناول حبة منع الحمل'}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${secret || 'حبة اليوم'}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'].join('\r\n'));
  }
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bloom//AR', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n');
  download('bloom-reminders.ics', ics, 'text/calendar;charset=utf-8');
}

async function shareSummary(p, a) {
  if (!a.lastStart) return toast('لا توجد بيانات كافية');
  const ovNext = a.ovulation >= today() ? a.ovulation : addDays(a.nextStart, a.avgCycle - a.luteal);
  const text = `ملخص الدورة${p.name ? ' – ' + p.name : ''}:
• الدورة القادمة المتوقعة: ${fmt(a.nextStart, { weekday: 'long', day: 'numeric', month: 'long' })}
• نافذة الخصوبة: ${fmt(addDays(ovNext, -5))} – ${fmt(addDays(ovNext, 1))}
• متوسط الدورة: ${a.avgCycle} يوماً`;
  try {
    if (navigator.share) await navigator.share({ title: 'ملخص الدورة', text });
    else { await navigator.clipboard.writeText(text); toast('تم نسخ الملخص'); }
  } catch { /* أُلغيت المشاركة */ }
}

function printReport(p, a) {
  const sym = frequency(p, 'symptoms', 365).slice(0, 12);
  const html = `
    <h1>تقرير الدورة الشهرية</h1>
    <p>${p.name ? 'الاسم: ' + esc(p.name) + ' · ' : ''}تاريخ التقرير: ${fmt(today(), { day: 'numeric', month: 'long', year: 'numeric' })}</p>
    <h2>ملخص</h2>
    <table><tr><th>متوسط طول الدورة</th><td>${a.avgCycle} يوماً</td></tr>
    <tr><th>متوسط مدة الحيض</th><td>${a.avgPeriod} أيام</td></tr>
    <tr><th>مدى أطوال الدورات</th><td>${a.variation ? `${a.variation.min}–${a.variation.max} يوماً` : 'غير كافٍ'}</td></tr>
    <tr><th>عدد الدورات المسجلة</th><td>${a.cycles.length}</td></tr>
    <tr><th>آخر دورة بدأت</th><td>${a.lastStart ? fmt(a.lastStart, { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}</td></tr>
    <tr><th>وسيلة منع الحمل</th><td>${CONTRACEPTION.find(c => c.id === p.settings.contraception)?.label}</td></tr></table>
    <h2>الدورات</h2>
    <table><tr><th>البداية</th><th>مدة الحيض</th><th>طول الدورة</th></tr>
    ${a.periods.slice().reverse().slice(0, 12).map(pp => { const c = a.cycles.find(c => sameDay(c.start, pp.start)); return `<tr><td>${fmt(pp.start, { day: 'numeric', month: 'long', year: 'numeric' })}</td><td>${pp.length}</td><td>${c ? c.length : 'جارية'}</td></tr>`; }).join('')}
    </table>
    <h2>الأعراض الأكثر تكراراً (آخر 12 شهراً)</h2>
    <table><tr><th>العرض</th><th>عدد الأيام</th></tr>${sym.map(([id, n]) => `<tr><td>${SYMPTOMS.find(s => s.id === id)?.label || id}</td><td>${n}</td></tr>`).join('') || '<tr><td colspan="2">لا يوجد</td></tr>'}</table>
    <p class="small">أُعدّ هذا التقرير من بيانات سجّلتها المستخدمة بنفسها في تطبيق «Bloom».</p>`;
  $('#printArea').innerHTML = html;
  if (isIOS && isStandalone) {
    // الطباعة غير متاحة داخل تطبيق الشاشة الرئيسية في iOS: نشارك التقرير كملف يمكن طباعته أو حفظه PDF
    const doc = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>تقرير الدورة</title>
      <style>body{font-family:-apple-system,"Geeza Pro",sans-serif;padding:16px;color:#222}table{width:100%;border-collapse:collapse;margin:8px 0 18px}th,td{border:1px solid #bbb;padding:6px;text-align:right}h1{color:#c2387a}</style></head><body>${html}</body></html>`;
    download(`تقرير-الدورة-${toKey(today())}.html`, doc, 'text/html');
    return;
  }
  window.print();
}

/* ---------------- التذكيرات ---------------- */
async function requestNotif(silent) {
  if (!('Notification' in window)) {
    silent || toast(isIOS && !isStandalone ? 'على آيفون: أضيفي التطبيق إلى الشاشة الرئيسية أولاً لتفعيل الإشعارات' : 'المتصفح لا يدعم الإشعارات، استخدمي «إضافة للتقويم»');
    return;
  }
  if (Notification.permission === 'granted') { silent || toast('الإشعارات مفعّلة'); return; }
  const r = await Notification.requestPermission();
  silent || toast(r === 'granted' ? 'تم تفعيل الإشعارات' : 'لم يتم السماح بالإشعارات');
}

function reminderMessages(p, a) {
  const r = p.settings.reminders, msgs = [];
  const t = today(), now = new Date();
  const hm = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const mins = now.getHours() * 60 + now.getMinutes();
  if (p.settings.mode === 'pregnancy' || !a.lastStart) return msgs;
  const left = daysBetween(t, a.nextStart);
  if (r.period && !a.ongoing && left >= 0 && left <= r.periodBefore) msgs.push({ id: 'period', text: left === 0 ? 'قد تبدأ دورتك اليوم 🌸' : `دورتك متوقعة ${daysAfter(left)} 🌸` });
  if (r.period && a.isLate) msgs.push({ id: 'late', text: `الدورة متأخرة ${days(a.lateDays)}` });
  const fs = addDays(a.ovulation, -5);
  if (r.fertile && sameDay(fs, t)) msgs.push({ id: 'fertile', text: 'تبدأ نافذة الخصوبة اليوم' });
  if (r.ovulation && sameDay(a.ovulation, t)) msgs.push({ id: 'ov', text: 'اليوم هو يوم الإباضة المتوقع' });
  if (r.pill && p.settings.contraception === 'pill' && mins >= hm(r.pillTime) && !entry(toKey(t)).pill) msgs.push({ id: 'pill', text: 'لا تنسي حبة اليوم 💊', act: 'pill' });
  if (r.log && mins >= hm(r.logTime) && !p.logs[toKey(t)]) msgs.push({ id: 'log', text: 'لم تسجّلي شيئاً اليوم بعد', act: 'log' });
  return msgs;
}

function renderBanners(a) {
  const p = profile();
  const msgs = reminderMessages(p, a);
  const dismissed = (state.notified['dismiss:' + toKey(today())] || []);
  const guide = isIOS && !isStandalone && !state.iosGuideDismissed ? `<div class="banner soft" data-id="ios">
    <span>📲 ثبّتي «Bloom» على شاشة آيفون: اضغطي <svg class="share-ic" viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4M5 12v8h14v-8"/></svg> مشاركة ثم «إضافة إلى الشاشة الرئيسية»</span>
    <button class="x" aria-label="إغلاق">×</button></div>` : '';
  $('#banners').innerHTML = guide + msgs.filter(m => !dismissed.includes(m.id)).map(m => `<div class="banner" data-id="${m.id}">
    <span>${m.text}</span>${m.act === 'pill' ? '<button class="link" data-b="pill">تم</button>' : m.act === 'log' ? '<button class="link" data-b="log">سجّلي</button>' : ''}<button class="x" aria-label="إغلاق">×</button></div>`).join('');
  $$('#banners .banner').forEach(b => {
    b.querySelector('.x').addEventListener('click', () => {
      if (b.dataset.id === 'ios') { state.iosGuideDismissed = true; save(); b.remove(); return; }
      const key = 'dismiss:' + toKey(today());
      state.notified[key] = [...(state.notified[key] || []), b.dataset.id]; save(); b.remove();
    });
    b.querySelector('[data-b="pill"]')?.addEventListener('click', () => { setEntry(toKey(today()), { pill: true }); render(); });
    b.querySelector('[data-b="log"]')?.addEventListener('click', () => openLog(toKey(today())));
  });
  // إشعار نظامي مرة واحدة يومياً لكل تذكير
  if ('Notification' in window && Notification.permission === 'granted') {
    const k = toKey(today());
    msgs.forEach(m => {
      const nk = `${state.activeId}:${m.id}:${k}`;
      if (state.notified[nk]) return;
      state.notified[nk] = 1;
      const body = p.settings.reminders.discreet ? p.settings.reminders.discreetText : m.text;
      try {
        if (navigator.serviceWorker?.controller) navigator.serviceWorker.ready.then(r => r.showNotification('Bloom', { body, icon: 'icon.svg', tag: m.id }));
        else new Notification('Bloom', { body, icon: 'icon.svg', tag: m.id });
      } catch { /* بعض المتصفحات تمنع الإشعار المباشر */ }
    });
    // تنظيف المفاتيح القديمة
    for (const key of Object.keys(state.notified)) if (!key.includes(k)) delete state.notified[key];
    save();
  }
}

/* ---------------- التشغيل ---------------- */
applyTheme();
{ const h = location.hash.slice(1); if (['home', 'calendar', 'stats', 'settings'].includes(h)) ui.tab = h; }
render();
setInterval(() => { if (state.activeId && (!state.pinHash || ui.unlocked) && $('#sheet').hidden) renderBanners(analyze(profile())); }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.activeId && (!state.pinHash || ui.unlocked)) render(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

// طلب تخزين دائم حتى لا يحذف المتصفح البيانات تلقائياً (مهم في سفاري)
navigator.storage?.persist?.().catch(() => {});

// السحب يميناً ويساراً لتغيير الشهر في التقويم
(() => {
  let x0 = null, y0 = null;
  $('#view').addEventListener('touchstart', e => {
    if (ui.tab !== 'calendar' || !e.target.closest('.cal')) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
  }, { passive: true });
  $('#view').addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) < 50 || Math.abs(dy) > Math.abs(dx)) return;
    // في الواجهة العربية (من اليمين لليسار) الشهر التالي يأتي من اليسار: السحب نحو اليمين = التالي
    ui.month = new Date(ui.month.getFullYear(), ui.month.getMonth() + (dx > 0 ? 1 : -1), 1);
    render();
  }, { passive: true });
})();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
