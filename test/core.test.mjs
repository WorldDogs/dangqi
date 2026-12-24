import test from 'node:test';
import assert from 'node:assert/strict';
import { clash, latestEnd, draftAt, parse, addDays, addMonths, monthDays, clock, toWheel, fromWheel, notes, lasting, CLOSE } from '../docs/core.js';
const D = '2026-12-26';
const b = (id, s, e, date = D) => ({ id, date, s: s * 60, e: e * 60, name: id });
const list = [b('甲', 14, 16), b('乙', 18, 20)];

test('重叠、包住、被包住都算撞', () => {
  for (const [s, e] of [[15, 17], [13, 15], [13, 17], [14.5, 15], [14, 16]])
    assert.equal(clash(list, b('新', s, e))?.id, '甲', `${s}-${e}`);
});
test('首尾相接、别的日子不算撞', () => {
  assert.equal(clash(list, b('新', 16, 18)), null);
  assert.equal(clash(list, b('新', 12, 14)), null);
  assert.equal(clash(list, b('新', 14, 16, '2026-12-27')), null);
});
test('改自己不和自己撞，但会和别人撞', () => {
  assert.equal(clash(list, b('甲', 14, 17)), null);
  assert.equal(clash(list, b('甲', 14, 19))?.id, '乙');
});
test('最晚只能到下一单开始', () => {
  assert.equal(latestEnd(list, b('新', 16, 17)), 18 * 60);
  assert.equal(latestEnd(list, b('新', 20, 21)), CLOSE);
});
test('点格子：默认两小时，不越过下一单', () => {
  assert.deepEqual([draftAt(list, D, 13 * 60).s, draftAt(list, D, 13 * 60).e], [780, 840]);
  assert.deepEqual([draftAt(list, D, 8 * 60).s, draftAt(list, D, 8 * 60).e], [480, 600]);
  assert.equal(draftAt(list, D, 23 * 60).e, CLOSE);
  assert.equal(draftAt(list, D, 14 * 60), null);
  assert.equal(draftAt([b('甲', 14, 14.5)], D, 14 * 60).s, 14.5 * 60);
  const tight = [{ ...b('甲', 14, 15), e: 14 * 60 + 20 }, { ...b('乙', 14, 15), s: 14 * 60 + 47, e: 15 * 60 }];
  assert.deepEqual([draftAt(tight, D, 840).s, draftAt(tight, D, 840).e], [860, 887]);
});
test('跨月跨年', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-03-01', -1), '2028-02-29');
  assert.equal(clock(570), '9:30');
});
test('备份原样读回，坏的整个不认', () => {
  assert.deepEqual(parse(JSON.stringify(list)), list);
  for (const bad of ['{}', '[{"id":"1"}]', JSON.stringify([...list, b('坏', 5, 4)]), JSON.stringify([b('坏', 1, 2, '2026-02-31')])])
    assert.throws(() => parse(bad));
});
test('月历：周一开头、整周、不缺天', () => {
  for (let k = '2026-01-01'; k < '2029-01-01'; k = addMonths(k, 1)) {
    const d = monthDays(k), own = d.filter(x => x.startsWith(k.slice(0, 7)));
    assert.equal(d.length % 7, 0);
    assert.equal(new Date(d[0] + 'T12:00').getDay(), 1, k);
    assert.equal(own.length, new Date(+k.slice(0, 4), +k.slice(5, 7), 0).getDate(), k);
    assert.equal(new Set(d).size, d.length);
  }
  assert.equal(addMonths('2026-12-31', 1), '2027-01-01');
  assert.equal(addMonths('2027-01-31', -1), '2026-12-01');
});
test('按分钟：差一分钟就算撞，正好接上不算', () => {
  const at = (s, e) => ({ id: '新', date: D, s, e, name: '' });
  assert.equal(clash(list, at(13 * 60, 14 * 60 + 1))?.id, '甲');
  assert.equal(clash(list, at(13 * 60 + 7, 14 * 60)), null);
  assert.equal(clash(list, at(15 * 60 + 59, 17 * 60))?.id, '甲');
});
test('时间滚轮来回换算', () => {
  for (const m of [0, 5, 565, 860, 1439]) assert.equal(fromWheel(toWheel(m)), m);
  assert.equal(toWheel(565), '09:25');
  assert.equal(toWheel(CLOSE), '00:00');
});
test('备注按空格分开，全角空格、连着几个空格都行', () => {
  assert.deepEqual(notes(' 蓝调　北山  两套衣服 '), ['蓝调', '北山', '两套衣服']);
  assert.deepEqual(notes('  '), []);
  assert.deepEqual([60, 90, 45, 330].map(lasting), ['1小时', '1小时30分', '45分', '5小时30分']);
});
