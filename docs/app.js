import { OPEN, CLOSE, STEP, toKey, toDate, addDays, clock, onDay, clash, latestEnd, draftAt, parse } from './core.js';

const $ = id => document.getElementById(id);
const STORE = 'dangqi.v1';
const now = () => toKey(new Date());
const md = k => { const d = toDate(k); return `${d.getMonth() + 1}月${d.getDate()}日`; };
const span = b => `${clock(b.s)}–${clock(b.e)}`;
const make = (tag, cls, parent) => { const n = document.createElement(tag); if (cls) n.className = cls; parent?.append(n); return n; };

let today = now(), start = today, list = [], draft = null, before = null, broken = false;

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

function draw() {
  const days = $('days'), grid = $('grid');
  days.textContent = ''; grid.textContent = '';
  make('span', '', days);
  const hours = make('div', 'hours', grid);
  for (let m = OPEN; m < CLOSE; m += 60) make('div', '', hours).textContent = m / 60;
  const place = (n, b) => {
    const s = Math.max(b.s, OPEN);
    n.style.top = `calc(var(--h) * ${(s - OPEN) / 60} + 1px)`;
    n.style.height = `calc(var(--h) * ${(b.e - s) / 60} - 2px)`;
  };
  const label = (n, b) => {
    const name = b.name.trim(), long = b.e - b.s;
    if (name) make('b', '', n).textContent = name;
    if (!name || long > 60) { make('span', '', n).textContent = clock(b.s); if (long > 30) make('span', '', n).textContent = clock(b.e); }
  };
  for (let i = 0; i < 7; i++) {
    const k = addDays(start, i), d = toDate(k), isNow = k === today ? ' now' : '';
    const h = make('div', isNow, days);
    make('b', '', h).textContent = d.getDate();
    h.append(isNow ? '今天' : `周${'日一二三四五六'[d.getDay()]}`);
    const col = make('div', 'col' + isNow, grid);
    for (let m = OPEN; m < CLOSE; m += 60) {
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
      const n = make('div', 'draft' + (draft.id ? ' old' : '') + (clash(list, draft) ? ' bad' : ''), col);
      place(n, draft); label(n, draft);
    }
  }
  $('range').textContent = `${md(start)} – ${md(addDays(start, 6))}`;
  $('date').value = start;
}

function open(x) { draft = x; say(''); closeMenu(); $('f-name').value = x.name; form(); $('grid').querySelector('.draft')?.scrollIntoView({ block: 'nearest' }); }
function shut() { draft = null; form(); }
function form() {
  $('sheet').hidden = !draft;
  if (draft) {
    const others = onDay(list, draft.date).filter(b => b.id !== draft.id);
    const opts = (el, from, to, value, taken) => {
      el.textContent = '';
      for (let m = from; m <= to; m += STEP) { const o = make('option', '', el); o.value = m; const t = taken(m); o.textContent = clock(m) + (t ? ' 已定' : ''); o.disabled = t && m !== value; }
      el.value = value;
    };
    const hit = clash(list, draft);
    opts($('f-s'), Math.min(OPEN, draft.s), CLOSE - STEP, draft.s, m => others.some(b => m >= b.s && m < b.e));
    opts($('f-e'), draft.s + STEP, hit ? Math.max(draft.e, draft.s + STEP) : latestEnd(list, draft), draft.e, () => false);
    $('f-date').value = draft.date;
    $('warn').textContent = hit ? `和${hit.name ? `「${hit.name}」` : '已定的'} ${span(hit)} 撞了，换个时间` : '';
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
  const len = draft.e - draft.s;
  draft.s = +e.target.value;
  draft.e = Math.min(draft.s + len, latestEnd(list, draft));
  form();
};
$('f-e').onchange = e => { draft.e = +e.target.value; form(); };
$('f-name').oninput = e => { draft.name = e.target.value; draw(); };
$('sheet').onsubmit = e => {
  e.preventDefault();
  document.activeElement?.blur();
  if (clash(list, draft)) return form();
  const b = { ...draft, name: draft.name.trim(), id: draft.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}` };
  commit([...list.filter(x => x.id !== b.id), b], `${draft.id ? '已改成' : '已定下'} ${md(b.date)} ${span(b)}`);
  $('sheet').hidden = !draft;
};
$('cancel').onclick = shut;
$('del').onclick = () => { const b = list.find(x => x.id === draft.id); commit(list.filter(x => x !== b), `已删掉 ${md(b.date)} ${span(b)}`); $('sheet').hidden = !draft; };
$('undo').onclick = () => { if (before) { commit(before, ''); say('已撤销'); } };

function go(k) { start = k; if (draft) shut(); else draw(); closeMenu(); if (!before) say(''); }
$('prev').onclick = () => go(addDays(start, -7));
$('next').onclick = () => go(addDays(start, 7));
$('today').onclick = () => go(today);
$('date').onclick = e => { try { e.target.showPicker(); } catch { /* 老系统点一下自己会弹 */ } };
$('date').onchange = e => go(e.target.value || start);

let touch = null;
$('scroll').addEventListener('touchstart', e => { touch = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
$('scroll').addEventListener('touchend', e => {
  if (!touch) return;
  const dx = e.changedTouches[0].clientX - touch[0], dy = e.changedTouches[0].clientY - touch[1];
  touch = null;
  if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) { e.preventDefault(); go(addDays(start, dx < 0 ? 7 : -7)); }
});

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
  if (draft && innerWidth === width) return;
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
