// 档期规则：时间一律用「当天第几分钟」，日期用 YYYY-MM-DD。
export const OPEN = 6 * 60, CLOSE = 24 * 60;

const pad = n => String(n).padStart(2, '0');
export const toKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toDate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (k, n) => { const d = toDate(k); d.setDate(d.getDate() + n); return toKey(d); };
export const clock = m => `${Math.floor(m / 60)}:${pad(m % 60)}`;
// 照人说时间的顺序认：先小时后分钟，930 是 9:30，1430 是 14:30，停在哪都算数。
// digits 是按过的数字；认不了就是 null。shown 是看到的样子，前 typed 个字是人按的，后面是替人补的。
// open：小时还可能再按一位（1 可能是 14），full：已经按满。只有结束能到 24:00。
export const typing = (digits, end = false) => {
  if (!/^\d{1,4}$/.test(digits)) return null;
  const two = Number(digits.slice(0, 2)), wide = digits.length > 1 && (digits[0] < '2' || two < 24 || end && two === 24);
  const h = wide ? digits.slice(0, 2) : digits[0], mm = digits.slice(h.length);
  if (mm.length > 2 || mm[0] > '5') return null;
  const m = Number(h) * 60 + Number(mm.padEnd(2, '0'));
  if (m > CLOSE) return null;
  return { m, shown: `${h}:${mm.padEnd(2, '0')}`, typed: h.length + (mm ? 1 + mm.length : 0), open: digits.length === 1 && digits < '3', full: mm.length === 2 };
};
export const digitsOf = m => clock(m).replace(':', '');

// 一行里用空格隔开的几条备注。只在显示时分开，存的还是原来那一行字。
export const notes = name => name.split(/\s+/).filter(Boolean);
export const lasting = m => (m >= 60 ? `${Math.floor(m / 60)}小时` : '') + (m % 60 ? `${m % 60}分` : '');
export const brief = m => m > 60 && m % 60 === 30 ? `${m / 60}小时` : lasting(m);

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

// 她平时拍多久，全从记过的档期里看，不另存。存的顺序就是记下的先后，只看最近 30 单。
// 按次数多少排，一样多的，近的在前。
const lengths = list => {
  const seen = new Map();
  for (const { s, e } of list.slice(-30).reverse()) seen.set(e - s, (seen.get(e - s) || 0) + 1);
  return [...seen].sort((a, b) => b[1] - a[1]);
};
// 新的一单先给多长：最常拍的那种。至少记过两次才算常拍，不然两小时；不到一小时的（坐车之类）不当默认。
export const usual = list => lengths(list).find(([len, n]) => n > 1 && len >= 60)?.[0] ?? 120;
// 摆出来挑的四种，从短到长。must 是一定要在里面的。
export const choices = (list, ...must) =>
  [...new Set([...must, usual(list), ...lengths(list).map(x => x[0]), 120, 60, 180, 240])].slice(0, 4).sort((a, b) => a - b);
// 写过同样备注的那一单拍了多久：对上的条数多的优先，一样多就取最近的。没写过就是 null。
export const recall = (list, name) => {
  const want = new Set(notes(name));
  let best = 0, len = null;
  for (const b of list) {
    const n = new Set(notes(b.name).filter(x => want.has(x))).size;
    if (n && n >= best) { best = n; len = b.e - b.s; }
  }
  return len;
};

// 点了某个钟点的格子：从这一小时里第一个空着的分钟开始，拍 len 分钟，不越过下一单。
export const draftAt = (list, date, hour, len = 120) => {
  for (let s = hour; s < hour + 60;) {
    const x = { id: null, date, s, e: s + 1, name: '' }, hit = clash(list, x);
    if (!hit) return { ...x, e: Math.min(s + len, latestEnd(list, x)) };
    s = hit.e;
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
