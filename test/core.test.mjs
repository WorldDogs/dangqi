import test from 'node:test';
import assert from 'node:assert/strict';
import { clash, latestEnd, draftAt, parse, addDays, addMonths, monthDays, clock, typing, digitsOf, notes, lasting, brief, usual, choices, recall, CLOSE } from '../docs/core.js';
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
test('数字键：先小时后分钟，停在哪都算数', () => {
  const at = (d, end) => { const t = typing(d, end); return t && clock(t.m); };
  const seq = d => [...d].map((_, i) => at(d.slice(0, i + 1)));
  assert.deepEqual(seq('1430'), ['1:00', '14:00', '14:30', '14:30']);
  assert.deepEqual(seq('0925'), ['0:00', '9:00', '9:20', '9:25']);
  assert.deepEqual(seq('930'), ['9:00', '9:30', '9:30']);
  assert.deepEqual(seq('2015'), ['2:00', '20:00', '20:10', '20:15']);
  for (const bad of ['', '96', '1470', '9300', '26', '29']) assert.equal(typing(bad), null, bad);
  assert.equal(at('24'), '2:40');
  assert.equal(at('24', true), '24:00');
  assert.equal(typing('2430', true), null);
});
test('数字键：还没定的小时、按满了、哪几位是人按的', () => {
  assert.deepEqual(['1', '2', '0'].map(d => typing(d).open), [true, true, true]);
  assert.deepEqual(['3', '14', '143'].map(d => typing(d).open), [false, false, false]);
  assert.deepEqual(['14', '143', '1430', '93', '930'].map(d => typing(d).full), [false, false, true, false, true]);
  const seen = d => { const t = typing(d); return [t.shown.slice(0, t.typed), t.shown.slice(t.typed)]; };
  assert.deepEqual(['14', '143', '1430', '9'].map(seen), [['14', ':00'], ['14:3', '0'], ['14:30', ''], ['9', ':00']]);
});
test('数字键：每一分钟都按得出来', () => {
  for (let m = 0; m < CLOSE; m++) {
    const four = clock(m).padStart(5, '0').replace(':', '');
    assert.equal(typing(four, true).m, m, four);
    assert.equal(typing(four).m, m, four);
  }
  assert.equal(typing('2400', true).m, CLOSE);
  assert.equal(digitsOf(870), '1430');
});
const took = (...lens) => lens.map((len, i) => ({ id: String(i), date: D, s: 0, e: len, name: '' }));
test('常拍多久：记过两次才算，短的不当默认，只看最近 30 单', () => {
  assert.equal(usual([]), 120);
  assert.equal(usual(took(180)), 120);
  assert.equal(usual(took(180, 90, 180)), 180);
  assert.equal(usual(took(180, 180, 90, 90)), 90);
  assert.equal(usual(took(40, 40, 40, 180, 180)), 180);
  assert.equal(usual(took(...Array(40).fill(180), ...Array(30).fill(60))), 60);
});
test('摆出来的四种：不重复、从短到长、必须有的一定在', () => {
  assert.deepEqual(choices([]), [60, 120, 180, 240]);
  assert.deepEqual(choices(took(40, 40, 180, 180, 90)), [40, 90, 120, 180]);
  assert.deepEqual(choices(took(180, 180, 120, 120, 60, 60, 90, 90), 40), [40, 60, 90, 120]);
  assert.deepEqual([90, 40, 180, 80, 30].map(brief), ['1.5小时', '40分', '3小时', '1小时20分', '30分']);
});
test('备注带出时长：整条对上才算，对上多的优先，再取最近的', () => {
  const x = (name, len) => ({ id: name, date: D, s: 0, e: len, name });
  const old = [x('坐车', 30), x('小林 写真', 180), x('坐车 回家', 40), x('小周 写真', 120)];
  assert.equal(recall(old, '坐车'), 40);
  assert.equal(recall(old, '写真'), 120);
  assert.equal(recall(old, '小林 写真'), 180);
  assert.equal(recall(old, '坐'), null);
  assert.equal(recall(old, ' '), null);
});
test('备注按空格分开，全角空格、连着几个空格都行', () => {
  assert.deepEqual(notes(' 蓝调　北山  两套衣服 '), ['蓝调', '北山', '两套衣服']);
  assert.deepEqual(notes('  '), []);
  assert.deepEqual([60, 90, 45, 330].map(lasting), ['1小时', '1小时30分', '45分', '5小时30分']);
});
