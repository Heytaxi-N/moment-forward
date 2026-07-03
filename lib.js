// 纯逻辑，无 AutoX.js 依赖，faquan.js 与 selftest.js 共用（单一真相源）。
// 这里放"容易写错、值得测"的判断：过期清理、活跃时段(含跨零点)、每日计数日期翻滚、序号。

var DAY_MS = 24 * 60 * 60 * 1000;

// 子目录是否超过保留期（按最后修改时间）
function isExpired(mtimeMs, nowMs, keepDays) {
  return (nowMs - mtimeMs) > keepDays * DAY_MS;
}

// 当前小时是否在活跃时段内。支持跨零点（如 22 到次日 6 点）。
// startH 允许==endH 表示全天。
function isWithinActiveHours(hour, startH, endH) {
  if (startH === endH) return true;
  if (startH < endH) return hour >= startH && hour < endH;   // 普通区间
  return hour >= startH || hour < endH;                      // 跨零点
}

// 每日计数的日期键（本地日期）。传入 Date。
function dayKey(date) {
  var y = date.getFullYear();
  var m = ('0' + (date.getMonth() + 1)).slice(-2);
  var d = ('0' + date.getDate()).slice(-2);
  return y + '-' + m + '-' + d;
}

// 读到的计数记录是否属于今天；不是则应清零。
function todaysCount(record, date) {
  if (!record || record.key !== dayKey(date)) return 0;
  return record.count | 0;
}

function overLimit(count, max) {
  return count >= max;
}

// 3 位序号：1 -> "001"
function pad3(n) {
  return ('00' + n).slice(-3);
}

// [min,max] 毫秒随机，rnd 可注入以便测试（默认 Math.random）
function randBetween(min, max, rnd) {
  var r = (rnd || Math.random)();
  return Math.min(max, min + Math.floor(r * (max - min + 1)));
}

module.exports = {
  DAY_MS: DAY_MS,
  isExpired: isExpired,
  isWithinActiveHours: isWithinActiveHours,
  dayKey: dayKey,
  todaysCount: todaysCount,
  overLimit: overLimit,
  pad3: pad3,
  randBetween: randBetween,
};
