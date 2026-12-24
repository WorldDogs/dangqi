// 已经有人在用：以前版本存下的档期必须原样读得回来。这里的样本只能加，不能改、不能删。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from '../docs/core.js';

const SAVED = {
  '最早的版本：整点和半点': '[{"id":"1798122303000-a1b2c3","date":"2026-12-24","s":840,"e":960,"name":"小林"},{"id":"1798122303001-d4e5f6","date":"2026-12-25","s":870,"e":990,"name":"双人一人一小时"},{"id":"1798122303002-g7h8i9","date":"2026-12-31","s":1080,"e":1440,"name":""}]',
  '精确到分钟、早于 6 点': '[{"id":"1798124300000-j1k2l3","date":"2026-12-27","s":290,"e":410,"name":"日出"},{"id":"1798124300001-m4n5o6","date":"2027-01-01","s":865,"e":1010,"name":"两小时 两套衣服"}]',
  '一单都没有': '[]',
};
for (const [what, raw] of Object.entries(SAVED))
  test(`旧数据原样读回：${what}`, () => assert.equal(JSON.stringify(parse(raw)), raw));

test('存的位置不变，也没有任何地方清空档期', () => {
  const app = readFileSync(new URL('../docs/app.js', import.meta.url), 'utf8');
  assert.match(app, /const STORE = 'dangqi\.v1';/);
  assert.doesNotMatch(app, /localStorage\.(removeItem|clear)/);
  assert.equal(app.match(/localStorage\.setItem/g).length, 1);
});
