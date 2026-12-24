import { OPEN, CLOSE, toKey, toDate, addDays, addMonths, monthDays, clock, toWheel, fromWheel, onDay, clash, latestEnd, draftAt, parse } from './core.js';

const $ = id => document.getElementById(id);
const STORE = 'dangqi.v1';
const now = () => toKey(new Date());
const md = k => { const d = toDate(k); return `${d.getMonth() + 1}月${d.getDate()}日`; };
const span = b => `${clock(b.s)}–${clock(b.e)}`;
const make = (tag, cls, parent) => { const n = document.createElement(tag); if (cls) n.className = cls; parent?.append(n); return n; };

let today = now(), start = today, list = [], draft = null, before = null, broken = false, month = null; // month 有值就是在看月历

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
  before = list; list = next; draft = null;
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
    c.onclick = () => show(null, k);
  }
  $('range').textContent = `${d0.getFullYear()}年${d0.getMonth() + 1}月`;
  $('date').value = month;
}
// 在课表和月历之间切换；k 是课表从哪天开始。
function show(m, k = start) {
  month = m; start = k;
  $('days').hidden = $('scroll').hidden = !!m; $('month').hidden = !m;
  $('v-week').setAttribute('aria-pressed', String(!m)); $('v-month').setAttribute('aria-pressed', String(!!m));
  $('prev').setAttribute('aria-label', m ? '上个月' : '前七天');
  $('next').setAttribute('aria-label', m ? '下个月' : '后七天');
  closeMenu(); if (!before) say('');
  if (draft) shut(); else draw();
  fit();
}

function draw() {
  if (month) return drawMonth();
  const days = $('days'), grid = $('grid');
  days.textContent = ''; grid.textContent = '';
  make('span', '', days);
  // 平时从 6 点画起；这几天里有更早的单子，就从那个钟点画起。
  const week = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const open0 = Math.min(OPEN, ...[...list, draft].filter(b => b && week.includes(b.date)).map(b => Math.floor(b.s / 60) * 60));
  const hours = make('div', 'hours', grid);
  for (let m = open0; m < CLOSE; m += 60) make('div', '', hours).textContent = m / 60;
  const place = (n, b) => {
    n.style.top = `calc(var(--h) * ${(b.s - open0) / 60} + 1px)`;
    n.style.height = `calc(var(--h) * ${Math.max(b.e - b.s, 20) / 60} - 2px)`;
  };
  const label = (n, b) => {
    // 格子多高就写几行，先名字，再开始、结束。
    const name = b.name.trim(), rows = Math.max(1, Math.floor((b.e - b.s) / 60 * 40 / 14));
    const lines = [name && ['b', name], ['span', clock(b.s)], ['span', clock(b.e)]].filter(Boolean);
    for (const [tag, text] of lines.slice(0, rows)) make(tag, '', n).textContent = text;
  };
  for (let i = 0; i < 7; i++) {
    const k = week[i], d = toDate(k), isNow = k === today ? ' now' : '';
    const h = make('div', isNow, days);
    make('b', '', h).textContent = d.getDate();
    h.append(isNow ? '今天' : `周${'日一二三四五六'[d.getDay()]}`);
    const col = make('div', 'col' + isNow, grid);
    for (let m = open0; m < CLOSE; m += 60) {
      const c = make('button', 'cell', col);
      c.setAttribute('aria-label', `${md(k)} ${clock(m)}，定时间`);
      c.onclick = () => { const x = draftAt(list, k, m); if (x) open(x); };
    }
    for (const b of onDay(list, k)) {
      const n = make('button', 'bk' + (draft?.id === b.id ? ' editing' : ''), col);
      place(n, b);
      n.setAttribute('aria-label', `${md(k)} ${span(b)} 已定 ${b.name}`);
      label(n, b);
      n.onclick = () => open({ ...b });
    }
    if (draft?.date === k) {
      const n = make('div', 'draft' + (draft.id ? ' old' : '') + (problem() ? ' bad' : ''), col);
      place(n, draft); label(n, draft);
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
function open(x) { draft = { ...x, len: x.e - x.s, guess: !x.id }; say(''); closeMenu(); $('f-name').value = x.name; form(); reveal(); }
const reveal = () => $('grid').querySelector('.draft')?.scrollIntoView({ block: 'nearest' });
function shut() { draft = null; form(); }
function form() {
  $('sheet').hidden = !draft;
  if (draft) {
    // 滚轮正开着时别重写同样的值，免得打断她转。
    const put = (el, v) => { if (el.value !== v) el.value = v; };
    put($('f-date'), draft.date); put($('f-s'), toWheel(draft.s)); put($('f-e'), toWheel(draft.e));
    $('warn').textContent = problem();
    $('ok').textContent = draft.id ? '改好' : '定下';
    $('del').hidden = !draft.id;
  }
  draw();
}

$('f-date').onchange = e => {
  if (!e.target.value) { e.target.value = draft.date; return; }
  draft.date = e.target.value;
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
$('f-name').oninput = e => { draft.name = e.target.value; draw(); };
$('sheet').onsubmit = e => {
  e.preventDefault();
  document.activeElement?.blur();
  if (problem()) return form();
  const b = { date: draft.date, s: draft.s, e: draft.e, name: draft.name.trim(), id: draft.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}` };
  commit([...list.filter(x => x.id !== b.id), b], `${draft.id ? '已改成' : '已定下'} ${md(b.date)} ${span(b)}`);
  $('sheet').hidden = !draft;
};
$('cancel').onclick = shut;
$('del').onclick = () => { const b = list.find(x => x.id === draft.id); commit(list.filter(x => x !== b), `已删掉 ${md(b.date)} ${span(b)}`); $('sheet').hidden = !draft; };
$('undo').onclick = () => { if (before) { commit(before, ''); say('已撤销'); } };

function go(k) { start = k; if (draft) shut(); else draw(); closeMenu(); if (!before) say(''); }
const step = n => month ? show(addMonths(month, n)) : go(addDays(start, 7 * n));
const jump = k => month ? show(addMonths(k, 0)) : go(k);
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('today').onclick = () => jump(today);
$('v-week').onclick = () => { if (month) show(null); };
$('v-month').onclick = () => { if (!month) show(addMonths(start, 0)); };
$('date').onclick = e => { try { e.target.showPicker(); } catch { /* 老系统点一下自己会弹 */ } };
$('date').onchange = e => jump(e.target.value || month || start);

let touch = null;
for (const box of [$('scroll'), $('month')]) {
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
  if (month || draft && innerWidth === width) return;
  width = innerWidth;
  const css = getComputedStyle(document.body);
  const room = innerHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom) - $('scroll').offsetTop + parseFloat(css.paddingTop);
  document.documentElement.style.setProperty('--h', `${Math.max(32, Math.floor(room / ((CLOSE - OPEN) / 60)))}px`);
}
addEventListener('resize', fit);
document.addEventListener('visibilitychange', () => {
  if (document.hidden || today === now()) return;
  if (start === today) start = now();
  today = now(); draw();
});
addEventListener('storage', e => { if (e.key === STORE) { load(); before = null; draw(); } });

load(); draw(); fit();
if (broken) say('存着的档期读不出来，原文件没动，可以从备份恢复');
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
