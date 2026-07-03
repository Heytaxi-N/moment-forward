// node selftest.js  —— 校验 lib.js 的纯逻辑。逻辑写错就 throw。
var assert = require('assert');
var L = require('./lib.js');

// isExpired：3 天保留，2 天前不过期，4 天前过期
var now = 1000 * L.DAY_MS;
assert.strictEqual(L.isExpired(now - 2 * L.DAY_MS, now, 3), false);
assert.strictEqual(L.isExpired(now - 4 * L.DAY_MS, now, 3), true);
assert.strictEqual(L.isExpired(now, now, 3), false);

// isWithinActiveHours：普通区间 9-22
assert.strictEqual(L.isWithinActiveHours(9, 9, 22), true);
assert.strictEqual(L.isWithinActiveHours(21, 9, 22), true);
assert.strictEqual(L.isWithinActiveHours(22, 9, 22), false); // 上界开区间
assert.strictEqual(L.isWithinActiveHours(8, 9, 22), false);
// 跨零点 22-6
assert.strictEqual(L.isWithinActiveHours(23, 22, 6), true);
assert.strictEqual(L.isWithinActiveHours(3, 22, 6), true);
assert.strictEqual(L.isWithinActiveHours(6, 22, 6), false);
assert.strictEqual(L.isWithinActiveHours(12, 22, 6), false);
// 全天
assert.strictEqual(L.isWithinActiveHours(4, 0, 0), true);

// dayKey / todaysCount：跨天清零
var d1 = new Date(2026, 6, 2, 10, 0, 0);
var d2 = new Date(2026, 6, 3, 10, 0, 0);
assert.strictEqual(L.dayKey(d1), '2026-07-02');
assert.strictEqual(L.todaysCount({ key: '2026-07-02', count: 5 }, d1), 5);
assert.strictEqual(L.todaysCount({ key: '2026-07-02', count: 5 }, d2), 0); // 新的一天归零
assert.strictEqual(L.todaysCount(null, d1), 0);

// overLimit
assert.strictEqual(L.overLimit(10, 10), true);
assert.strictEqual(L.overLimit(9, 10), false);

// pad3
assert.strictEqual(L.pad3(1), '001');
assert.strictEqual(L.pad3(42), '042');

// randBetween：注入 rnd，两端可达且落在范围内
assert.strictEqual(L.randBetween(20, 90, function () { return 0; }), 20);
assert.strictEqual(L.randBetween(20, 90, function () { return 1; }), 90);
var mid = L.randBetween(20, 90, function () { return 0.5; });
assert.ok(mid >= 20 && mid <= 90);

console.log('ok - all selftests passed');
