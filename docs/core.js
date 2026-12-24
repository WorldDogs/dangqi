// 档期规则：时间一律用「当天第几分钟」，日期用 YYYY-MM-DD。
export const OPEN = 6 * 60, CLOSE = 24 * 60, STEP = 30;

const pad = n => String(n).padStart(2, '0');
export const toKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toDate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (k, n) => { const d = toDate(k); d.setDate(d.getDate() + n); return toKey(d); };
export const clock = m => `${Math.floor(m / 60)}:${pad(m % 60)}`;

export const onDay = (list, date) => list.filter(b => b.date === date).sort((a, b) => a.s - b.s);

// 月历：周一开头，补齐前后几天，凑成整周。
export const addMonths = (k, n) => { const d = toDate(k); return toKey(new Date(d.getFullYear(), d.getMonth() + n, 1, 12)); };
export const monthDays = k => {
  const first = addMonths(k, 0), last = addDays(addMonths(k, 1), -1);
  const from = addDays(first, -((toDate(first).getDay() + 6) % 7));
  const to = addDays(last, (7 - toDate(last).getDay()) % 7);
  const days = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
};

// 和谁撞了；首尾相接不算撞。改自己这一单时不和自己比。
export const clash = (list, x) =>
  onDay(list, x.date).find(b => b.id !== x.id && x.s < b.e && b.s < x.e) || null;

// 从 s 开始，最晚能到几点（下一单开始，或一天结束）。
export const latestEnd = (list, x) => {
  const next = onDay(list, x.date).find(b => b.id !== x.id && b.s > x.s);
  return next ? next.s : CLOSE;
};

// 点了某个钟点的格子：给出这一小时里第一个空的半点，默认两小时，不越过下一单。
export const draftAt = (list, date, hour) => {
  for (let s = hour; s < hour + 60; s += STEP) {
    const x = { id: null, date, s, e: s + STEP, name: '' };
    if (!clash(list, x)) return { ...x, e: Math.min(s + 120, latestEnd(list, x)) };
  }
  return null;
};

const valid = b => b && typeof b.id === 'string' && /^\d{4}-\d\d-\d\d$/.test(b.date) &&
  toKey(toDate(b.date)) === b.date && Number.isInteger(b.s) && Number.isInteger(b.e) &&
  b.s >= 0 && b.s < b.e && b.e <= CLOSE && typeof b.name === 'string';

// 读存档或备份。有一条不对就整个不认，绝不悄悄丢掉几单。
export const parse = text => {
  const list = JSON.parse(text);
  if (!Array.isArray(list) || !list.every(valid)) throw new Error('不是档期备份');
  return list.map(({ id, date, s, e, name }) => ({ id, date, s, e, name }));
};
