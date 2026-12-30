'use strict';
/* ===================== Glow Quest ===================== */

// ---------- helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
};
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const diff = (a, b) => Math.round((parse(ymd(b)) - parse(ymd(a))) / 864e5);
const wdOf = d => (d.getDay() + 6) % 7; // 0 = Mon
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const WDS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const WDL = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const fmt = d => `${MON[d.getMonth()]} ${d.getDate()}`;
const buzz = (ms = 12) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
const C = { ret:'var(--violet)', rest:'var(--grey)', keto:'var(--cyan)', exf:'var(--amber)', stamp:'var(--pink)', photo:'var(--blue)', pill:'var(--lime)', sun:'var(--orange)', base:'var(--line)' };

// ---------- state ----------
let start = parse(store.get('gq.start', '2026-12-01'));
let ext = Math.max(0, Math.min(8, parseInt(store.get('gq.ext', '1'), 10) || 0)); // extra weeks of 2-on-1-off before full routine
const fullStartDay = () => 28 + ext * 7;
// Differin breaks: [{from:'YYYY-MM-DD', to:'YYYY-MM-DD'}], inclusive. No Differin during a break,
// then every other night for RERAMP_DAYS before the normal schedule resumes.
const RERAMP_DAYS = 7;
let breaks = [];
try { breaks = JSON.parse(store.get('gq.breaks', '[]')) || []; } catch (e) { breaks = []; }
const saveBreaks = () => { breaks.sort((a, b) => a.from < b.from ? -1 : 1); store.set('gq.breaks', JSON.stringify(breaks)); };
// one-time migration (v6): Dec 2026 under-eye irritation -> break Dec 28-31, ramp-up extended to 2 weeks
if (store.get('gq.mig6', null) === null) {
  if (ymd(start) === '2026-12-01' && !breaks.length) { breaks = [{ from: '2026-12-28', to: '2026-12-31' }]; saveBreaks(); }
  if (ymd(start) === '2026-12-01' && ext < 2) { ext = 2; store.set('gq.ext', '2'); }
  store.set('gq.mig6', '1');
}
function breakState(date) {
  const k = ymd(date);
  if (breaks.some(b => k >= b.from && k <= b.to)) return { kind: 'break' };
  let since = 0;
  for (const b of breaks) { const n = diff(parse(b.to), date); if (n >= 1 && n <= RERAMP_DAYS && (!since || n < since)) since = n; }
  return since ? { kind: 'reramp', since } : { kind: 'none' };
}
const today = () => parse(ymd(new Date()));
let sel = diff(start, today()) >= 0 ? today() : start;
let calPage = 0;
let doneMap = {};
try { doneMap = JSON.parse(store.get('gq.done', '{}')) || {}; } catch (e) { doneMap = {}; }
const saveDone = () => store.set('gq.done', JSON.stringify(doneMap));
const isDone = (date, id) => (doneMap[ymd(date)] || []).includes(id);
function toggleDone(date, id) {
  const k = ymd(date), arr = doneMap[k] || [];
  const i = arr.indexOf(id);
  if (i >= 0) arr.splice(i, 1); else arr.push(id);
  doneMap[k] = arr; saveDone();
  return i < 0;
}

// ---------- the plan ----------
function isRet(d, wd) {
  if (wd === 5) return false;          // Saturday: always rest
  const bs = breakState(addDays(start, d));
  if (bs.kind === 'break') return false;                 // Differin break
  if (bs.kind === 'reramp') return (bs.since - 1) % 2 === 0; // restart: every other night
  if (d < 14) return d % 2 === 0;      // weeks 1–2: every other night
  if (d < fullStartDay()) return (d - 14) % 3 !== 2; // weeks 3–4 (+ any extension): 2 on, 1 off
  return true;                         // week 5+: 6 nights
}
function phase(wk) {
  if (wk <= 2) return 'Ramp-up · every other night';
  if (wk <= 4) return 'Ramp-up · 2 on, 1 off';
  if (wk <= 4 + ext) return 'Ramp-up · 2 on, 1 off (extended)';
  return 'Full routine';
}
// timeline week: during/after an extension, hold on the ramp-up tip, then shift later tips back
const tlWeek = wk => wk <= 4 ? wk : wk <= 4 + ext ? 4 : wk - ext;
const isPhotoDay = d => d >= 0 && d % 28 === 0;
function phaseFor(date, wk) {
  const bs = breakState(date);
  if (bs.kind === 'break') return 'Differin break';
  if (bs.kind === 'reramp') return 'Restarting · every other night';
  return phase(wk);
}
function tipForDate(date, wk) {
  const bs = breakState(date);
  if (bs.kind === 'break') return { t: 'Differin break', p: 'Let the under-eye skin recover. Curél or plain Vaseline under the eyes. Keep vitamin C and Differin away from them.' };
  if (bs.kind === 'reramp') return { t: 'Back on Differin', p: 'Every other night for a week. Curél under the eyes first, Differin a finger-width away. Pause again if it burns.' };
  return tipFor(tlWeek(wk));
}

function plan(date) {
  const d = diff(start, date), wk = Math.floor(d / 7) + 1, wd = wdOf(date);
  const am = [], pm = [], tags = [];
  if (wd === 5) { am.push({ id:'enzyme', e:'🧽', t:'Melano CC enzyme wash', n:'Weekly exfoliation. Skip if your face is irritated', c:'exf' }); tags.push('exf'); }
  else am.push({ id:'rinse', e:'💧', t:'Rinse face with water', n:'Curél wash only if you woke up oily', c:'base' });
  am.push({ id:'vitc', e:'🍋', t:'Melano CC serum', n:'3–4 drops. Stay a finger-width below the eyes', c:'base' });
  am.push({ id:'hyd', e:'🫧', t:'Torriden serum → Anua lotion', n:'Torriden optional. Curél under the eyes', c:'base' });
  am.push({ id:'spf', e:'☀️', t:'Biore sunscreen', n:'2 finger-lengths, face + neck', c:'sun' });
  if (isPhotoDay(d)) { am.push({ id:'photo', e:'📸', t:'Progress photos', n:'Front, left, right, crown. Photos tab', c:'photo' }); tags.push('photo'); }

  if ([0, 2, 4].includes(wd)) { pm.push({ id:'shower', e:'🚿', t:'Shower: Nizoral shampoo', n:'Leave 3–5 min. Wash face with Curél meanwhile', c:'keto' }); tags.push('keto'); }
  else pm.push({ id:'shower', e:'🚿', t:'Shower: regular shampoo', n:'Wash face with Curél foaming wash', c:'base' });
  pm.push({ id:'body', e:'🧴', t:'Cetaphil lotion, body', n:'Right after towelling off, skin still damp', c:'base' });
  if (wd === 6) { pm.push({ id:'stamp', e:'📍', t:'Scalp derma-stamp', n:'Hair dry. 1.0 mm, crown + temples. Alcohol before + after', c:'stamp' }); tags.push('stamp'); }
  if (isRet(d, wd)) { pm.push({ id:'ret', e:'💜', t:'Differin, pea-size', n:'Dry face. Curél under eyes first, stay a finger-width from them', c:'ret' }); tags.unshift('ret'); }
  else { pm.push({ id:'tor', e:'🌊', t:'Torriden toner + serum', n: breakState(date).kind === 'break' ? 'Differin break: let skin recover' : wd === 5 ? 'Rest night: no Differin' : 'No Differin tonight', c:'rest' }); tags.unshift('rest'); }
  pm.push({ id:'cream', e:'🫙', t:'Curél cream', n:'Face + under eyes. Vaseline there if it stings', c:'base' });
  pm.push({ id:'patch', e:'🩹', t:'Pimple patch', n:'Only on active spots', c:'base' });
  pm.push({ id:'pills', e:'💊', t:'Pills', n:'Minoxidil + finasteride + One A Day', c:'pill' });
  return { d, wk, wd, am, pm, tags };
}
function dayRatio(date) {
  const p = plan(date), all = [...p.am, ...p.pm];
  return all.filter(t => isDone(date, t.id)).length / all.length;
}

// ---------- timeline ----------
const TIMELINE = [
  { from:1, to:1,  e:'🚀', t:'Week 1: Launch', p:'Differin every other night. Tightness and a little dryness are normal.' },
  { from:2, to:2,  e:'🛡️', t:'Week 2: Toughening up', p:'Flaky? Put Curél cream on first, then Differin, then cream again.' },
  { from:3, to:4,  e:'⚔️', t:'Weeks 3–4: Adjustment zone', p:'2 nights on, 1 off. Skin is turning over faster; a few surprise spots can pop up and pass.' },
  { from:5, to:6,  e:'🔓', t:'Weeks 5–6: Full routine unlocked', p:'6 Differin nights a week. Skin starts feeling smoother.' },
  { from:7, to:8,  e:'🌱', t:'Weeks 7–8: First wins', p:'Smoother texture and a brighter look start showing here.' },
  { from:9, to:12, e:'✨', t:'Weeks 9–12: Tone shift', p:'Brown spots and red marks look lighter by week 12. Hair shedding should be settling.' },
  { from:13,to:26, e:'🏆', t:'Months 4–6: Evening out', p:'Tone keeps evening out as long as sunscreen stays daily. Crown starts filling in.' },
  { from:27,to:999,e:'👑', t:'Month 6+: Maintenance mode', p:'Judge your hair at month 12. Compare photos and enjoy it.' }
];
const tipFor = wk => TIMELINE.find(x => wk >= x.from && wk <= x.to) || TIMELINE[0];

// ---------- hype ----------
const HYPE_AM = ['Morning done. Out the door.', 'Sunscreen on. Future you says thanks.', 'AM routine complete.', 'Morning: handled.'];
const HYPE_PM = ['Night routine locked in.', 'Repair mode on. Sleep well.', 'PM routine complete.', 'That is how results get built.'];
const HYPE_DAY = ['Perfect day. 100%.', 'Every step done. Clean run.', 'Full clear. Keep stacking days.', 'Discipline wins. 100% today.'];
const pick = a => a[Math.floor(Math.random() * a.length)];
let toastT;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2400);
}

// ---------- confetti ----------
const cv = $('#confetti'), cx = cv.getContext('2d');
let parts = [], raf = 0;
function sizeCanvas() { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; }
addEventListener('resize', sizeCanvas); sizeCanvas();
function confetti(power = 1) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cols = ['#FFFFFF', '#D4D4D4', '#9A9A9A', '#5C5C5C'];
  const n = Math.round(60 * power), W = cv.width, H = cv.height, s = devicePixelRatio;
  for (let i = 0; i < n; i++) {
    const fromLeft = i % 2 === 0;
    parts.push({ x: fromLeft ? 0 : W, y: H * .75, vx: (fromLeft ? 1 : -1) * (6 + Math.random() * 10) * s, vy: -(12 + Math.random() * 14) * s,
      w: (6 + Math.random() * 6) * s, h: (8 + Math.random() * 8) * s, r: Math.random() * 6, vr: (Math.random() - .5) * .4,
      c: cols[i % cols.length], life: 0 });
  }
  if (!raf) raf = requestAnimationFrame(tick);
}
function tick() {
  cx.clearRect(0, 0, cv.width, cv.height);
  const s = devicePixelRatio;
  parts.forEach(p => { p.vy += .45 * s; p.vx *= .985; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.life++;
    cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c; cx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.cos(p.life * .15)); cx.restore(); });
  parts = parts.filter(p => p.y < cv.height + 50 && p.life < 400);
  raf = parts.length ? requestAnimationFrame(tick) : 0;
  if (!raf) cx.clearRect(0, 0, cv.width, cv.height);
}

// ---------- tabs ----------
let tab = 'today';
function go(t) {
  tab = t;
  $$('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
  $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + t));
  render(); scrollTo({ top: 0 });
}
$$('.tabbar button').forEach(b => b.addEventListener('click', () => { buzz(8); go(b.dataset.tab); }));
function render() {
  if (tab === 'today') renderToday();
  if (tab === 'calendar') renderCalendar();
  if (tab === 'photos') renderPhotos();
  if (tab === 'progress') renderProgress();
}

// ---------- TODAY ----------
const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
function taskHTML(t) {
  return `<li class="task ${isDone(sel, t.id) ? 'done' : ''}" data-k="${t.c}" data-id="${t.id}" role="checkbox" aria-checked="${isDone(sel, t.id)}" tabindex="0">
    <span class="bar"></span><span class="box">${CHECK}</span>
    <span class="txt"><div class="t">${t.t}</div><div class="n">${t.n}</div></span>${['ret','keto','stamp','exf','photo'].includes(t.c) ? `<span class="tag">${{ret:'Differin',keto:'Nizoral',stamp:'Scalp',exf:'Weekly',photo:'Photos'}[t.c]}</span>` : ''}</li>`;
}
function renderToday() {
  const el = $('#view-today'), td = today();
  if (diff(start, sel) < 0) sel = start;
  const p = plan(sel), tip = tipForDate(sel, p.wk);
  const all = [...p.am, ...p.pm], done = all.filter(t => isDone(sel, t.id)).length, pct = Math.round(done / all.length * 100);
  const amDone = p.am.every(t => isDone(sel, t.id)), pmDone = p.pm.every(t => isDone(sel, t.id));
  const isToday = diff(sel, td) === 0;
  const ringMsg = pct === 100 ? ['Perfect day', 'Every step done'] : pct >= 50 ? ['Over halfway', `${all.length - done} steps to go`] : pct > 0 ? ['Good start', `${all.length - done} steps to go`] : [isToday ? 'Let’s get it' : 'Plan for this day', `${all.length} steps`];
  el.innerHTML = `
    <div class="hero">
      <div><h1>${isToday ? 'Today' : WDL[p.wd]}</h1><div class="sub">${isToday ? WDL[p.wd] + ', ' : ''}${fmt(sel)} · Week ${p.wk} · Day ${p.d + 1}</div>
        <div style="margin-top:8px"><span class="chip v">${phaseFor(sel, p.wk)}</span></div></div>
      <div class="daynav"><button class="icon-btn" id="dPrev" aria-label="Previous day">‹</button>${isToday ? '' : '<button class="icon-btn" id="dToday" aria-label="Today">●</button>'}<button class="icon-btn" id="dNext" aria-label="Next day">›</button></div>
    </div>
    <div class="ringwrap"><div class="ring" style="--p:${pct}"><span>${pct}%</span></div><div class="msg"><b>${ringMsg[0]}</b><span>${ringMsg[1]}</span></div></div>
    <div class="card tip"><div class="eyebrow">This week</div><b>${tip.t}</b><p>${tip.p}</p></div>
    <div class="card"><div class="sect-head"><h2>Morning</h2><span class="count">${p.am.filter(t => isDone(sel, t.id)).length}/${p.am.length}</span></div>
      <ul class="tasks" data-sect="am">${p.am.map(taskHTML).join('')}</ul>${amDone ? '<div class="sect-done">Morning cleared ✓</div>' : ''}</div>
    <div class="card"><div class="sect-head"><h2>Night</h2><span class="count">${p.pm.filter(t => isDone(sel, t.id)).length}/${p.pm.length}</span></div>
      <ul class="tasks" data-sect="pm">${p.pm.map(taskHTML).join('')}</ul>${pmDone ? '<div class="sect-done">Night cleared ✓</div>' : ''}</div>`;
  $$('.task', el).forEach(li => {
    const act = () => {
      const sect = li.closest('.tasks').dataset.sect;
      const nowDone = toggleDone(sel, li.dataset.id);
      buzz(nowDone ? 15 : 6);
      const p2 = plan(sel);
      const secAll = (sect === 'am' ? p2.am : p2.pm).every(t => isDone(sel, t.id));
      const dayAll = [...p2.am, ...p2.pm].every(t => isDone(sel, t.id));
      renderToday();
      const fresh = $(`.task[data-id="${li.dataset.id}"]`, el); if (fresh && nowDone) fresh.classList.add('pop');
      if (nowDone && dayAll) { confetti(1.6); buzz([20, 40, 20]); toast(pick(HYPE_DAY)); }
      else if (nowDone && secAll) { confetti(.8); toast(pick(sect === 'am' ? HYPE_AM : HYPE_PM)); }
    };
    li.addEventListener('click', act);
    li.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
  });
  $('#dPrev', el).onclick = () => { const x = addDays(sel, -1); if (diff(start, x) >= 0) { sel = x; renderToday(); } else toast('That’s before Day 1'); };
  $('#dNext', el).onclick = () => { sel = addDays(sel, 1); renderToday(); };
  const t = $('#dToday', el); if (t) t.onclick = () => { sel = diff(start, td) >= 0 ? td : start; renderToday(); };
}

// ---------- CALENDAR ----------
const LEGEND = [['ret', 'Differin'], ['rest', 'No Differin'], ['keto', 'Nizoral'], ['exf', 'Exfoliate'], ['stamp', 'Derma-stamp'], ['photo', 'Photos']];
function calStart() { return addDays(start, -wdOf(start)); }
function renderCalendar() {
  const el = $('#view-calendar'), td = today(), base = addDays(calStart(), calPage * 56), w0 = calPage * 8 + 1;
  let g = WDS.map(w => `<div class="wd">${w}</div>`).join('');
  for (let w = 0; w < 8; w++) {
    const wk = w0 + w;
    const fw = 5 + ext;
    const band = wk === 1 ? 'Weeks 1–2 · Every other night' : wk === 3 ? `Weeks 3–${fw - 1} · 2 on, 1 off` : wk === fw ? `Week ${fw}+ · Full routine` : '';
    if (band) g += `<div class="band">${band}</div>`;
    for (let i = 0; i < 7; i++) {
      const date = addDays(base, w * 7 + i), d = diff(start, date);
      const first = date.getDate() === 1 || (w === 0 && i === 0);
      if (d < 0) { g += `<div class="cell off"><span class="num">${date.getDate()}</span></div>`; continue; }
      const p = plan(date), cls = ['cell'];
      if (diff(date, td) === 0) cls.push('today');
      if (dayRatio(date) === 1) cls.push('perfect');
      g += `<div class="${cls.join(' ')}" data-d="${ymd(date)}" role="button" tabindex="0"><span class="num">${date.getDate()}</span>${first ? `<span class="mo">${MON[date.getMonth()]}</span>` : ''}
        <span class="dots">${p.tags.map(t => `<i class="dot t-${t}"></i>`).join('')}</span></div>`;
    }
  }
  el.innerHTML = `
    <div class="hero"><div><h1>Calendar</h1><div class="sub">Tap a day to open its checklist</div></div></div>
    <div class="card">
      <div class="calnav"><button class="icon-btn" id="cPrev" ${calPage === 0 ? 'disabled style="opacity:.3"' : ''} aria-label="Previous">‹</button>
        <h2 style="margin:0">Weeks ${w0}–${w0 + 7}</h2><button class="icon-btn" id="cNext" aria-label="Next">›</button></div>
      <div class="legend">${LEGEND.map(([k, l]) => `<span><i class="dot t-${k}"></i>${l}</span>`).join('')}</div>
      <div class="cal">${g}</div>
    </div>`;
  $$('.cell[data-d]', el).forEach(c => { const f = () => { buzz(8); sel = parse(c.dataset.d); go('today'); }; c.onclick = f; c.onkeydown = e => { if (e.key === 'Enter') f(); }; });
  $('#cPrev', el).onclick = () => { if (calPage > 0) { calPage--; renderCalendar(); } };
  $('#cNext', el).onclick = () => { calPage++; renderCalendar(); };
}

// ---------- PROGRESS ----------
function renderProgress() {
  const el = $('#view-progress'), td = today(), elapsed = Math.max(0, diff(start, td));
  const weeks = Math.max(12, Math.ceil((elapsed + 1) / 7) + 2);
  const base = calStart();
  let perfect = 0, steps = 0, ratios = [];
  for (let d = 0; d <= elapsed; d++) { const dt = addDays(start, d), r = dayRatio(dt); ratios.push(r); if (r === 1) perfect++; steps += (doneMap[ymd(dt)] || []).length; }
  const last7 = ratios.slice(-7), wkRate = last7.length ? Math.round(last7.reduce((a, b) => a + b, 0) / last7.length * 100) : 0;
  let heat = '';
  for (let i = 0; i < weeks * 7; i++) {
    const dt = addDays(base, i), d = diff(start, dt);
    let cls = '';
    if (d < 0) cls = 'fut';
    else if (diff(dt, td) > 0) cls = 'fut';
    else { const r = dayRatio(dt); cls = r === 1 ? 'l4' : r >= .66 ? 'l3' : r >= .33 ? 'l2' : r > 0 ? 'l1' : ''; }
    if (diff(dt, td) === 0) cls += ' now';
    heat += `<i class="${cls}" title="${ymd(dt)}"></i>`;
  }
  const wkNow = tlWeek(Math.floor(elapsed / 7) + 1);
  el.innerHTML = `
    <div class="hero"><div><h1>Progress</h1><div class="sub">Day ${elapsed + 1} of your glow-up</div></div></div>
    <div class="stats">
      <div class="stat"><b>${perfect}</b><span>Perfect days</span></div>
      <div class="stat"><b>${wkRate}%</b><span>Last 7 days</span></div>
      <div class="stat"><b>${steps}</b><span>Steps done</span></div>
    </div>
    <div class="card"><h2>Consistency</h2>
      <div class="heatwrap"><div class="heatlabels">${WDS.map((w, i) => `<span>${i % 2 === 0 ? w : ''}</span>`).join('')}</div><div class="heat">${heat}</div></div>
      <div class="scale">less <i class="h0"></i><i class="h1"></i><i class="h2"></i><i class="h3"></i><i class="h4"></i> perfect</div>
    </div>
    <div class="card"><h2>The road ahead</h2><ul class="tl">${TIMELINE.map(x => `<li class="${wkNow > x.to ? 'past' : wkNow >= x.from ? 'now' : ''}"><b>${x.t}</b><p>${x.p}</p></li>`).join('')}</ul></div>
    <div class="card kit"><h2>Your kit</h2>
      <div><b>Morning</b>Melano CC serum · Torriden serum · Anua Heartleaf lotion · Biore UV Aqua Rich</div>
      <div><b>Night</b>Curél foaming wash · Differin gel · Curél cream · Torriden toner · VT spot patches</div>
      <div><b>Shower + body</b>Nizoral shampoo · Cetaphil moisturizing lotion</div>
      <div><b>Weekly</b>Melano CC enzyme wash (Sat) · REXON derma-stamp + 75% alcohol (Sun)</div>
      <div><b>Pills, nightly</b>Minoxidil · finasteride · One A Day Men’s</div>
    </div>
    <div class="card"><h2>Settings</h2>
      <div class="setrow"><label for="startIn">Day 1</label><input type="date" id="startIn" value="${ymd(start)}" style="max-width:180px"></div>
      <p class="small">Changing Day 1 restarts the ramp-up. Your ticks and photos are kept.</p>
      <div class="setrow" style="margin-top:14px"><label>Extend ramp-up</label>
        <span class="stepper"><button class="icon-btn" id="extMinus" aria-label="Shorter">−</button><b id="extVal">${ext} wk</b><button class="icon-btn" id="extPlus" aria-label="Longer">+</button></span></div>
      <p class="small">Adds weeks of 2 on, 1 off if your skin needs more time. Full routine starts ${fmt(addDays(start, fullStartDay()))}.</p>
      <div class="setrow" style="margin-top:14px"><label>Differin breaks</label></div>
      ${breaks.length ? breaks.map((b, i) => `<div class="setrow"><span>${fmt(parse(b.from))}${b.to !== b.from ? ' – ' + fmt(parse(b.to)) : ''}</span><button class="pill-btn" data-brk="${i}">Remove</button></div>`).join('') : '<p class="small">None</p>'}
      <div class="selrow"><input type="date" id="brkFrom" aria-label="Break start" value="${ymd(today())}"><input type="date" id="brkTo" aria-label="Break end"></div>
      <button class="pill-btn" id="brkAdd">Add break</button>
      <p class="small">No Differin on break days, then every other night for a week before the normal schedule picks back up. Use it when skin burns or peels.</p>
    </div>`;
  $$('[data-brk]', el).forEach(b => b.onclick = () => { breaks.splice(+b.dataset.brk, 1); saveBreaks(); toast('Break removed'); renderProgress(); });
  $('#brkAdd', el).onclick = () => {
    const f = $('#brkFrom', el).value, t = $('#brkTo', el).value || f;
    if (!f) return toast('Pick a start date');
    if (t < f) return toast('End date is before start');
    breaks.push({ from: f, to: t }); saveBreaks(); toast(`Break added. Differin resumes ${fmt(addDays(parse(t), 1))}`); renderProgress();
  };
  const setExt = v => { ext = Math.max(0, Math.min(8, v)); store.set('gq.ext', String(ext)); toast(`Full routine starts ${fmt(addDays(start, fullStartDay()))}`); renderProgress(); };
  $('#extMinus', el).onclick = () => setExt(ext - 1);
  $('#extPlus', el).onclick = () => setExt(ext + 1);
  const si = $('#startIn', el);
  si.onchange = () => { if (!si.value) return; start = parse(si.value); store.set('gq.start', si.value); sel = diff(start, today()) >= 0 ? today() : start; calPage = 0; toast('Day 1 set to ' + fmt(start)); renderProgress(); };
}

// ---------- PHOTOS (IndexedDB) ----------
const ANGLES = [
  { id:'front', l:'Front', g:'Face the camera, eyes level, hair back' },
  { id:'left',  l:'Left',  g:'Turn so your left cheek faces the camera' },
  { id:'right', l:'Right', g:'Turn so your right cheek faces the camera' },
  { id:'crown', l:'Crown', g:'Rear camera + timer, hold it above your crown' }
];
let dbP;
function db() {
  if (!dbP) dbP = new Promise((res, rej) => {
    const r = indexedDB.open('glowquest', 1);
    r.onupgradeneeded = () => { const s = r.result.createObjectStore('photos', { keyPath: 'id' }); s.createIndex('angle', 'angle'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbP;
}
async function dbAll() { const d = await db(); return new Promise((res, rej) => { const q = d.transaction('photos').objectStore('photos').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error); }); }
async function dbPut(o) { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('photos', 'readwrite'); t.objectStore('photos').put(o); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
async function dbDel(id) { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('photos', 'readwrite'); t.objectStore('photos').delete(id); t.oncomplete = res; t.onerror = () => rej(t.error); }); }

let photos = [], urls = new Map();
const urlFor = p => { if (!urls.has(p.id)) urls.set(p.id, URL.createObjectURL(p.blob)); return urls.get(p.id); };
async function loadPhotos() { try { photos = (await dbAll()).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.ts - b.ts); } catch (e) { photos = []; } }
const byAngle = a => photos.filter(p => p.angle === a);
const latest = a => { const l = byAngle(a); return l[l.length - 1]; };

let cmpAngle = 'front', cmpA = null, cmpB = null;
async function renderPhotos() {
  await loadPhotos();
  const el = $('#view-photos'), td = today(), d = diff(start, td);
  const nextIn = d < 0 ? -d : (28 - (d % 28)) % 28;
  const todayDone = ANGLES.every(a => photos.some(p => p.angle === a.id && p.date === ymd(td)));
  const cta = todayDone ? ['🎉', 'Today’s photos are in', 'Nice. Compare them below.'] :
    nextIn === 0 ? ['📸', 'Photo day!', '4 angles, about 2 minutes'] : ['🗓️', `Next photo day in ${nextIn} day${nextIn === 1 ? '' : 's'}`, 'You can still snap a set anytime'];
  const list = byAngle(cmpAngle);
  if (!list.find(p => p.id === cmpA)) cmpA = list[0] ? list[0].id : null;
  if (!list.find(p => p.id === cmpB) || (cmpB === cmpA && list.length > 1)) cmpB = list.length ? list[list.length - 1].id : null;
  const opt = sel => list.map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${fmt(parse(p.date))}${list.filter(q => q.date === p.date).length > 1 ? ' #' + (list.filter(q => q.date === p.date).indexOf(p) + 1) : ''}</option>`).join('');
  const A = list.find(p => p.id === cmpA), B = list.find(p => p.id === cmpB);

  el.innerHTML = `
    <div class="hero"><div><h1>Photos</h1><div class="sub">Stored only on this phone · ${photos.length} photo${photos.length === 1 ? '' : 's'}</div></div></div>
    <div class="card photo-cta"><div class="txt"><b>${cta[1]}</b><span>${cta[2]}</span></div><button class="btn-primary" id="startSession">${todayDone ? 'Retake' : 'Start'}</button></div>
    <div class="card photo-cta"><div class="txt"><b>Add past photos</b><span>From your gallery, saved on the day they were taken</span></div><label class="pill-btn file-btn">Choose<input type="file" id="pastFiles" accept="image/*" multiple hidden></label></div>

    <div class="card"><h2>Before / after</h2>
      <div class="angles">${ANGLES.map(a => `<button class="pill-btn ${a.id === cmpAngle ? 'on' : ''}" data-ang="${a.id}">${a.l}</button>`).join('')}</div>
      ${list.length < 2 ? `<div class="empty">Take at least 2 ${ANGLES.find(a => a.id === cmpAngle).l.toLowerCase()} photos on different days to compare.</div>` : `
      <div class="selrow"><select id="selA" aria-label="Before">${opt(cmpA)}</select><select id="selB" aria-label="After">${opt(cmpB)}</select></div>
      <div class="compare" id="cmp"><img src="${urlFor(A)}" alt="Before"><img class="after" src="${urlFor(B)}" alt="After"><div class="handle"></div>
        <span class="lbl l">${fmt(parse(A.date))}</span><span class="lbl r">${fmt(parse(B.date))}</span></div>`}
    </div>

    <div class="card"><h2>All photos</h2>
      ${ANGLES.map(a => { const l = byAngle(a.id); return `<div class="rowlabel"><span>${a.l}</span><span class="small">${l.length}</span></div>
        ${l.length ? `<div class="strip">${l.map(p => `<div class="thumb" data-id="${p.id}"><img src="${urlFor(p)}" alt="${a.l} ${p.date}" loading="lazy"><span>${fmt(parse(p.date))}</span></div>`).join('')}</div>` : '<div class="empty">None yet</div>'}`; }).join('')}
    </div>

    <div class="card"><h2>Backup</h2>
      <p class="small" style="margin-top:0">Photos live only in this app. Clearing Chrome’s site data or uninstalling deletes them, so back up after each photo day.</p>
      <button class="btn-primary" id="exportBtn" ${photos.length ? '' : 'disabled style="opacity:.4"'}>Download all photos (.zip)</button>
    </div>`;

  $('#startSession', el).onclick = () => startSession();
  $$('[data-ang]', el).forEach(b => b.onclick = () => { cmpAngle = b.dataset.ang; cmpA = cmpB = null; renderPhotos(); });
  const sa = $('#selA', el), sb = $('#selB', el);
  if (sa) { sa.onchange = () => { cmpA = sa.value; renderPhotos(); }; sb.onchange = () => { cmpB = sb.value; renderPhotos(); }; bindCompare($('#cmp', el)); }
  $$('.thumb', el).forEach(t => t.onclick = () => openViewer(t.dataset.id));
  $('#exportBtn', el).onclick = exportZip;
  $('#pastFiles', el).onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) openImporter(fs); };
}
function bindCompare(box) {
  const after = $('.after', box), h = $('.handle', box);
  const set = x => { const r = box.getBoundingClientRect(); const p = Math.min(100, Math.max(0, (x - r.left) / r.width * 100)); after.style.clipPath = `inset(0 0 0 ${p}%)`; h.style.left = p + '%'; };
  let drag = false;
  box.addEventListener('pointerdown', e => { drag = true; box.setPointerCapture(e.pointerId); set(e.clientX); });
  box.addEventListener('pointermove', e => { if (drag) set(e.clientX); });
  box.addEventListener('pointerup', () => drag = false);
  box.addEventListener('pointercancel', () => drag = false);
}

// viewer
let viewing = null;
function openViewer(id) {
  const p = photos.find(x => x.id === id); if (!p) return;
  viewing = p; $('#viewerImg').src = urlFor(p);
  $('#viewerTitle').textContent = `${ANGLES.find(a => a.id === p.angle).l} · ${fmt(parse(p.date))}`;
  $('#viewerAngle').innerHTML = ANGLES.map(a => `<option value="${a.id}" ${a.id === p.angle ? 'selected' : ''}>${a.l}</option>`).join('');
  $('#viewerDate').value = p.date; $('#viewerDate').max = ymd(today());
  $('#viewer').classList.remove('hidden');
}
$('#viewerSave').onclick = async () => {
  if (!viewing) return;
  const date = $('#viewerDate').value, angle = $('#viewerAngle').value;
  if (!date) return toast('Pick a date');
  if (date === viewing.date && angle === viewing.angle) { $('#viewer').classList.add('hidden'); return; }
  try { await dbPut({ ...viewing, date, angle }); toast('Photo updated'); } catch (e) { toast('Could not save'); }
  $('#viewer').classList.add('hidden'); renderPhotos();
};
$('#viewerClose').onclick = () => $('#viewer').classList.add('hidden');
$('#viewerDelete').onclick = () => {
  $('#confirmText').textContent = 'Delete this photo? This can’t be undone.';
  $('#confirm').classList.remove('hidden');
};
$('#confirmNo').onclick = () => $('#confirm').classList.add('hidden');
$('#confirmYes').onclick = async () => {
  $('#confirm').classList.add('hidden');
  if (viewing) { await dbDel(viewing.id); urls.delete(viewing.id); viewing = null; }
  $('#viewer').classList.add('hidden'); toast('Photo deleted'); renderPhotos();
};

// ---------- past photo importer ----------
async function exifDate(file) {
  try {
    const buf = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (buf.getUint16(0) !== 0xFFD8) return null;
    let off = 2;
    while (off + 4 < buf.byteLength) {
      const marker = buf.getUint16(off), len = buf.getUint16(off + 2);
      if (marker === 0xFFE1 && buf.getUint32(off + 4) === 0x45786966) { // "Exif"
        const t = off + 10, le = buf.getUint16(t) === 0x4949;
        const u16 = o => buf.getUint16(t + o, le), u32 = o => buf.getUint32(t + o, le);
        const readStr = (o, n) => { let r = ''; for (let i = 0; i < n - 1; i++) r += String.fromCharCode(buf.getUint8(t + o + i)); return r; };
        const scan = (ifd, want) => { const n = u16(ifd); for (let i = 0; i < n; i++) { const e = ifd + 2 + i * 12; if (u16(e) === want) return e; } return null; };
        const ifd0 = u32(4);
        let str = null;
        const exifPtr = scan(ifd0, 0x8769);
        if (exifPtr) { const sub = u32(exifPtr + 8), e = scan(sub, 0x9003); if (e) str = readStr(u32(e + 8), u32(e + 4)); }
        if (!str) { const e = scan(ifd0, 0x0132); if (e) str = readStr(u32(e + 8), u32(e + 4)); }
        const m = str && str.match(/^(\d{4}):(\d{2}):(\d{2})/);
        return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
      }
      if ((marker & 0xFF00) !== 0xFF00) break;
      off += 2 + len;
    }
  } catch (e) {}
  return null;
}
async function shrink(file) {
  try {
    let src;
    try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) { src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); }); }
    const w = src.width, h = src.height, k = Math.min(1, 1600 / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(b => r(b || file), 'image/jpeg', .9));
  } catch (e) { return file; }
}
let pending = [];
async function openImporter(files) {
  const max = ymd(today());
  pending = [];
  for (const f of files) {
    let date = await exifDate(f);
    if (!date && f.lastModified) date = ymd(new Date(f.lastModified));
    if (!date || date > max) date = max;
    pending.push({ file: f, url: URL.createObjectURL(f), date, angle: 'front' });
  }
  renderImporter(); $('#importer').classList.remove('hidden');
}
function renderImporter() {
  const max = ymd(today());
  $('#impList').innerHTML = pending.map((p, i) => `
    <div class="imp-item" data-i="${i}">
      <img src="${p.url}" alt="">
      <div class="imp-fields">
        <div class="angles">${ANGLES.map(a => `<button class="pill-btn ${a.id === p.angle ? 'on' : ''}" data-ang="${a.id}">${a.l}</button>`).join('')}</div>
        <input type="date" value="${p.date}" max="${max}" aria-label="Date taken">
        <button class="imp-remove" aria-label="Remove">Remove</button>
      </div>
    </div>`).join('') || '<div class="empty">No photos selected.</div>';
  $$('.imp-item').forEach(row => {
    const i = +row.dataset.i;
    $$('[data-ang]', row).forEach(b => b.onclick = () => { pending[i].angle = b.dataset.ang; renderImporter(); });
    $('input[type=date]', row).onchange = e => { pending[i].date = e.target.value; };
    $('.imp-remove', row).onclick = () => { pending.splice(i, 1); renderImporter(); };
  });
  $('#impSave').textContent = pending.length ? `Save ${pending.length} photo${pending.length === 1 ? '' : 's'}` : 'Save photos';
}
$('#impClose').onclick = () => { $('#importer').classList.add('hidden'); pending = []; };
$('#impSave').onclick = async () => {
  if (!pending.length) return;
  if (pending.some(p => !p.date)) return toast('Every photo needs a date');
  const btn = $('#impSave'); btn.disabled = true; btn.textContent = 'Saving…';
  let n = 0;
  for (const [i, p] of pending.entries()) {
    try { const blob = await shrink(p.file); await dbPut({ id: `${p.date}_${p.angle}_${Date.now()}_${i}`, date: p.date, angle: p.angle, ts: Date.now() + i, blob }); n++; } catch (e) {}
  }
  btn.disabled = false; pending = [];
  $('#importer').classList.add('hidden');
  toast(n ? `Added ${n} photo${n === 1 ? '' : 's'}` : 'Could not save photos');
  if (n) buzz(15);
  renderPhotos();
};

// ---------- camera session ----------
let stream = null, facing = 'user', sessionQueue = [], curAngle = null, shotBlob = null, timerOn = false;
async function startSession() {
  sessionQueue = ANGLES.map(a => a.id);
  $('#camera').classList.remove('hidden');
  nextAngle();
}
function nextAngle() {
  if (!sessionQueue.length) { closeCamera(); confetti(1.4); toast('Photo set saved'); renderPhotos(); return; }
  curAngle = sessionQueue.shift();
  const a = ANGLES.find(x => x.id === curAngle);
  facing = curAngle === 'crown' ? 'environment' : 'user';
  timerOn = curAngle === 'crown';
  $('#camTimer').textContent = timerOn ? '3s timer: on' : '3s timer';
  $('#camTitle').textContent = `${a.l} (${4 - sessionQueue.length}/4)`;
  $('#camGuide').textContent = a.g;
  const g = latest(curAngle), ghost = $('#camGhost');
  if (g) { ghost.src = urlFor(g); ghost.classList.remove('hidden'); } else ghost.classList.add('hidden');
  showShoot(); openStream();
}
async function openStream() {
  stopStream();
  const v = $('#camVideo');
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1440 }, height: { ideal: 1920 } }, audio: false });
    v.srcObject = stream; v.classList.toggle('mirror', facing === 'user'); v.classList.remove('hidden');
  } catch (e) {
    v.classList.add('hidden');
    $('#camGuide').textContent = 'Camera blocked. Use Upload, or allow camera access';
  }
}
function stopStream() { if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } }
function closeCamera() { stopStream(); $('#camera').classList.add('hidden'); }
function showShoot() { $('#camShot').classList.add('hidden'); $('#camRowShoot').classList.remove('hidden'); $('#camRowReview').classList.add('hidden'); shotBlob = null; }
function showReview(blob) {
  shotBlob = blob; const img = $('#camShot'); img.src = URL.createObjectURL(blob); img.classList.remove('hidden');
  $('#camRowShoot').classList.add('hidden'); $('#camRowReview').classList.remove('hidden');
}
function capture() {
  const v = $('#camVideo'); if (!stream || !v.videoWidth) return;
  const box = $('.cam-stage').getBoundingClientRect(), ar = box.width / box.height;
  let sw = v.videoWidth, sh = v.videoHeight, sx = 0, sy = 0;
  if (sw / sh > ar) { const nw = sh * ar; sx = (sw - nw) / 2; sw = nw; } else { const nh = sw / ar; sy = (sh - nh) / 2; sh = nh; }
  const scale = Math.min(1, 1600 / Math.max(sw, sh));
  const c = document.createElement('canvas'); c.width = Math.round(sw * scale); c.height = Math.round(sh * scale);
  const g = c.getContext('2d');
  if (facing === 'user') { g.translate(c.width, 0); g.scale(-1, 1); }
  g.drawImage(v, sx, sy, sw, sh, 0, 0, c.width, c.height);
  buzz(25);
  c.toBlob(b => b && showReview(b), 'image/jpeg', .9);
}
$('#camShutter').onclick = () => {
  if (!timerOn) return capture();
  let n = 3; const el = $('#camCount'); el.textContent = n; el.classList.remove('hidden');
  const iv = setInterval(() => { n--; if (n <= 0) { clearInterval(iv); el.classList.add('hidden'); capture(); } else { el.textContent = n; buzz(10); } }, 1000);
};
$('#camTimer').onclick = () => { timerOn = !timerOn; $('#camTimer').textContent = timerOn ? '3s timer: on' : '3s timer'; };
$('#camFlip').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; openStream(); };
$('#camClose').onclick = () => { closeCamera(); renderPhotos(); };
$('#camRetake').onclick = showShoot;
$('#camKeep').onclick = async () => {
  if (!shotBlob) return;
  const date = ymd(today());
  try { await dbPut({ id: `${date}_${curAngle}_${Date.now()}`, date, angle: curAngle, ts: Date.now(), blob: shotBlob }); buzz(15); }
  catch (e) { toast('Could not save photo'); }
  await loadPhotos(); nextAngle();
};
$('#ghostOpacity').oninput = e => { $('#camGhost').style.opacity = e.target.value / 100; };
$('#camFile').onchange = e => { const f = e.target.files[0]; if (f) showReview(f); e.target.value = ''; };

// ---------- ZIP export (store, no compression) ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u8 => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
async function makeZip(files) {
  const enc = new TextEncoder(), chunks = [], central = []; let off = 0;
  for (const f of files) {
    const data = new Uint8Array(await f.blob.arrayBuffer()), name = enc.encode(f.name), crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(8, 0, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true);
    chunks.push(lh.buffer, name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
    central.push(ch.buffer, name);
    off += 30 + name.length + data.length;
  }
  const cSize = central.reduce((a, b) => a + b.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cSize, true); end.setUint32(16, off, true);
  return new Blob([...chunks, ...central, end.buffer], { type: 'application/zip' });
}
async function exportZip() {
  await loadPhotos(); if (!photos.length) return;
  toast('Packing photos…');
  const files = photos.map((p, i) => ({ name: `${p.date}_${p.angle}_${i + 1}.jpg`, blob: p.blob }));
  const zip = await makeZip(files), name = `glow-quest-photos-${ymd(today())}.zip`;
  const file = new File([zip], name, { type: 'application/zip' });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Glow Quest photos' }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(zip); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  toast('Backup downloaded');
}

// ---------- boot ----------
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
document.addEventListener('visibilitychange', () => { if (!document.hidden && tab === 'today') renderToday(); });
render();
window.__gq = { plan, isRet, breakState, makeZip, crc32 }; // for testing
