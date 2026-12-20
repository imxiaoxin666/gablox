# GALBOX · 视觉小说口袋盒（v0.2 · 新界面 + 内置 Ruffle 运行 Flash）

给 iPhone / iPad 用的 Galgame 启动器与播放器，两条线并行：

- **M1 · PWA（`/` 根目录）**：可添加到主屏幕的 Web App，不需要 Mac、不需要签名、不需要开发者账号就能在 iPhone Safari 上跑起来，现在就能用。
- **M2 · iOS 原生壳（`ios/`）**：SwiftUI + WKWebView 原生 App 工程，带 Files 导入、本机 HTTP 运行时、StoreKit 2、隐私清单与 GitHub Actions 出未签名 IPA 的工作流；并预留了 Ren'Py 原生内核接入点，方案见 `docs/renpy-native-port.md`。

> 定位：只提供运行环境，不包含、不下载、不分发任何游戏内容。请仅导入你合法拥有的作品。

---

## 1. 现在能做什么

**应用壳（`index.html` / `app.js` / `app.css`，v0.2 参考设计稿改版）**
- 底部四 Tab：首页 / 库 / 活动 / 设置
- 首页：沉浸式全屏封面（三张扇形堆叠、横向滑动轮播、指示点）＋ 全部 / 在玩筛选、收藏、搜索；标题、引擎与介绍、状态 / 体积 / 时长芯片、「继续游玩 / 详情」；快捷入口（设置、引擎与运行时、导入文件夹、导入 ZIP）与「最近添加 / 最近游玩」横滑
- 展示柜（库）：搜索（作品名或引擎）、状态标签（全部 / 收藏 / 未开始 / 在玩 / 已通关 / 搁置）、筛选与排序底部弹层（最近游玩 / 导入时间 / 名称 / 体积 + 只看引擎）、按引擎分组的实体书架（三列 + 书脊光带）、批量选择（全选 / 移除所选）
- 活动：本周 / 30 天 / 本月 / 今年 / 全部分段；周期有效游玩大字 + 环比、封面拼贴、四统计块（作品数 / 活动天数 / 连续游玩 / 会话数）；SVG 时长趋势折线面积图；近 16 周故事足迹热力图；引擎偏好占比条
- 设置：主题切换（星夜紫 / 极光青 / 暮色橙，`localStorage` 持久化）、存储与数据、清空记录、外观与背景、导入、关于、开源许可（含 Ruffle 双许可）、隐私等分组行
- 引擎与运行时：可运行 9 / 51 汇总进度条、状态筛选（全部 / 可运行 / 预览 / 原生内核 / 规划）、搜索、每个引擎的「适配要点」标签与详情弹层（含 Ren'Py 移植方案说明）
- 作品详情底部弹层：渐变横幅、收藏、元信息网格、状态切换、启动、两步确认移除

**导入（ZIP 或文件夹）**
- 选择文件夹（`webkitdirectory`）或 `.zip`；自研 ZIP 解析（store / deflate，不依赖第三方库，ZIP64/加密/分卷会给出明确报错）
- 自动过滤 `__MACOSX`、`.DS_Store`、`._*`；UTF-8 / GBK 文件名兼容
- 作品命名 `titleFrom`：压缩包内只有一个顶层目录时用目录名作标题（如 `星灯夜话/`），否则回退压缩包名
- 自动识别引擎：`.xp3`、`nscript.dat/.___/.nsa`、`renpy/ + game/*.rpyc/.rpymc + .rpa`、`js/rmp?_core.js`、`rgss3a/2a`、`tyrano/ + data/system/config.tjs`、`.ks`、`webgal*`、`.swf`、Unity WebGL（`Build/*.wasm|data|framework.js`，兼容 `.br/.gz`、`.unityweb`）、Godot Web（`.pck + .wasm`）、`index.html` 兜底
- 按引擎选入口：Flash 取最像主影片的 `.swf`（`index/main/game/start/...` 加权），其余 Web 系取最浅的 `index.html`
- 非可运行引擎（KRKR / NScripter / Ren'Py 等）只识别、不写入，弹层说明所属批次并可直接跳到引擎与运行时页
- 导入进度遮罩、配额不足提示、失败自动回滚已写入的文件

**虚拟文件系统（`sw.js`）**
- 作品文件写入 Cache Storage：`<BASE>vg/<gameId>/<encoded/relative/path>`（作品缓存名沿用 `galbox-files-v1`，旧作品不丢）
- Service Worker 拦截 `/vg/**` 并按需返回：MIME 推断（含 `swf`）、中文/空格路径、`Range` 206 分段、目录默认 `index.html`、404 文本
- 所有同源响应统一加 `COOP: same-origin` / `COEP: require-corp` / `CORP: same-origin`，实现跨源隔离（`crossOriginIsolated === true`），支撑 Ruffle WASM、Godot/Unity 多线程
- 应用壳离线缓存升级为 `galbox-shell-v2`（静态资源网络优先 + 缓存兜底），激活时自动清理旧 shell 缓存

**播放器（`play.html` / `play.js`）**
- 全屏 iframe 承载游戏；顶部「作品名 / 引擎」胶囊与「游戏库 / 重载」按钮，2.6 秒自动隐藏，点顶部条区域唤回
- 加载遮罩带呼吸光晕、引擎标签与按引擎定制的提示文案
- Flash 作品：iframe 指向 `runner-flash.html?swf=<作品内 .swf 地址>`，由内置 Ruffle 0.8（WASM）播放；通过 `postMessage` 上报 `galbox-flash-ready / galbox-flash-error`
- 游玩时长统计（每 10 秒 + 切后台/离开时落盘）、按天写入 `daily` / `sessionsByDay` 供活动页图表使用、最近游玩时间
- 示例作品走内置静态路径，导入作品走虚拟文件系统

**内置 Flash 运行时（`runner-flash.html` / `runner-flash.js` / `vendor/ruffle/`）**
- Ruffle 0.8.0（MIT OR Apache-2.0，许可证与 README 一并放在 `vendor/ruffle/`，未压缩文件约 29 MB）
- `RufflePlayer.config`：`publicPath`、`autoplay: auto`、`unmuteOverlay: hidden`、`letterbox: on`、`scale: showAll`、`allowScriptAccess: false`、`openUrlMode: confirm` 等
- 加载失败时显示可读原因与「重新载入」按钮；首次启动联网加载 WASM，之后由 Service Worker 缓存（已验证缓存键含 `ruffle.js` 与两个 `.wasm`）

**内置示例作品《星灯 · 夏夜的小小停电》（`demo-game/`）**
- 原创短篇视觉小说：4 个场景（黄昏 / 停电 / 星夜 / 纸灯）、2 次选择、2 个结局
- 打字机文本、选项、自动播放、快进、存档/读档（localStorage）、重来、结局卡
- 纯 CSS 场景：星空、月亮、云山、萤火虫、小镇灯火、漂浮纸灯、场景切换闪白

## 2. 引擎进度

| 档位 | 引擎 | 说明 |
|---|---|---|
| 已可运行（9 个，`RUNNABLE`） | HTML5、TyranoScript、WebGAL、Monogatari、RPG Maker MV、RPG Maker MZ、**Adobe Flash** | Web 系整目录或 ZIP 导入即跑（MV 需为 Web 导出 `www/`）；**Flash 由内置 Ruffle 0.8（WASM）播放 `.swf`**，AS1/AS2 兼容良好、AS3 部分支持；首次启动需联网加载约 15 MB WASM，之后离线可用 |
| 预览（2 个，`beta`） | Unity（WebGL 导出）、Godot（Web 导出） | 有入口即可尝试，已开启跨源隔离；性能看作品体积 |
| 下一批 · 原生内核（3 个，`next`） | **Ren'Py**（优先，MIT，官方支持 iOS）、**ONScripter**（NScripter）、**KRKR**（Kirikiroid2） | 需要 Xcode 工程 + 开源引擎源码移植。**Ren'Py 移植方案与宿主接口已就绪**（`docs/renpy-native-port.md`、`ios/GalBox/Engines/`），运行时待 macOS 构建链接 |
| 规划 / 暂缓（39 个） | RealLive、AVG32、UK2、SiglusEngine、PROTOTYPE、QLIE、EntisGLS、SoftPAL、YU-RIS、Leaf、N2System、CatSystem2、Artemis、ai6win、SystemNNN、PyMO、Pixel Game Maker MV、VNDS、Unity 原生包、AISWIN、MAGES.、WILL / AdvHD、HSP3、Ikura GDL、Majiro、Diesel、ShiinaRio、Musica、CMVS / CVNS、FVP、Godot 原生包、BGI / Ethornell、RScript、RPG Maker VX / VX Ace、AliceSystem3/3.5/4 | 多为社区复刻或逆向内核，兼容成本与法律风险高，先不碰 |

## 3. 本地运行与部署

```bash
cd galbox
python -m http.server 8787
# 电脑浏览器打开 http://127.0.0.1:8787/
```

**在 iPhone 上用：**
1. 把 `galbox/` 整个目录部署到任意 HTTPS 静态托管（GitHub Pages、Cloudflare Pages、Vercel 均可；支持子路径，代码按 `BASE` 相对路径处理）
2. iPhone Safari 打开 → 底部「分享」→「添加到主屏幕」，之后像 App 一样全屏启动
3. 导入作品：在「文件」App 里长按游戏文件夹 →「压缩」→ 回 GALBOX 点「导入 ZIP」

> Service Worker 与离线存储要求 HTTPS 或 localhost；`file://` 直接打开只能看界面和示例作品，不能导入。
> 解压需要 `DecompressionStream('deflate-raw')`，对应 iOS 16.4+ / 新版桌面浏览器。

## 4. 测试（已跑通）

```bash
cd galbox
node test/test.mjs                 # 64 项单测：引擎识别（含新特征）/ 入口选择 / Flash 入口 / 适配配置 / 标题派生 / 路径编码 / ZIP 解压 / 错误分支
python test/make_fixtures.py       # 可选：重新生成 test/tmp 下的最小 SWF 与夹具 ZIP
# 先启动 8787 端口的本地服务器，再跑浏览器端到端（需要本机 Chrome，生成截图到 ../shots/）
node test/cdp.mjs tour             # 首页轮播 / 展示柜 / 详情弹层 / 活动 / 设置 / 引擎与运行时
node test/cdp.mjs demo             # 示例作品完整流程：黄昏→停电→选择→星夜→选择→纸灯→结局
node test/cdp.mjs importflow       # 导入 ZIP → SW 虚拟文件系统运行 → KRKR 拦截 → 引擎清单 → 删除清理
node test/cdp.mjs flashflow        # 导入 Flash 作品 → Ruffle 0.8 初始化并加载 .swf → 缓存 ruffle.js 与 WASM
node test/cdp.mjs activity         # 注入 45 天游玩数据 → 首页多作品轮播 / 活动图表 / 搜索排序 / 主题切换 / 引擎筛选
node test/cdp.mjs ruffle           # 单独探测 runner-flash.html 是否成功初始化 Ruffle
node test/cdp.mjs live            # 线上 HTTPS 托管版冒烟：分享码门禁 → SW 接管 → 跨源隔离 → 导入星灯夜话 → Ruffle 播放
```

关键断言（均已实测通过，控制台无异常）：
- `importflow`：导入 `tyrano-full.zip`（标题取内层目录「星灯物语」）后，播放器内 `#v` 文本为 `JS_OK:HELLO_VFS`，`isolated: true`、`frameIsolated: true`，删除后作品缓存键清零
- `flashflow`：导入 `flash.zip`（标题「星灯夜话」）→ 详情页出现「Ruffle 0.8 WASM」标签 → 启动后 `ruffle: true`、错误层隐藏、iframe 跨源隔离为 `true`，日志出现 `Ruffle WASM module has been initialized` 与 SWF 加载记录，shell 缓存包含 `ruffle.js` 与两个 `.wasm`
- `activity`：本月 `8.4 小时`（3 部 / 6 天 / 6 天 / 33 条，环比 `↘ -59.0%`）、搜索 `flash` 命中「星灯夜话」、按状态筛出「星灯物语」、批量选择「已选 3 部」、主题切到极光青（`data-theme="cyan"`）、原生内核筛选列出 KRKR / NScripter / Ren'Py

## 5. 目录结构

```
galbox/                              # ← 若用 GitHub Actions 构建原生壳，把本目录作为仓库根推送
├─ index.html / app.css / app.js     # M1 应用壳：首页 / 库 / 活动 / 设置 / 引擎与运行时 + 底部弹层
├─ play.html / play.css / play.js    # M1 播放器壳：iframe、悬浮条、时长与活动数据、Flash 路由
├─ runner-flash.html / runner-flash.js # Flash 运行器：用内置 Ruffle 播放虚拟文件系统里的 .swf
├─ vendor/ruffle/                    # Ruffle 0.8.0（ruffle.js + 两个 .wasm + 许可证 + README，约 29 MB）
├─ sw.js                             # M1 Service Worker：虚拟文件系统、跨源隔离响应头、离线壳 v2
├─ lib.js                            # 引擎目录 / 适配配置、识别、入口选择、ZIP 解压、MIME（浏览器与 Node 共用）
├─ manifest.webmanifest / icons/     # PWA 清单与图标（180/192/512，脚本生成）
├─ demo-game/                        # 内置原创示例《星灯》（原生壳也引用它）
├─ test/                             # 单测 + CDP 端到端场景 + 夹具（make_fixtures.py）
├─ docs/renpy-native-port.md         # M2 · Ren'Py 原生内核移植方案（含源码依据、里程碑、风险）
├─ ios/                              # M2 · XcodeGen 工程 + SwiftUI 原生壳 + 自带 README
└─ .github/workflows/ios-unsigned.yml# M2 · CI：macOS runner 生成未签名 IPA
```

## 6. 离「上架 App Store」还差什么

当前版本**不能直接上架**：它是网页应用。上架需要补齐下面几件事，已在设计上预留了衔接点：

1. **硬门槛**：Apple Developer Program（$99 / 年）+ 一台 Mac（或 GitHub Actions 的 macOS runner / 云 Mac）。
   - 过渡方案：GitHub Actions 用 `xcodebuild` 产出未签名 IPA → Windows 上用 Sideloadly + 自己的免费 Apple ID 签名安装自测（7 天重签）。
2. **原生壳**：✅ 代码已交付（`ios/`，见 §8）：SwiftUI 原生库/详情/设置 + `WKWebView` 播放器 + 只监听 127.0.0.1 的本机 HTTP 服务（替代 Service Worker）+ Files 导入与后台解压 + StoreKit 2 内购（代码就绪、入口默认隐藏）。**尚待首次在 macOS / CI 上编译与真机验证**；本地通知、iCloud 同步未做。
3. **引擎包**：Web 系引擎继续随包或按需下载（注意 4.7 / App Store 对下载内容的规则）；原生内核（Ren'Py / ONScripter / KRKR）做成 xcframework 或独立 target，按批次上。
4. **审核合规**（对标 NekoBox / Galplay / PC喵 的写法）：
   - 类别选「工具」而非「游戏」，不带游戏商店/下载目录；
   - 只带自研示例或开源示例，描述明确「不提供、不分发游戏内容，仅运行用户合法拥有的作品」；
   - 隐私标签「不收集数据」、无账号、无追踪；年龄分级如实填写；准备 4.7.1 的过滤/举报说明。
5. **中国区**：App 备案（备案名 = 图标显示名 = 中国区店名，三处一致）+ App Store Connect「App 合规」页的安全评估等声明；不碰需要版号的游戏内容分发。

## 7. 已知限制

- M1 只运行 Web 系引擎与 Flash（Ruffle）；KRKR / NScripter / Ren'Py 及以下均为「识别但不导入」
- Flash 兼容性取决于 Ruffle：AS1/AS2 与常见视觉小说玩法（AVM1、帧脚本、简单按钮）良好，AS3 / AVM2 与部分加密或依赖特定 Flash Player 私有行为的作品可能画面缺失、脚本报错；`.swf` 需随包提供，不加载外部二进制插件
- 首次播放 Flash 作品需要联网下载 Ruffle WASM（约 15 MB，已随仓库内置；Service Worker 缓存后离线可用）；Ruffle 通过 `publicPath` 从同源 `vendor/ruffle/` 加载，部署时必须连同该目录一起上传
- ZIP 不支持分卷、加密、ZIP64（>4GB）；iOS 网页存储有配额，数 GB 作品可能写入失败
- 尚无：游戏封面自定义、多存档管理、游戏内翻译、iCloud 同步、手柄映射
- PWA 在 iOS 后台被挂起时导入/解压不会继续，需保持前台
- 原生壳（`ios/`）代码尚未在 Xcode 中编译验证；原生壳里 Web 作品的本地存储（localStorage）按 `127.0.0.1:<端口>` origin 隔离，候选端口（17873–17880）全被占用时会换端口，旧 origin 的 localStorage 存档会读不到（游戏内文件存档、Ren'Py `--savedir` 存档不受影响）

## 8. Milestone 2：iOS 原生壳（`ios/`）与 Ren'Py 方案

**原生壳（代码已写完，本机为 Windows，尚未在 Xcode 里实际编译验证）**

- 架构：SwiftUI 原生界面（游戏库 / 详情 / 设置 / 引擎清单 51 项）+ WKWebView 只负责运行 Web 系作品；作品文件存 `Library/Application Support/GalBox/Games/<id>/`，每部作品独立存档目录 `Saves/<id>/`；`Documents/Inbox/` 在「文件」App 里可见，方便从电脑拖入 ZIP。
- 为什么不用内嵌 PWA：Service Worker 在 WKWebView 的自定义协议下不可用；原生壳改为只监听 `127.0.0.1` 的本机 HTTP 服务（固定候选端口 17873–17880，Range 206 支持），给 Web 作品一个真实的 `http://` origin，`localStorage` 存档 / `fetch` / WASM 均按标准语义工作。
- Flash 适配（v0.2 与 Web 版同步）：`EngineCatalog.webRunnableKeys` 加入 `flash`（共 9 个可运行）；`player` 对 Flash 作品改用 `makeFlashURL` 生成 `/<token>/app/runner-flash.html?swf=…`；本机服务新增 `/app/` 路由从 App 包读取 `runner-flash.html/.js` 与 `vendor/ruffle/`，所有响应统一带 `COOP: same-origin` / `COEP: require-corp` / `CORP: same-origin`。
- 导入：ZIPFoundation 后台解压（zip slip 防护、过滤 `__MACOSX`/`.DS_Store`/`._*`）或文件夹复制；引擎识别（含 `nscript.___`、`data/system/config.tjs`、`webgal*`、`Build/*.br|.gz`、`.unityweb`、`.rpymc`）、Flash 入口选择与标题派生 `titleFrom`（单顶层目录优先）均与 `lib.js` 同构；未接入引擎统一拦截并说明，不占存储。
- 构建资源：`ios/project.yml` 把仓库根的 `runner-flash.html`、`runner-flash.js` 与 `vendor/`（含 `ruffle/`）作为文件夹引用打进 App；版本号 0.2.0（build 2）；CI 触发路径已包含这三个路径。
- 播放器：悬浮胶囊「游戏库 / 重载」2.6 秒自动隐藏、点顶部唤回；游玩时长每 10 秒与切后台/退出时落盘。
- StoreKit 2：购买 / 恢复 / 权益监听代码就绪，`FeatureFlags.iapEnabled = false`（上架前在 App Store Connect 建商品 `app.galbox.ios.pro` 后打开）。
- 构建：`ios/README.md`（macOS 本地 `xcodegen generate` + `xcodebuild`；无 Mac 用 `.github/workflows/ios-unsigned.yml` 出未签名 IPA → Windows 用 Sideloadly 自签安装）。
- 本轮对 Swift 改动做了静态校验：识别规则正则 19 条与 `lib.js` 逐条一致，`findFlashEntry`（300 组随机路径）与 `titleFrom`（9 组用例）与 JS 镜像结果零差异，改动文件括号配平通过；仍**未在 Xcode 中实际编译**。

**Ren'Py 原生内核移植方案（`docs/renpy-native-port.md`）**

- 结论：以官方 `renios` 生成的单游戏 Xcode 工程为运行时基底，只加入口 trampoline，把 `sys.argv` 设为 `["renpy", <作品目录>, "--savedir", <存档目录>]` 即可运行任意导入的 Ren'Py 作品——`basedir` 与 `--savedir` 均为 Ren'Py 源码原生支持，且 `--savedir` 会覆盖 iOS 默认写 Documents 的存档路径（所有作品混用 persistent 的坑）。
- 路线：R0 可行性验证（macOS，2–3 天）→ R1 运行时参数化 → R2 宿主集成 → R3 版本探测 + 7.8 第二运行时 → R4 上架准备；合计约 2–3 周。
- 已留接口：`RenPyHosting` 协议 + `NativeEngineRegistry`（按类名 `GalBoxRenPyHost` 动态查找）；`PlayerView.prepare()` 的 Ren'Py 分支；`GameStore.saveDirectory(for:)`；未链接时显示 `RenPyRuntime.notLinkedReason`。
- 主要风险：审核 4.7/2.5.2（解释执行用户导入脚本，已有 Spark / NekoBox 等先例）、LGPL 合规（随包许可全文 + 官方声明措辞 + 源码获取方式）、多运行时符号冲突（v1 单运行时 8.5.x）。
