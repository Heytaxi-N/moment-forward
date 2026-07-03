// faquan.js —— 朋友圈半自动发圈(AutoX.js)。仅用小号！"发表"由你手点。
// 原理：微购"批量下载"把商品图存到 DL_DIR + 文案进剪贴板；本脚本把前9张置顶为相册最新，
// 自动走 微信→发现→朋友圈→相机→从相册选择，勾前9张→完成→粘文案，停在发布页等你发表。
// 一个按钮「发这些」：读微购当前屏幕勾选的多条，逐条 下载→选图→填文案→停发布页等你发表→自动下一条。
"use strict";
var lib = require('./lib.js');
auto.waitFor();

var CFG = {
  DRY_RUN: false,                // true=只打日志不动微信；false=真走选图流程(仍需你手点发表)
  MAX_IMG: 9,                    // 朋友圈单条最多9张
  KEEP_DAYS: 3,
  DAILY_MAX: 30,
  ACTIVE_START: 8, ACTIVE_END: 23,
  DL_DIR: "/sdcard/DCIM/0wsxc/downloadFile",
  TMP: "/sdcard/DCIM/faquan_tmp",// 把要发的前9张拷这，置顶为相册最新
  riskWords: ["操作频繁", "存在异常", "被限制", "重新登录", "环境异常"],
  // 微购列表是WebView读不到文字，以下按实测坐标点(此机720宽)：
  CIRCLE_X: 52,          // 左侧勾选圆圈的 x
  SHARE_BTN: [592, 1544],// 底部“批量分享”按钮
  DL_BTN: [88, 1400],    // 弹窗“批量下载”
  WX_CAM: [669, 115],    // 朋友圈右上角相机(desc拍照分享)兜底坐标
  GAP_MIN: 5, GAP_MAX: 20,  // 条与条之间随机停顿(秒)，更像真人
};
var WX_PKG = "com.tencent.mm";
var WG_PKG = "com.truedian.dragon";
var storage = storages.create("faquan");
var LOG = "/sdcard/faquan_log.txt";
function logf(m) { try { files.append(LOG, new Date().toLocaleTimeString() + " " + m + "\n"); } catch (e) { } }

// ---------- 基础 ----------
function dlFiles() {
  return files.exists(CFG.DL_DIR)
    ? files.listDir(CFG.DL_DIR, function (n) { return /\.(jpg|jpeg|png|webp)$/i.test(n); }).sort()
    : [];
}
function todayCount() { return lib.todaysCount(storage.get("daily"), new Date()); }
function bumpCount() { storage.put("daily", { key: lib.dayKey(new Date()), count: todayCount() + 1 }); }
function assertNoRisk() {
  for (var i = 0; i < CFG.riskWords.length; i++)
    if (textContains(CFG.riskWords[i]).exists()) throw new Error("风控提示:" + CFG.riskWords[i] + "，中止");
}
function guardOk() {
  if (!lib.isWithinActiveHours(new Date().getHours(), CFG.ACTIVE_START, CFG.ACTIVE_END)) { toast("不在活跃时段"); return false; }
  if (lib.overLimit(todayCount(), CFG.DAILY_MAX)) { toast("已达每日上限"); return false; }
  return true;
}
function cleanupDL() {
  if (!files.exists(CFG.DL_DIR)) return;
  var now = Date.now();
  dlFiles().forEach(function (n) {
    var p = files.join(CFG.DL_DIR, n);
    if (lib.isExpired(new java.io.File(p).lastModified(), now, CFG.KEEP_DAYS)) { files.remove(p); media.scanFile(p); }
  });
}

// ---------- 微信朋友圈：置顶图片 → 自动选图 → 粘文案 ----------
// 找到文字后点它 bounds 中心坐标(文字节点常 clickable=false，可点的是父行；点坐标必中)
function tapText(s, to) { var o = text(s).findOne(to || 3000); if (!o) return false; var b = o.bounds(); click(b.centerX(), b.centerY()); return true; }
function tapContains(s, to) { var o = textContains(s).findOne(to || 3000); if (!o) return false; var b = o.bounds(); click(b.centerX(), b.centerY()); return true; }
function clearTmp() {
  files.ensureDir(CFG.TMP + "/");
  files.listDir(CFG.TMP).forEach(function (n) { var p = files.join(CFG.TMP, n); files.remove(p); media.scanFile(p); });
}
function injectNewest(imgs) {   // 把前9张拷进TMP并扫描，使其成为相册最新的9张(选图页选前9=这9张)
  clearTmp();
  var base = Date.now();
  imgs.forEach(function (n, idx) {
    var dst = files.join(CFG.TMP, (base + idx) + ".jpg");
    files.copy(files.join(CFG.DL_DIR, n), dst); media.scanFile(dst);
  });
  sleep(1800);
}
// 无论微信当前在哪个页面，都退回到主界面(底部tab齐全)。被back出微信就重新启动。
function isWxHome() { return text("发现").exists() && text("我").exists() && text("通讯录").exists(); }
function gotoWxHome() {
  for (var t = 0; t < 3; t++) {
    // 用 startActivity 启动主活动(能从后台拉起前台；singleTask 会清掉盖在上面的朋友圈页)
    app.startActivity({ packageName: WX_PKG, className: "com.tencent.mm.ui.LauncherUI" });
    sleep(2200);
    for (var i = 0; i < 4; i++) {
      if (textContains("不保留").exists()) { tapContains("不保留", 1000); sleep(800); continue; } // 丢弃草稿弹窗
      if (isWxHome()) { logf("op:到主界面"); return true; }
      if (currentPackage() !== WX_PKG) break;   // 被back出微信了，跳出去重启
      back(); sleep(900);
    }
  }
  logf("op:主界面?=" + isWxHome());
  return isWxHome();
}
function openPicker() {         // 退到微信主界面 → 发现→朋友圈→相机→从相册(不点“打开微信”)
  if (!gotoWxHome()) { logf("op:回不到微信主界面"); return false; }
  if (!tapText("发现", 4000)) { logf("op:无发现"); return false; } sleep(1500); logf("op:发现");
  if (!tapText("朋友圈", 4000)) { logf("op:无朋友圈"); return false; } sleep(2300); logf("op:朋友圈");
  var cam = descContains("拍照").findOne(3000);
  if (cam) { var cb = cam.bounds(); click(cb.centerX(), cb.centerY()); } else click(CFG.WX_CAM[0], CFG.WX_CAM[1]);
  sleep(1800); logf("op:相机");
  if (!tapText("从相册选择", 5000)) { logf("op:无从相册选择"); return false; } sleep(2200); logf("op:从相册");
  var ok = className("android.widget.CheckBox").findOne(4000) != null; logf("op:选图页=" + ok);
  return ok;
}
function selectFirstN(n) {      // 选图页勾前 n 个(按位置行优先)
  sleep(800);
  var arr = [];
  className("android.widget.CheckBox").find().forEach(function (b) { arr.push(b); });
  arr.sort(function (a, b) { var x = a.bounds(), y = b.bounds(); return x.top !== y.top ? x.top - y.top : x.left - y.left; });
  var k = 0;
  for (var i = 0; i < arr.length && k < n; i++) { arr[i].click(); k++; sleep(280); }
  return k;
}
function postImages(imgs) {     // 发一条：置顶→选图→完成→粘文案，停在发布页
  logf("postImages: " + imgs.length + "张");
  injectNewest(imgs);
  if (!openPicker()) { toast("进不了选图页"); return false; }
  var got = selectFirstN(imgs.length);
  logf("选到 " + got + "/" + imgs.length + " 张");
  tapContains("完成", 3000); sleep(1800);   // 按钮文字是“完成(9)”，用包含匹配
  logf("完成后 前台=" + currentPackage());
  // 发布页：让输入框自己粘贴(后台读剪贴板被禁，粘贴动作可用)
  var edit = className("android.widget.EditText").packageName(WX_PKG).findOne(8000);
  if (edit) { edit.click(); sleep(400); try { edit.paste(); } catch (e) { } }
  assertNoRisk();
  return true;
}
function waitComposeGone() {   // 等你在微信点“发表”后发布页关闭
  var t = 0;
  while (className("android.widget.EditText").packageName(WX_PKG).exists() && t < 600) { assertNoRisk(); sleep(1000); t++; }
}
function waitFresh(before) {    // 等微购把新图下载完
  var t = 0, news = [];
  while (t < 25) {
    sleep(1000); t++;
    news = dlFiles().filter(function (n) { return !before[n]; }).sort();
    if (news.length) {
      sleep(1200);
      var again = dlFiles().filter(function (n) { return !before[n]; }).sort();
      if (again.length === news.length) return again;
      news = again;
    }
  }
  return news;
}

// ---------- 微购：读勾选 / 选中一条 ----------
// 已勾选圆圈=android.view.View；未勾=TextView。都在最左列 x≈32-72(实测)。
function checkedCircles() {
  var res = [];
  className("android.view.View").clickable(true).find().forEach(function (w) {
    var b = w.bounds();
    if (b.left >= 28 && b.left <= 42 && b.right >= 62 && b.right <= 82 && b.top < b.bottom) res.push(w);
  });
  return res;
}
// 勾选行的 y 坐标(圆圈中心)。WebView 读不到文字，只按结构+位置。
function selectedYs() {
  var ys = [];
  checkedCircles().forEach(function (c) { ys.push(c.bounds().centerY()); });
  ys.sort(function (a, b) { return a - b; });
  return ys;
}
function toggleRow(y) { click(CFG.CIRCLE_X, y); }   // 点圆圈切换勾选
// 把当前所有勾选取消干净(重读实际勾选圆圈，不靠记忆；漏勾/多勾都能纠正)
function deselectAllChecked() {
  var cs = checkedCircles(), n = cs.length;
  cs.forEach(function (c) { var b = c.bounds(); click(b.centerX(), b.centerY()); sleep(300); });
  return n;
}
function tapShareBtn() { click(CFG.SHARE_BTN[0], CFG.SHARE_BTN[1]); }
function tapDownload() { click(CFG.DL_BTN[0], CFG.DL_BTN[1]); }  // 弹窗“批量下载”固定坐标
function backToShare() {       // 从微信回到微购(WebView页在微购栈顶，launch 即恢复)
  app.launchPackage(WG_PKG); sleep(1800);
  return currentPackage() === WG_PKG;
}

// ---------- 发这些：读微购当前屏幕的勾选(按位置)，逐条发 ----------
function publishSelected() {
  logf("== 发这些:开始 =="); toast("发这些：开始");
  if (!guardOk()) { logf("被护栏拦下"); return; }
  cleanupDL();
  var ys = selectedYs();
  logf("前台=" + currentPackage() + " 勾选数=" + ys.length + " ys=[" + ys.join(",") + "]");
  if (!ys.length) { toast("没读到勾选"); return; }
  toast("将发 " + ys.length + " 条");
  for (var i = 0; i < ys.length; i++) {
    if (lib.overLimit(todayCount(), CFG.DAILY_MAX)) { toast("达每日上限，停"); break; }
    if (i > 0 && !backToShare()) { logf("没回到微购"); toast("没回到微购，停"); break; }
    var y = ys[i];
    // 关键：发这条前，先把所有勾选清干净，再只勾这一条 → 批量下载只会下这一条
    var cleared = deselectAllChecked(); sleep(400);
    toggleRow(y); sleep(700);
    var nowChecked = checkedCircles().length;
    logf("条" + (i + 1) + " 清" + cleared + "，选y=" + y + "，当前勾选=" + nowChecked);
    if (nowChecked !== 1) { logf("勾选数≠1，跳过防止发错"); toast("第" + (i + 1) + "条勾选异常,跳过"); continue; }
    var before = {}; dlFiles().forEach(function (n) { before[n] = 1; });
    tapShareBtn(); sleep(1300);             // 底部批量分享
    tapDownload(); sleep(600);              // 弹窗批量下载
    var fresh = waitFresh(before);
    logf("条" + (i + 1) + "/" + ys.length + " y=" + y + " 新图=" + fresh.length);
    // 关掉微购“下载成功”弹窗：用返回键，不点“打开微信”(那会把微信带到怪页面)
    if (textContains("打开微信").exists()) { back(); sleep(1000); logf("关下载弹窗(返回)"); }
    if (!fresh.length) { toast("第" + (i + 1) + "条没下到图，跳过"); continue; }
    var imgs = fresh.slice(0, CFG.MAX_IMG);
    if (CFG.DRY_RUN) { logf("[DRY] 条" + (i + 1) + " 取前" + imgs.length); continue; }
    if (!postImages(imgs)) continue;
    bumpCount();
    toast("[" + (i + 1) + "/" + ys.length + "] 核对后点“发表”");
    waitComposeGone();                      // 等你点发表
    clearTmp();                             // 清掉置顶临时图
    if (i < ys.length - 1) {                // 条间随机小停顿，更像真人
      var pause = lib.randBetween(CFG.GAP_MIN, CFG.GAP_MAX) * 1000;
      logf("条间停顿 " + Math.round(pause / 1000) + "s"); sleep(pause);
    }
  }
  logf("发这些完成"); toast("发完 " + ys.length + " 条");
}

// ---------- 悬浮球（单按钮）----------
function run(fn) { threads.start(function () { try { fn(); } catch (e) { toast(e.message); log(e); } }); }
var w = floaty.window(
  <vertical bg="#66000000" padding="6">
    <button id="many" text="发这些" w="96" h="46" textSize="14sp"/>
  </vertical>
);
w.setPosition(20, 380);
w.many.click(function () { logf("按钮:发这些"); run(publishSelected); });
logf("=== 脚本已加载 v15(startActivity拉起) ===");
toast("faquan v15 已加载");
setInterval(function () { }, 100000);
