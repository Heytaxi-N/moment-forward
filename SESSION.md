# 微商朋友圈半自动发圈脚本 — 会话记录 / 交接文档

> 日期：2026-07-02-03　设备：安卓小号 vivo V2443A + 电脑 adb 调试
> 目标：把「微购相册」素材半自动发到微信朋友圈，每条 9 张独立原图 + 文案，**你只手点「发表」**。

---

## 1. 需求与边界

- **需求1**：微购相册素材批量转发到朋友圈。
- **需求2**：自动转发他人朋友圈 → 已否决（风控最敏感 + 搬运他人内容，改为要来原素材自己发）。
- **只做半自动**：脚本备好图文，停在发布页，**发表由人手点**。不做全自动点发表（风控高危、无人核对）。
- **只在安卓小号跑**；iPhone/主号手动发。iPhone 无法做免越狱无障碍自动化。
- 自动化发圈违反微信规范，脚本只降低频率特征、不对抗检测（每日上限/随机间隔/活跃时段/异常熔断）。

## 2. 最终方案（自动选图器）

微购勾选多条 → 点悬浮球「发这些」→ 脚本逐条：
1. 微购里**清空所有勾选，只勾这一条** → 底部「批量分享」→ 弹窗「批量下载」（只下这一条的图+文案进剪贴板）。
2. 取新下载批次**前 9 张**，拷进 `DCIM/faquan_tmp` 并扫描，**置顶为相册最新 9 张**。
3. 返回键关掉微购「下载成功」弹窗。
4. 启动微信 → 退到主界面 → 发现 → 朋友圈 → 相机 → 从相册选择 → **勾最前 9 张** → 「完成(9)」。
5. 发布页里 `edit.paste()` 粘贴文案 → **停住等你点「发表」**。
6. 你发表后 → 自动回微购 → 下一条。条间随机停顿 5–20s。

**为什么不用更快的多图 intent**：微信朋友圈分享入口 `ShareToTimeLineUI` 对第三方 App 的
**多图**分享一律「获取资源失败」（content:// 和 file:// 都试过、ClipData/逐个授权都无效），
**只有单图能进发布页**。多图直接进发布页这条路被微信从根上堵死，只能走自动选图器。

## 3. 真机实测确认的关键事实（改机/换版本时要重新核对）

- 微购包名 `com.truedian.dragon`；「批量分享」列表页是 **WebView**，AutoX **读不到里面的文字**
  （P 编号、按钮文字都读不到），只能读到节点结构 + 按坐标点。
- **勾选圆圈**：已勾=`android.view.View`、未勾=`android.widget.TextView`，都在最左列 x≈32–72。
  → 靠这个可靠识别"哪几条被勾选"（`checkedCircles()`）。
- 坐标（此机 720 宽）：底部「批量分享」= (592,1544)；弹窗「批量下载」= (88,1400)；圆圈 x=52。
- 微购批量下载落点：`/sdcard/DCIM/0wsxc/downloadFile/`，文件名毫秒时间戳升序=图片顺序，取前9。
- 微信是原生页，文字**能读**：相机 desc="拍照分享"；选图页 `android.widget.CheckBox`；
  完成按钮文字是 **「完成(9)」**（带数量，要用 `textContains("完成")`）；主界面判据=同时有"发现/我/通讯录"。
- 微信选图页 = `com.tencent.mm.plugin.gallery.ui.AlbumPreviewUI`；发布页 = `SnsUploadUI`。

## 4. 踩过的坑与结论（避免重复走弯路）

1. **多图 intent 被微信拒** → 放弃 intent，改自动选图器（见上）。
2. **微购列表是 WebView，文字读不到** → 全按位置点；`textMatches` 也失效。
3. **vivo 屏蔽后台 toast** → 看不见提示≠没执行；一律**写日志到 `/sdcard/faquan_log.txt`** 用 adb 读。
4. **vivo 禁止后台启动界面** → 必须给 AutoX 开「后台弹出界面」权限，脚本才能从后台拉起微信。
5. **`app.launchPackage(WX)` 从后台拉不起微信**；`app.startActivity(LauncherUI)` 可以（v15 关键修复）。
6. **微购"下载成功"弹窗的"打开微信"**会把微信带到怪页面导致导航失败 → **不点它，用返回键关弹窗**。
7. **`clickText` 不是 AutoX 函数**（曾误用导致静默中断）；用 `text().findOne().click()` 或坐标。
8. 选择管理：每条发前 `deselectAllChecked()` 重读真实勾选清零、再只勾目标、校验"勾选数=1"才下载，
   杜绝"多条被选中"累积。

## 5. 文件

位于 `/Users/nick/Downloads/朋友圈转发/`：
- **`faquan.js`** — 主脚本（AutoX.js）。已推到手机 `/sdcard/脚本/faquan.js`。悬浮球单按钮「发这些」。
- **`lib.js`** — 纯逻辑（过期清理/活跃时段跨零点/每日计数跨天/随机区间），无 AutoX 依赖。
- **`selftest.js`** — `node selftest.js` 跑 lib 自检（已通过，含 randBetween 越界 bug 的回归）。
- `SESSION.md` — 本文档。

主脚本关键函数：`publishSelected`（多条循环）、`postImages`（置顶+选图+完成+粘文案）、
`openPicker`/`gotoWxHome`（微信导航）、`checkedCircles`/`deselectAllChecked`/`selectedYs`（微购勾选）、
`waitFresh`（等下载）、`waitComposeGone`（等你发表）。

## 6. 当前进度（v15）

- ✅ **单条**完整跑通并真机验证：下载→置顶→导航→选9张→完成→粘文案→停发布页→手点发表。
- ✅ **微购多条选择逻辑**完美：清空→只勾一条→下载，逐条精确（日志 `条1 清2选1`、`条2 清1选1`）。
- 🔧 **多条循环的微信导航**正在调：v13/v14 用 `launchPackage` 拉不起微信（`op:主界面?=false`）；
  **v15 改用 `app.startActivity(LauncherUI)`**，待真机验证能否稳定到主界面并走完 发现→朋友圈→选图。

## 7. 下一步 / 待验证

1. 真机测 v15：微购勾 2–3 条 → 「发这些」→ 看日志 `op:到主界面 → op:发现 → op:朋友圈 →
   op:相机 → op:从相册 → op:选图页=true`，第1条停发布页等发表 → 发表后自动回微购发第2条。
2. 若 `backToShare()`（`launchPackage(WG)`）也偶发拉不起微购，同样改 `startActivity` 到微购的
   `WebviewActivity`。
3. 稳定后再决定是否加"全自动点发表"（用户当前选：不做，风控高危）。

## 8. 使用方法（给用户）

1. 手机装 AutoX.js（org.autojs.autoxjs.v6），授权：无障碍、悬浮窗、存储、**后台弹出界面**（vivo）。
2. `faquan.js` 和 `lib.js` 放同一目录 `/sdcard/脚本/`（faquan 里 `require('./lib.js')`）。
3. 运行 `faquan.js` → 出现悬浮球「发这些」。微信登录**要发的小号**。
4. 微购「批量分享」页勾选要发的条目（当前屏幕内）→ 点「发这些」→ 每条停发布页时核对后手点「发表」。
5. 顶部 `CFG` 可调：`DAILY_MAX` 每日上限、`GAP_MIN/MAX` 条间停顿、`ACTIVE_START/END` 活跃时段、
   `KEEP_DAYS` 素材保留天数、`MAX_IMG` 每条张数（默认9）。

## 9. adb 调试备忘（电脑侧）

- adb 路径 `/opt/homebrew/bin/adb`（brew 装时用 `HOMEBREW_NO_AUTO_UPDATE=1` 跳过清华镜像卡顿）。
- 常掉线：`adb kill-server && adb start-server` 重连。
- 读脚本日志：`adb shell cat /sdcard/faquan_log.txt`。
- 看当前页面：`adb shell dumpsys window | grep mCurrentFocus`。
- 抓控件树：`adb shell uiautomator dump /sdcard/ui.xml && adb pull /sdcard/ui.xml`。
- 截图：`adb exec-out screencap -p > screen.png`。
- 推脚本：`adb push faquan.js /sdcard/脚本/faquan.js`。
