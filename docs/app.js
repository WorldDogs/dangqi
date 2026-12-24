import { OPEN, CLOSE, toKey, toDate, addDays, addMonths, monthDays, clock, toWheel, fromWheel, onDay, notes, lasting, clash, latestEnd, draftAt, parse } from './core.js';

const $ = id => document.getElementById(id);
const STORE = 'dangqi.v1';
const now = () => toKey(new Date());
const md = k => { const d = toDate(k); return `${d.getMonth() + 1}月${d.getDate()}日`; };
const span = b => `${clock(b.s)}–${clock(b.e)}`;
const make = (tag, cls, parent) => { const n = document.createElement(tag); if (cls) n.className = cls; parent?.append(n); return n; };

let today = now(), start = today, list = [], draft = null, before = null, broken = false;
// view：正在按日、周、月哪种看；start：周从哪天开始；day：选中的那天；month：月历是哪个月；rowH：周里一小时多高。
let view = 'week', day = today, month = null, rowH = 40, picked = false; // picked：day 是人点的，不是自动选的
const weekday = k => `周${'日一二三四五六'[toDate(k).getDay()]}`;

function load() {
  const raw = localStorage.getItem(STORE);
  try { list = raw ? parse(raw) : []; broken = false; }
  catch { list = []; broken = true; }
}
// 存好了才算数：写不进去就维持原样并说出来。
function commit(next, text) {
  if (broken) return say('存着的档期读不出来，先从备份恢复，免得盖掉原来的');
  try { localStorage.setItem(STORE, JSON.stringify(next)); }
  catch { return say('没存上，手机可能没空间了'); }
  before = list; list = next; draft = null; $('sheet').hidden = true;
  say(text, true); draw();
}
function say(text, undoable = false) {
  if (!undoable) before = null;
  $('note').hidden = !text; $('note-text').textContent = text || ''; $('undo').hidden = !undoable;
}

function drawMonth() {
  const box = $('month'), m = month.slice(0, 7), d0 = toDate(month);
  box.textContent = '';
  for (const w of '一二三四五六日') make('div', 'wd', box).textContent = w;
  for (const k of monthDays(month)) {
    const n = onDay(list, k).length;
    const c = make('button', (k.startsWith(m) ? '' : 'out') + (k === today ? ' now' : ''), box);
    make('span', '', c).textContent = toDate(k).getDate();
    if (n) make('i', '', c).textContent = `${n}单`;
    c.setAttribute('aria-label', `${md(k)}，${n ? `已定${n}单` : '没有档期'}`);
    c.onclick = () => { day = start = k; picked = true; show('week'); };
  }
  $('range').textContent = `${d0.getFullYear()}年${d0.getMonth() + 1}月`;
  $('date').value = month;
}
// 换一种看法，选中的那天跟着走。
function show(v) {
  view = v;
  if (v === 'week' && (day < start || day > addDays(start, 6))) start = day;
  $('day').hidden = v !== 'day'; $('month').hidden = v !== 'month';
  $('days').hidden = $('scroll').hidden = v !== 'week';
  for (const x of ['day', 'week', 'month']) $(`v-${x}`).setAttribute('aria-pressed', String(x === v));
  const [prev, next] = { day: ['前一天', '后一天'], week: ['前七天', '后七天'], month: ['上个月', '下个月'] }[v];
  $('prev').setAttribute('aria-label', prev); $('next').setAttribute('aria-label', next);
  closeMenu(); if (!before) say('');
  if (draft) shut(); else draw();
  fit();
}

function draw() {
  if (view === 'week') drawWeek(); else if (view === 'day') drawDay(); else drawMonth();
  $('today').hidden = view === 'week' ? start === today && day === today : view === 'day' ? day === today : month === addMonths(today, 0);
}

const chips = (box, name) => { for (const x of notes(name)) make('span', '', box).textContent = x; };
const minuteNow = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const current = () => onDay(list, now()).find(b => b.s <= minuteNow() && minuteNow() < b.e)?.id;
let shownCurrent, fresh = false, worker = null; // fresh：新版已备好，等着换上

function drawDay() {
  const box = $('day'), booked = onDay(list, day), cur = shownCurrent = current();
  box.textContent = '';
  const total = booked.reduce((n, b) => n + b.e - b.s, 0), who = day === today ? '今天' : '这天';
  make('p', 'sum', box).textContent = booked.length ? `${who} ${booked.length} 单，共 ${lasting(total)}` : `${who}没有档期`;
  // 正在改的那一单换成改后的样子；新的一单插到它该在的位置。
  const rows = booked.filter(b => b.id !== draft?.id);
  if (draft?.date === day) rows.push(draft);
  rows.sort((a, b) => a.s - b.s);
  const add = (s, e) => () => open({ id: null, date: day, s, e: Math.min(s + 120, e), name: '' });
  let end = null;
  for (const b of rows) {
    if (end !== null && b.s > end) {
      const g = make('button', 'gap', box);
      make('span', '', g).textContent = `空 ${lasting(b.s - end)}`;
      make('span', 'plus', g).textContent = '＋';
      g.setAttribute('aria-label', `${clock(end)}到${clock(b.s)}空着，在这里加一单`);
      g.onclick = add(end, b.s);
    } else if (b.s === end) make('p', 'gap', box).textContent = '紧接着下一单';
    const mine = b === draft, isCur = !mine && b.id === cur;
    const c = make('button', 'card' + (isCur ? ' cur' : '') + (mine ? ' draft' + (problem() ? ' bad' : '') : ''), box);
    const t = make('span', 'when', c);
    t.append(span(b)); make('small', '', t).textContent = isCur ? '现在' : b.e > b.s ? lasting(b.e - b.s) : '';
    if (notes(b.name).length) chips(make('span', 'notes', c), b.name);
    if (!mine) c.onclick = () => open({ ...b });
    end = Math.max(end ?? 0, b.e);
  }
  // 最后再加一单：接在最后一单后面；一天还空着就从 10 点起。
  const last = booked.at(-1), s = last ? last.e : 600;
  if (!draft && s < CLOSE) { const n = make('button', 'more', box); n.textContent = '＋ 加一单'; n.onclick = add(s, CLOSE); }
  $('range').textContent = `${md(day)} ${weekday(day)}`;
  $('date').value = day;
}

function drawWeek() {
  const days = $('days'), grid = $('grid');
  days.textContent = ''; grid.textContent = '';
  make('span', '', days);
  // 平时从 6 点画起；这几天里有更早的单子，就从那个钟点画起。
  const week = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  // 没人点过哪天，就自动选从今天起第一个有单的，左边一打开就有时间可看。
  if (!week.includes(day)) picked = false;
  if (!picked) {
    const from = week.includes(today) ? today : start;
    day = week.find(k => k >= from && onDay(list, k).length) ?? from;
  }
  const open0 = Math.min(OPEN, ...[...list, draft].filter(b => b && week.includes(b.date)).map(b => Math.floor(b.s / 60) * 60));
  const place = (n, s, e) => {
    n.style.top = `calc(var(--h) * ${(s - open0) / 60} + 1px)`;
    n.style.height = `calc(var(--h) * ${Math.max(e - s, 20) / 60} - 2px)`;
  };
  // 左边标的是选中那天每一单的起止；正在改的那一单跟着变。
  const hours = make('div', 'hours', grid);
  const taken = onDay(list, day).filter(b => b.id !== draft?.id);
  if (draft?.date === day && !problem()) taken.push(draft);
  for (let m = open0; m < CLOSE; m += 60) {
    const n = make('div', '', hours);
    if (!taken.some(b => b.s < m + 25 && b.e > m)) n.textContent = m / 60;
  }
  for (const b of taken) {
    // 起止两行至少要 26px；太短又紧挨着下一单，才只写开始。
    const next = Math.min(CLOSE, ...taken.filter(x => x.s >= b.e).map(x => x.s));
    const need = Math.ceil(26 / rowH * 60), e = Math.max(b.e, Math.min(b.s + need, next));
    const n = make('div', 'span', hours);
    place(n, b.s, e);
    make('span', '', n).textContent = clock(b.s);
    if (e - b.s >= need) make('span', '', n).textContent = clock(b.e);
  }
  // 格子里只写备注，一条一行，放不下的用省略号；没写备注的才写时间。
  const label = (n, b, edge = 0) => {
    const all = notes(b.name), rows = Math.max(1, Math.floor(((b.e - b.s) / 60 * rowH - 2 - edge) / 11));
    if (!all.length) { for (const x of [b.s, b.e].slice(0, rows)) make('span', '', n).textContent = clock(x); return; }
    const t = make('span', 'text', n);
    t.style.webkitLineClamp = rows;
    all.forEach((x, i) => { if (i) make('br', '', t); make(i ? 'span' : 'b', '', t).textContent = x; });
  };
  for (const k of week) {
    const isNow = k === today, on = k === day;
    const h = make('button', isNow ? 'now' : '', days);
    h.setAttribute('aria-pressed', String(on));
    make('b', '', h).textContent = toDate(k).getDate();
    h.append(isNow ? '今天' : weekday(k));
    h.onclick = () => { day = k; picked = true; draw(); };
    const col = make('div', 'col' + (on ? ' sel' : ''), grid);
    for (let m = open0; m < CLOSE; m += 60) {
      const c = make('button', 'cell', col);
      c.setAttribute('aria-label', `${md(k)} ${clock(m)}，定时间`);
      c.onclick = () => { const x = draftAt(list, k, m); if (x) open(x); };
    }
    for (const b of onDay(list, k)) {
      const n = make('button', 'bk' + (draft?.id === b.id ? ' editing' : ''), col);
      place(n, b.s, b.e); label(n, b);
      n.setAttribute('aria-label', `${md(k)} ${span(b)} 已定 ${b.name}`);
      n.onclick = () => open({ ...b });
    }
    if (draft?.date === k) {
      const n = make('div', 'draft' + (draft.id ? ' old' : '') + (problem() ? ' bad' : ''), col);
      place(n, draft.s, draft.e); label(n, draft, draft.id ? 0 : 4);
    }
  }
  const end = addDays(start, 6);
  $('range').textContent = `${md(start)}–${end.slice(0, 7) === start.slice(0, 7) ? `${toDate(end).getDate()}日` : md(end)}`;
  $('date').value = start;
}

// 这一单现在为什么还不能定；能定就是空的。
function problem() {
  if (draft.e <= draft.s) return '结束要比开始晚；跨过半夜的，分成两天记';
  const hit = clash(list, draft);
  return hit ? `和${hit.name ? `「${hit.name}」` : '已定的'} ${span(hit)} 撞了，换个时间` : '';
}
// len：想拍多久。guess：时长还是默认给的，没人改过，可以自动让开下一单。
function open(x) { draft = { ...x, len: x.e - x.s, guess: !x.id }; day = x.date; picked = true; say(''); closeMenu(); $('f-name').value = x.name; form(); reveal(); }
const reveal = () => $(view === 'day' ? 'day' : 'grid').querySelector('.draft')?.scrollIntoView({ block: 'nearest' });
function shut() { draft = null; form(); }
function form() {
  $('sheet').hidden = !draft;
  if (draft) {
    // 滚轮正开着时别重写同样的值，免得打断她转。
    const put = (el, v) => { if (el.value !== v) el.value = v; };
    put($('f-date'), draft.date); put($('f-s'), toWheel(draft.s)); put($('f-e'), toWheel(draft.e));
    $('warn').textContent = problem();
    const box = $('f-notes'); box.textContent = ''; box.hidden = notes(draft.name).length < 2; chips(box, draft.name);
    $('ok').textContent = draft.id ? '改好' : '定下';
    $('del').hidden = !draft.id;
  }
  draw();
}

$('f-date').onchange = e => {
  if (!e.target.value) { e.target.value = draft.date; return; }
  day = draft.date = e.target.value; picked = true;
  if (draft.date < start || draft.date > addDays(start, 6)) start = draft.date;
  form();
};
$('f-s').onchange = e => {
  if (!e.target.value) return form();
  draft.s = fromWheel(e.target.value);
  draft.e = Math.min(draft.s + draft.len, draft.guess ? latestEnd(list, draft) : CLOSE);
  form(); reveal();
};
$('f-e').onchange = e => {
  if (!e.target.value) return form();
  draft.e = fromWheel(e.target.value) || CLOSE;
  if (draft.e > draft.s) { draft.len = draft.e - draft.s; draft.guess = false; }
  form(); reveal();
};
$('f-name').oninput = e => { draft.name = e.target.value; form(); };
$('sheet').onsubmit = e => {
  e.preventDefault();
  document.activeElement?.blur();
  if (problem()) return form();
  const b = { date: draft.date, s: draft.s, e: draft.e, name: draft.name.trim(), id: draft.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}` };
  commit([...list.filter(x => x.id !== b.id), b], `${draft.id ? '已改成' : '已定下'} ${md(b.date)} ${span(b)}`);
};
$('cancel').onclick = shut;
$('del').onclick = () => { const b = list.find(x => x.id === draft.id); commit(list.filter(x => x !== b), `已删掉 ${md(b.date)} ${span(b)}`); };
$('undo').onclick = () => { if (before) { commit(before, ''); say('已撤销'); } };

// 前后翻一格：一天、七天或一个月。
function step(n) {
  if (view === 'month') month = addMonths(month, n);
  else if (view === 'day') { day = addDays(day, n); picked = true; }
  else start = addDays(start, 7 * n);
  turn();
}
function jump(k) { day = start = k; picked = true; month = addMonths(k, 0); turn(); }
function turn() { if (draft) shut(); else draw(); closeMenu(); if (!before) say(''); $('day').scrollTop = 0; }
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('today').onclick = () => jump(today);
$('v-day').onclick = () => {
  if (view === 'day') return;
  // 左边自动选的那天不算数：没人点过，按日看就是看今天。
  if (!picked && today >= start && today <= addDays(start, 6)) day = today;
  show('day');
};
$('v-week').onclick = () => { if (view !== 'week') show('week'); };
$('v-month').onclick = () => { if (view !== 'month') { month = addMonths(view === 'week' ? start : day, 0); show('month'); } };
$('date').onclick = e => { try { e.target.showPicker(); } catch { /* 老系统点一下自己会弹 */ } };
$('date').onchange = e => { if (e.target.value) jump(e.target.value); else draw(); };

let touch = null;
for (const box of [$('scroll'), $('day'), $('month')]) {
box.addEventListener('touchstart', e => { touch = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
box.addEventListener('touchend', e => {
  if (!touch) return;
  const dx = e.changedTouches[0].clientX - touch[0], dy = e.changedTouches[0].clientY - touch[1];
  touch = null;
  if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) { e.preventDefault(); step(dx < 0 ? 1 : -1); }
});
}

function closeMenu() { $('menu').hidden = true; $('more').setAttribute('aria-expanded', 'false'); }
$('more').onclick = () => { const show = $('menu').hidden; if (draft) shut(); say(''); $('menu').hidden = !show; $('more').setAttribute('aria-expanded', String(show)); };
$('backup').onclick = async () => {
  if (broken) return say('存着的档期读不出来，没法备份');
  const file = new File([JSON.stringify(list)], `档期备份-${now()}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (err) { if (err.name !== 'AbortError') say('没存成备份'); }
    return;
  }
  const a = make('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
$('restore').onclick = () => $('file').click();
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  let next;
  try { next = parse(await f.text()); } catch { return say('这个文件不是档期备份，什么都没动'); }
  if (!confirm(`备份里有 ${next.length} 单，会换掉现在的 ${broken ? '（读不出来的）' : list.length + ' 单'}。换吗？`)) return;
  broken = false; closeMenu(); commit(next, `已恢复 ${next.length} 单`);
};

// 行高按屏幕算，让一整天刚好放得下；屏幕太矮就上下滚。
let width = 0;
function fit() {
  if (view !== 'week' || draft && innerWidth === width) return;
  width = innerWidth;
  const css = getComputedStyle(document.body);
  const room = innerHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom) - $('scroll').offsetTop + parseFloat(css.paddingTop);
  // 一小时至少 35px，才放得下三行字。
  const h = Math.max(35, Math.floor(room / ((CLOSE - OPEN) / 60)));
  document.documentElement.style.setProperty('--h', `${h}px`);
  if (h !== rowH) { rowH = h; draw(); }
}
addEventListener('resize', fit);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) tick();
  swap(); worker?.update().catch(() => {});
});
// 过了半夜换到新的今天；到点了把「现在」挪到该在的那一单。
function tick() {
  if (today !== now()) {
    if (start === today) start = now();
    if (day === today && !draft) day = now();
    today = now(); draw();
  } else if (view === 'day' && day === today && !draft && current() !== shownCurrent) draw();
}
setInterval(tick, 20000);
addEventListener('storage', e => { if (e.key === STORE) { load(); before = null; draw(); } });

load(); draw(); fit();
if (broken) say('存着的档期读不出来，原文件没动，可以从备份恢复');
navigator.storage?.persist?.();

// 新版下载齐了就自己换上，不用人关了再开。正在填、还能撤销、开着菜单时先等着，切走再换。
function swap() {
  if (fresh && (document.hidden || !before) && !draft && $('menu').hidden) { fresh = false; location.reload(); }
}
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { fresh = true; swap(); } });
  navigator.serviceWorker.register('sw.js').then(r => { worker = r; });
}
