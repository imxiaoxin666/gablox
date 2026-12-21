# GALBOX · 视觉小说口袋盒（v0.7 · 引擎适配 v6：原生 Ren'Py 官方 Web 运行时 + LUCA System + Umineko（onscripter-ru），可运行 17 / 52 + 内存优化）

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
- 引擎与运行时：可运行 17 / 52 汇总进度条、状态筛选（全部 / 可运行 / 预览 / 原生内核 / 规划）、搜索、每个引擎的「适配要点」标签与详情弹层（含 Ren'Py 移植方案与 Web 导出说明）
- 作品详情底部弹层：渐变横幅、收藏、元信息网格、状态切换、启动、两步确认移除

**导入（ZIP 或文件夹）**
- 选择文件夹（`webkitdirectory`）或 `.zip`；自研 ZIP 解析（store / deflate，不依赖第三方库，ZIP64/加密/分卷会给出明确报错）
- 自动过滤 `__MACOSX`、`.DS_Store`、`._*`；UTF-8 / GBK 文件名兼容
- 作品命名 `titleFrom`：压缩包内只有一个顶层目录时用目录名作标题（如 `星灯夜话/`），否则回退压缩包名
- 自动识别引擎：`.xp3`、**NScripter（`nscript.dat` / `nscript.___` / `nscr_sec.dat` / `onscript.nt2|nt3` / `pscript.dat` / `0.utf` / `0.txt` / `00.txt` / `.nsa|ns2|ns3|sar`）**、**RealLive（`Gameexe.ini` + `Seen.txt`，或 `Gameexe.ini` + `.g00`）**、**VNDS（`info.txt` + `script.zip` / `script/` / `script.txt`）**、**Siglus（`Scene*.pck`，优先于 Godot 的 `.pck` 判定）**、`renpy/ + game/*.rpyc/.rpymc + .rpa`、**Ren'Py 官方 Web 导出（`renpy.wasm`/`renpy.data`（含 `.gz`）或 `renpy.js` + `game.zip`）**、`js/rmp?_core.js`、`rgss3a/2a`、`tyrano/ + data/system/config.tjs`、`.ks`、`webgal*`、`.swf`、Unity WebGL（`Build/*.wasm|data|framework.js`，兼容 `.br/.gz`、`.unityweb`）、Godot Web（`.pck + .wasm`）、`monogatari.js/.css`、`index.html` 兜底
- 按引擎选入口：Flash 取最像主影片的 `.swf`（`index/main/game/start/...` 加权）；NScripter / RealLive / VNDS 取标志文件（`0.txt`、`Gameexe.ini`、`info.txt` 等）作为「可运行」判定依据；其余 Web 系取最浅的 `index.html`
- 非可运行引擎（KRKR / 原生 Ren'Py 等）只识别、不写入，弹层说明所属批次并可直接跳到引擎与运行时页
- 导入进度遮罩、配额不足提示、失败自动回滚已写入的文件

**虚拟文件系统（`sw.js`）**
- 作品文件写入 Cache Storage：`<BASE>vg/<gameId>/<encoded/relative/path>`（作品缓存名沿用 `galbox-files-v1`，旧作品不丢）
- Service Worker 拦截 `/vg/**` 并按需返回：MIME 推断（含 `swf`）、中文/空格路径、`Range` 206 分段、目录默认 `index.html`、404 文本
- 所有同源响应统一加 `COOP: same-origin` / `COEP: require-corp` / `CORP: same-origin`，实现跨源隔离（`crossOriginIsolated === true`），支撑 Ruffle WASM、Ren'Py Web、Godot/Unity
- 虚拟文件系统优化：无 `Range` 的普通请求直接把缓存响应的 body 流式透传，不再整文件读入内存（Unity / Godot / Ren'Py 等大体积资源更省内存、首字节更快）；`Range` 206 / HEAD 逻辑保留；MIME 表补 `zip`/`mjs`/`swf`
- 应用壳离线缓存升级为 `galbox-shell-v4`（静态资源网络优先 + 缓存兜底），激活时自动清理旧 shell 缓存；内置 WASM 引擎文件（`vendor/engines/**`）按需首次联网加载后同样进入 shell 缓存
- 虚拟文件系统内存优化：Range 请求（音频/视频拖动、引擎按需读大文件）改为**流式切片**——只搬运所需字节并立即取消读取，不再把整文件读进内存；旧版本作品缓存（无 Content-Length）自动回退到整块读取，大文件区间读取峰值内存 ≈ 一个读取分片

**播放器（`play.html` / `play.js`）**
- 全屏 iframe 承载游戏；右侧边缘常驻半透明悬浮把手（点一下打开菜单，双击重新载入作品；也可点屏幕顶部区域唤出，可在 其他 → 操控设置 关闭）
- **悬浮菜单（参照设计稿）**：深色玻璃圆角面板，右上角依次是攻略（书本，按作品保存的本地攻略编辑器）、截图（粉色相机）、收起；4×2 宫格：存档 / 读档 / 后退 / 快进 / 历史对话 / 自动播放 / 鼠标 / 菜单；第二行「错误报告 › ｜ 性能 HUD（开关）」；底部「其他」「退出」
- **其他页**：画面设置（显示比例 适应 / 16:9 / 4:3、亮度 70–130%、保持屏幕常亮 Wake Lock）、操控设置（顶部点击唤出菜单、震动反馈）、翻译设置、外置对话框（后两项当前保存偏好，供后续接入）；右上角同样有截图与关闭
- **错误报告**：展示播放器版本、作品与引擎、时间、地址、UA、跨源隔离、加载耗时、错误条数与捕获到的脚本错误（父页面 + 同源作品 iframe），可一键复制报告或重新载入作品
- **性能 HUD**：FPS / 本次游玩时长 / JS 堆占用（可用时），状态记忆在 `localStorage`
- **截图**：对 Canvas 渲染的作品直接抓取最大画布导出 PNG 下载；DOM / Flash 画面给出说明并保留系统截屏；带快门闪白反馈
- **GalBox 控制协议**（postMessage）：`galbox-control {action, token}` → 作品回 `galbox-control-ack {action, token, ok, message}`，作品可用 `galbox-state {auto, skip}` 同步开关状态，播放器可下发 `galbox-settings`；内置示例已实现全部 8 个动作（含历史对话面板与后退），未接入的引擎点击后会提示「『引擎』暂未接入……请在作品内操作」
- 加载遮罩带呼吸光晕、引擎标签、作品体量（如「约 128 MB」）与按引擎定制的提示文案（`PROFILES[key].heavy` 驱动慢速提示）
- Flash 作品：iframe 指向 `runner-flash.html?swf=<作品内 .swf 地址>`，由内置 Ruffle 0.8（WASM）播放；通过 `postMessage` 上报 `galbox-flash-ready / galbox-flash-error`
- NScripter / RealLive / VNDS / KRKR / Siglus 作品：iframe 指向 `runner-wasm.html?engine=<ons|pons|rlvm|vnds|krkr|siglus>&id=<作品id>`，由内置 WASM 内核播放；经 `postMessage` 上报 `galbox-wasm-status / galbox-wasm-ready / galbox-wasm-error`
- 游玩时长统计（每 10 秒 + 切后台/离开时落盘）、按天写入 `daily` / `sessionsByDay` 供活动页图表使用、最近游玩时间
- 示例作品走内置静态路径，导入作品走虚拟文件系统

**内置 Flash 运行时（`runner-flash.html` / `runner-flash.js` / `vendor/ruffle/`）**
- Ruffle 0.8.0（MIT OR Apache-2.0，许可证与 README 一并放在 `vendor/ruffle/`，未压缩文件约 29 MB）
- `RufflePlayer.config`：`publicPath`、`autoplay: auto`、`unmuteOverlay: hidden`、`letterbox: on`、`scale: showAll`、`allowScriptAccess: false`、`openUrlMode: confirm`、`logLevel: 'error'`（压掉大量刷屏日志）、`maxExecutionDuration: 30`（重脚本单帧最多执行 30 秒）等
- 加载失败时显示可读原因与「重新载入」按钮；首次启动联网加载 WASM，之后由 Service Worker 缓存（已验证缓存键含 `ruffle.js` 与两个 `.wasm`）

**内置 WASM 引擎（`runner-wasm.html` / `runner-wasm.js` / `vendor/engines/`，v0.5–v0.7）**
- 八个新增可运行引擎，内核均为第三方开源工程的 WebAssembly 构建（整包放在 `vendor/engines/`，来源与许可见 `vendor/engines/LICENSES.md`）：
  - **NScripter → OnscripterYuri 0.7.7（GPL-2.0，WASM）**：支持 `nscript.dat` / `0.txt` / `.nsa`，脚本编码在 GBK / Shift-JIS 间自动识别；作品含 `pscript.dat` / `0.utf` 时自动改用 Ponscripter 内核（`ons/`、`pons/`）
  - **RealLive → rlvm（GPL-3.0，WASM）**：`Gameexe.ini` + `Seen.txt` 的 RealLive 作品（Kanon / Air / Clannad / Little Busters / Planetarian 等）；`rlvm/`
  - **VNDS → VNDS-LOVE（LÖVE / love.js，MIT，WASM）**：`info.txt` + `script.zip` 的 VNDS 移植作品；`vnds/`
  - **KRKR → Kirikiroid2（WASM，nojspi 构建，约 30 MB）**：`data.xp3` / `startup.xp3` / `patch.xp3` 等 `.xp3` 作品；VLFS 按需读取归档、多线程（需跨源隔离）、重实现了约 30 个商业作品常用的插件 DLL；`kirikiri/`
  - **SiglusEngine → siglus_rs（Rust → WASM，MPL-2.0，约 16 MB）**：`Scene*.pck` + `Gameexe` 的 Siglus 作品（Little Busters! / Rewrite+ / Summer Pockets / Steam CLANNAD 等）；`siglus/`
  - **Ren'Py（原生工程）→ 官方 Web 运行时 8.5.3 / 7.8.7（WASM，MIT，约 20 MB）**：直接运行原生 Ren'Py 作品目录（`game/*.rpyc`、`.rpa`，兼容 6.99–8.x），按 `script_version.txt` / `renpy/__init__.py` / bytecode 缓存自动选 8.x 或 7.x 运行时；`stage.js` 对 ≥512 KB 的 `.rpa` 走 1 MB 块 LRU 缓存按需读取、音频 / 纹理做内存回收、`?scale=1` 按 1x 像素渲染（iPhone 上省 4–9 倍显存）；`renpy/`
  - **PROTOTYPE → LUCA System 运行时（Rust → WASM，GPL-3.0，约 0.4 MB）**：`files/SCRIPT.PAK` 的 LUCA 作品（Little Busters! English Edition 等），按需读取 .PAK 区段、无多线程；`luca/`
  - **Umineko Project → onscripter-ru（GPL-2.0，约 7 MB，pthreads）**：`default.cfg` + `*.file` + `game.hash`，WasmFS 按需切片读取（12 GB 作品只读用到的部分）、OffscreenCanvas 独立线程渲染、`--ramlimit` 限缓存；`onsru/`
- `runner-wasm.js` 负责：从 Cache Storage 列举作品文件（`/vg/<id>/`）→ 去掉压缩包/文件夹的单层顶层目录 → 生成真实 `File` 对象（带 `webkitRelativePath`）交给运行器页面 → 等待引擎上报 `running` 后通知 `play.js` 关闭加载遮罩
- 每个引擎在独立同源 iframe 中运行（`vendor/engines/<name>/xxx.html`），消息经 `source` 字段区分；跨源隔离（COOP/COEP）同样生效
- 原生壳模式：`iOS` 本地服务没有 Cache Storage，`runner-wasm.js` 以 `native=1&base=…&files=…&title=…` 走 `/<token>/api/<gameId>/files`（JSON 文件清单）+ `/<token>/g/<gameId>/…`，与 Web 版共用同一套运行器
- 首次启动需联网加载对应内核（每引擎一次：rlvm/ons/vnds/luca 约 0.4–7 MB，onsru 约 7 MB，siglus 约 16 MB，renpy 约 20 MB，krkr 约 30 MB），之后由 Service Worker 缓存离线可用；KRKR 走 VLFS、Umineko 走 WasmFS、Ren'Py 走 1 MB 块 LRU、LUCA 走 .PAK 区段——大作品均按需读取，不必整读入内存
- KRKR 运行器来自社区 Kirikiroid2 Web 构建（`nojspi` 变体：不依赖 Safari 27 才有的 JSPI，iOS 16.4+ 可用），需要 `crossOriginIsolated === true`（SW / 原生壳已统一提供 COOP+COEP）

**内置示例作品《星灯 · 夏夜的小小停电》（`demo-game/`）**
- 原创短篇视觉小说：4 个场景（黄昏 / 停电 / 星夜 / 纸灯）、2 次选择、2 个结局
- 打字机文本、选项、自动播放、快进、存档/读档（localStorage）、重来、结局卡
- 接入 **GalBox 控制协议**：支持悬浮菜单的存档 / 读档 / 后退（`rewind`）/ 快进 / 历史对话面板 / 自动播放 / 菜单（回到开头）；点「鼠标」会说明触屏阅读不需要鼠标模式
- 纯 CSS 场景：星空、月亮、云山、萤火虫、小镇灯火、漂浮纸灯、场景切换闪白

## 2. 引擎进度

| 档位 | 引擎 | 说明 |
|---|---|---|
| 已可运行 · 稳定（10 个，`ready`） | HTML5、TyranoScript、WebGAL、Monogatari、RPG Maker MV、RPG Maker MZ、**Adobe Flash**（Ruffle 0.8）、**NScripter**（OnscripterYuri / Ponscripter / onscripter-ru）、**KRKR**（Kirikiroid2）、**Ren'Py（原生工程）** | Web 系整目录或 ZIP 导入即跑（MV 需为 Web 导出 `www/`）；Flash 播放 `.swf`；NScripter 由内置 ONSCripter WASM 运行 `nscript.dat` / `0.txt` / `.nsa`（GBK 与 Shift-JIS 自动识别），Umineko Project 自动改走 onscripter-ru 内核；KRKR 由内置 Kirikiroid2 WASM 运行 `.xp3`（VLFS 按需读取、多线程 + 跨源隔离、常用插件 DLL 重实现）；Ren'Py 原生工程由官方 Web 运行时直接运行 |
| 预览 · 可运行但兼容性看作品（7 个，`beta`，同在 `RUNNABLE`） | Unity（WebGL 导出）、Godot（Web 导出）、Ren'Py（Web 导出）、**RealLive**（rlvm）、**VNDS**（VNDS-LOVE）、**SiglusEngine**（siglus_rs）、**PROTOTYPE（LUCA System）** | 均已有可跑的内核并进 `RUNNABLE`：Unity/Godot/Ren'Py Web 为官方或 WASM 导出包；RealLive 由 rlvm WASM 运行 `Gameexe.ini + Seen.txt` 的完整作品；VNDS 由 LÖVE WASM 运行 `info.txt + script.zip`；SiglusEngine 由 siglus_rs WASM 运行 `Scene*.pck` + `Gameexe`；PROTOTYPE 由 LUCA System 运行时读取 `files/SCRIPT.PAK` |
| 下一批 · 原生内核（0 个） | （无） | 原生 Ren'Py 工程已由官方 Web 运行时覆盖（`renpy`），KRKR / NScripter / RealLive / VNDS / Siglus / PROTOTYPE 均由内置 WASM 内核覆盖；`next` 档已清空 |
| 规划 / 暂缓（35 个） | AVG32、UK2、QLIE、EntisGLS、SoftPAL、YU-RIS、Leaf、N2System、CatSystem2、Artemis、ai6win、SystemNNN、PyMO、Pixel Game Maker MV、Unity 原生包、AISWIN、MAGES.、WILL / AdvHD、HSP3、Ikura GDL、Majiro、Diesel、ShiinaRio、Musica、CMVS / CVNS、FVP、Godot 原生包、BGI / Ethornell、RScript、RPG Maker VX / VX Ace、AliceSystem3/3.5/4 | 均为 Windows 原生/闭源引擎：没有公开规范与现成的开源 WASM 重实现，逐个逆向重写成本极高，暂未接入（保留识别与适配配置；后续候选：RPG Maker VX / VX Ace 的 mkxp-z Web 内核、AliceSoft System 3/3.5/4 的 xsystem 系列 Web 内核） |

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
node test/test.mjs                 # 137 项单测：引擎识别（含 WASM 运行器八引擎、Ren'Py Web 导出、Monogatari、Siglus、LUCA、Umineko）/ 入口选择 / 适配配置 / 标题派生 / 路径编码 / ZIP 解压 / 错误分支
python test/make_fixtures.py       # 先生成 test/tmp 下的全部夹具 ZIP / SWF（端到端场景需要；仓库不追踪这些生成物）
# 先启动 8787 端口的本地服务器，再跑浏览器端到端（需要本机 Chrome，生成截图到 ../shots/）
node test/cdp.mjs tour             # 首页轮播 / 展示柜 / 详情弹层 / 活动 / 设置 / 引擎与运行时
node test/cdp.mjs demo             # 示例作品完整流程：黄昏→停电→选择→星夜→选择→纸灯→结局
node test/cdp.mjs importflow       # 导入 ZIP → SW 虚拟文件系统运行 → KRKR 拦截 → 引擎清单 → 删除清理
node test/cdp.mjs flashflow        # 导入 Flash 作品 → Ruffle 0.8 初始化并加载 .swf → 缓存 ruffle.js 与 WASM
node test/cdp.mjs activity         # 注入 45 天游玩数据 → 首页多作品轮播 / 活动图表 / 搜索排序 / 主题切换 / 引擎筛选
node test/cdp.mjs ruffle           # 单独探测 runner-flash.html 是否成功初始化 Ruffle
node test/cdp.mjs engines2         # 引擎适配 v3：导入 Ren'Py Web 导出包与 Monogatari 作品 → 识别 / 书架分组 / 运行断言 → 引擎页 17 / 52
node test/cdp.mjs renpyflow        # 引擎适配 v6：Ren'Py 原生工程（自动选 7/8 运行时）启动 + LUCA / Umineko 识别与错误链路
node test/cdp.mjs memflow          # 内存优化回归：Range 流式切片（206/416/后缀/开放区间/HEAD/旧缓存回退/40 MB 大文件分片）
node test/cdp.mjs wasmflow         # 引擎适配 v4/v5：导入 NScripter / VNDS / KRKR / Siglus / RealLive 夹具 → 启动内置 WASM 内核 → 状态与缓存断言
node test/cdp.mjs overlay          # 悬浮菜单 v0.4：主面板 8 宫格 / 存档·自动控制协议 / 性能 HUD / 其他页 4 项设置 / 攻略保存 / 错误报告 / 截图说明 / 历史对话与后退 / 退出回库 / 非协议引擎降级提示
node test/cdp.mjs live            # 线上 HTTPS 托管版冒烟：分享码门禁 → SW 接管 → 跨源隔离 → 导入星灯夜话 → Ruffle 播放（注意：线上链接目前仍是 v0.2）
```

关键断言（均已实测通过，控制台无异常）：
- `importflow`：导入 `tyrano-full.zip`（标题取内层目录「星灯物语」）后，播放器内 `#v` 文本为 `JS_OK:HELLO_VFS`，`isolated: true`、`frameIsolated: true`，删除后作品缓存键清零
- `flashflow`：导入 `flash.zip`（标题「星灯夜话」）→ 详情页出现「Ruffle 0.8 WASM」标签 → 启动后 `ruffle: true`、错误层隐藏、iframe 跨源隔离为 `true`，日志出现 `Ruffle WASM module has been initialized` 与 SWF 加载记录，shell 缓存包含 `ruffle.js` 与两个 `.wasm`
- `activity`：本月 `8.4 小时`（3 部 / 6 天 / 6 天 / 33 条，环比 `↘ -59.0%`）、搜索 `flash` 命中「星灯夜话」、按状态筛出「星灯物语」、批量选择「已选 3 部」、主题切到极光青（`data-theme="cyan"`）、原生内核筛选已空（`next` 档清空）
- `overlay`（v0.4）：主面板 8 个按钮顺序为「存档 / 读档 / 后退 / 快进 / 历史对话 / 自动播放 / 鼠标 / 菜单」，右上角「攻略 / 截图 / 收起菜单」，第二行「错误报告｜性能 HUD」，底部「其他 / 退出」；存档后示例作品 localStorage 出现存档记录；自动播放切换后 `.tile[data-act=auto]` 进入激活态；HUD 开启后显示 `60 FPS` 与计时；其他页 4 行齐全，切 16:9 后 `#frameWrap` 变为 `ratio-169`、亮度 115% 时滤镜为 `brightness(1.15)`、翻译/外置开关后列表显示「已开启」；攻略保存到 `galbox.guide.v1.<作品id>`；错误报告含版本 / 作品 / 引擎 / 环境；历史对话打开后自动收起面板并列出 2 条记录，后退回到上一句；退出后落到 `/index.html#library` 的「库」标签；在未接入协议的 Monogatari 作品里点存档会提示「『Monogatari』暂未接入『存档』快捷控制，请在作品内操作」，控制台无报错
- `engines2`（v0.3）：`renpyweb.zip` 被识别为「Ren'Py（Web 导出）」、按引擎分组上架；启动后 iframe 内 `game.zip` 以 `application/zip` 读取、`renpy.wasm` 可 fetch 且 `WebAssembly.validate` 通过，加载提示显示耗时说明，`isolated` / `frameIsolated` 均为 `true`；`monogatari.zip` 被识别为 Monogatari，样式与脚本生效（`MONOGATARI_OK`，文字 `rgb(255, 200, 80)`）；引擎页汇总 `15 / 52`（可运行 9 · 预览 6 · 原生内核 1 · 规划 36），预览筛选含 Unity / Godot / Ren'Py Web / RealLive / SiglusEngine / VNDS
- `renpyflow`（v0.7）：`renpy.zip`（`game/script.rpy` + `options.rpy` + `script_version.txt`）被识别为「Ren'Py」，按 `script_version.txt` 选 Ren'Py 7 运行时，`?scale=1` 渲染、启动后画面出现（canvas 390×844）、`frameIsolated: true`，缓存命中 `renpy7.html / stage.js / v7/index.wasm / engine-7.8.7.zip`；`luca.zip` 识别为「PROTOTYPE（LUCA System）」并加载 LUCA 内核（假 PAK 报 `malformed PAK header`）；`umineko.zip` 识别为 NScripter 并路由到 `onscripter-ru` 内核（假 `.file` 报 `Corrupt game data`，错误文案不再被「作品已退出」覆盖）
- `memflow`（v0.7）：Range 单段 / 后缀 / 开放区间均 206、越界 416、HEAD 带长度空 body、旧缓存（无 Content-Length）回退、40 MB 大文件中段 4 字节流式切片仅 14 ms——全部通过
- `wasmflow`（v0.5–v0.6）：`nscript.zip` → 识别为 NScripter，详情页显示「NScripter（ONScripter）· 内置 WASM 引擎」，启动后日志出现 `ONScripter Yuri 0.7.7`、`Display: 640 x 480`、`Audio: 48000 Hz`，`#loading` 隐藏、`frameIsolated: true`，shell 缓存命中 `ons.html / onsyuri.js / onsyuri.wasm / fallback.ttf`；`vnds.zip` → 识别为 VNDS，日志出现 `Booting Love()...`、`Installing VNDS ...`、`Finished installing`，就绪后画面显示 VNDS-LOVE 书架条目（点按进入）；`krkr-xp3.zip`（`data.xp3` 为最小合法 XP3，含 `startup.tjs`）→ 识别为 KRKR，启动后 `rtSrc = vendor/engines/kirikiri/nojspi/index.html`，`#loading` 隐藏、canvas 780×1688、`frameIsolated: true`，shell 缓存命中 `kirikiri/nojspi/index.{html,js,wasm}、vlfs.js、assets.zip、noberu-glue.js`；`siglus.zip`（假 `Scene.pck`）→ 识别为 SiglusEngine，`rtSrc = vendor/engines/siglus/noberu.html`，引擎上报 `running (980×551)` 并关闭加载遮罩，随后因假数据解析失败抛 wasm 异常（预期，仅验证「识别 → 启动 → 内核 running」）；`reallive.zip`（仅有最简 `Gameexe.ini` + `Seen.txt`，不是完整作品）→ 识别为 RealLive 并加载 rlvm，但 rlvm 报 `Unknown Gameexe key 'REGNAME'` 并停止响应——rlvm 需要完整 RealLive 作品目录，此夹具仅验证「识别 → 启动 → 引擎加载」链路

## 5. 目录结构

```
galbox/                              # ← 若用 GitHub Actions 构建原生壳，把本目录作为仓库根推送
├─ index.html / app.css / app.js     # M1 应用壳：首页 / 库 / 活动 / 设置 / 引擎与运行时 + 底部弹层
├─ play.html / play.css / play.js    # M1 播放器壳：iframe、悬浮条、时长与活动数据、Flash 路由
├─ runner-flash.html / runner-flash.js # Flash 运行器：用内置 Ruffle 播放虚拟文件系统里的 .swf
├─ runner-wasm.html / runner-wasm.js # WASM 引擎运行器：NScripter / RealLive / VNDS（Web 缓存模式 + 原生壳清单模式）
├─ vendor/ruffle/                    # Ruffle 0.8.0（ruffle.js + 两个 .wasm + 许可证 + README，约 29 MB）
├─ vendor/engines/                   # 内置 WASM 引擎内核：rlvm/、ons/、pons/、vnds/、kirikiri/、siglus/、renpy/、luca/、onsru/、assets/、LICENSES.md（约 136 MB）
├─ sw.js                             # M1 Service Worker：虚拟文件系统、跨源隔离响应头、离线壳 v4、Range 流式切片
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
3. **引擎包**：Web 系引擎继续随包或按需下载（注意 4.7 / App Store 对下载内容的规则）；原生 Ren'Py 已由官方 Web 运行时覆盖，无需再移植原生内核。已做 Web 导出的 Ren'Py 作品走 `renpyweb`，原生工程走 `renpy`。
4. **审核合规**（对标 NekoBox / Galplay / PC喵 的写法）：
   - 类别选「工具」而非「游戏」，不带游戏商店/下载目录；
   - 只带自研示例或开源示例，描述明确「不提供、不分发游戏内容，仅运行用户合法拥有的作品」；
   - 隐私标签「不收集数据」、无账号、无追踪；年龄分级如实填写；准备 4.7.1 的过滤/举报说明。
5. **中国区**：App 备案（备案名 = 图标显示名 = 中国区店名，三处一致）+ App Store Connect「App 合规」页的安全评估等声明；不碰需要版号的游戏内容分发。

## 7. 已知限制

- M1 运行 Web 系引擎、Flash（Ruffle）、Ren'Py 官方 Web 导出包，以及内置 WASM 内核的 NScripter / RealLive / VNDS；KRKR、未做 Web 导出的 Ren'Py 工程、Siglus 及以下均为「识别但不导入」
- Ren'Py：原生工程走官方 Web 运行时（`renpy`，8.5.3 / 7.8.7 自动选），Web 导出包走 `renpyweb`；Live2D 不支持，视频受浏览器能力限制；`.rpa` 大文件按需读取，仍要求整部作品能装进浏览器内存（但已按块 LRU 显著降低峰值）
- Flash 兼容性取决于 Ruffle：AS1/AS2 与常见视觉小说玩法（AVM1、帧脚本、简单按钮）良好，AS3 / AVM2 与部分加密或依赖特定 Flash Player 私有行为的作品可能画面缺失、脚本报错；`.swf` 需随包提供，不加载外部二进制插件
- 首次播放 Flash 作品需要联网下载 Ruffle WASM（约 15 MB，已随仓库内置；Service Worker 缓存后离线可用）；Ruffle 通过 `publicPath` 从同源 `vendor/ruffle/` 加载，部署时必须连同该目录一起上传
- ZIP 不支持分卷、加密、ZIP64（>4GB）；iOS 网页存储有配额，数 GB 作品可能写入失败
- 悬浮菜单的「存档 / 读档 / 后退 / 快进 / 历史对话 / 自动播放 / 鼠标 / 菜单」目前只有内置示例实现了完整控制协议；其余引擎（Tyrano / RPG Maker / Flash / Ren'Py Web 等）点击后会提示暂未接入，需各引擎适配器接入 `galbox-control`
- 「翻译设置」「外置对话框」当前只保存开关偏好，离线翻译 / 外置对话框引擎尚未实现；「鼠标」模式对触屏示例无效
- 截图仅支持 Canvas 渲染画面（DOM / Flash 画面请用系统截屏）
- NScripter / RealLive / VNDS 三个 WASM 引擎：首次启动需联网一次（约 5–7 MB），作品文件会整批读成 Blob，超大作品占用内存高；RealLive 需要完整的 `Gameexe.ini` + `Seen.txt` 作品目录，最小夹具无法启动，遇到不兼容作品时 rlvm 可能让页面停在加载页（重新打开应用即可）；VNDS 启动后先显示 VNDS-LOVE 书架条目（点按封面进入阅读，用方向键 + 确定选择）；三者的存档保存在浏览器 IndexedDB 中（rlvm 的 `/home` 由同一浏览器内所有 RealLive 作品共用）
- KRKR / SiglusEngine（v0.6）：KRKR 需完整 `.xp3` 作品（夹具为最小自造 XP3，只验证到内核启动出画布）；首次启动加载约 30 MB 内核，低端机首帧较慢；nojspi 构建需要 iOS 16.4+ 与跨源隔离；SiglusEngine 的 siglus_rs 内核较新、兼容性仍在完善（假 `Scene.pck` 会触发 wasm 异常）；两者存档均在浏览器 IndexedDB 中
- 其余 36 个引擎（BGI、CatSystem2、YU-RIS、Majiro、QLIE、Artemis、AliceSystem、RPG Maker VX / VX Ace 等）目前没有可用的开源 WASM 内核，逐个逆向重写不在本轮范围
- 尚无：游戏封面自定义、多存档管理、游戏内翻译、iCloud 同步、手柄映射
- PWA 在 iOS 后台被挂起时导入/解压不会继续，需保持前台
- 原生壳（`ios/`）代码尚未在 Xcode 中编译验证；原生壳里 Web 作品的本地存储（localStorage）按 `127.0.0.1:<端口>` origin 隔离，候选端口（17873–17880）全被占用时会换端口，旧 origin 的 localStorage 存档会读不到（游戏内文件存档、Ren'Py `--savedir` 存档不受影响）

## 8. Milestone 2：iOS 原生壳（`ios/`）与 Ren'Py 方案

**原生壳（代码已写完，本机为 Windows，尚未在 Xcode 里实际编译验证）**

- 架构：SwiftUI 原生界面（游戏库 / 详情 / 设置 / 引擎清单 51 项）+ WKWebView 只负责运行 Web 系作品；作品文件存 `Library/Application Support/GalBox/Games/<id>/`，每部作品独立存档目录 `Saves/<id>/`；`Documents/Inbox/` 在「文件」App 里可见，方便从电脑拖入 ZIP。
- 为什么不用内嵌 PWA：Service Worker 在 WKWebView 的自定义协议下不可用；原生壳改为只监听 `127.0.0.1` 的本机 HTTP 服务（固定候选端口 17873–17880，Range 206 支持），给 Web 作品一个真实的 `http://` origin，`localStorage` 存档 / `fetch` / WASM 均按标准语义工作。
- 播放器悬浮菜单 v0.4 目前只在 Web 播放器（`play.*`）实现；原生壳 `PlayerView` 仍是旧版顶部悬浮胶囊，后续再把同一套菜单与协议桥接到 SwiftUI（通过 `WKWebView.evaluateJavaScript` 注入 `postMessage`）。
- 引擎适配 v6（v0.7 与 Web 版同步）：`EngineCatalog` 中 `renpy` → ready、`prototype` → beta（`next` 清空、规划 35），`webRunnableKeys` 加入 `renpy` / `prototype`（共 17 个可运行）；`EngineDetector` 新增 `isOnsRu` / `isLuca`、`nscriptRuntime` 返回 `onsru`、`findWasmEntry` 支持 Ren'Py / LUCA 入口、`wasmRuntimeFor` 增 `renpy` / `luca`；`PlayerView` 路由到 `runner-wasm.html`；`vendor/engines/{renpy,luca,onsru}` 随 `vendor/` 打包；`project.yml` 0.7.0 / 7。
- 引擎适配 v5（v0.6 与 Web 版同步）：`EngineCatalog` 中 `krkr` → ready、`siglus` → beta（预览 6、原生 1、规划 36），`webRunnableKeys` 加入 `krkr` / `siglus`（共 15 个可运行）；`EngineDetector` 的 `findWasmEntry` 增加 `.xp3` / `Scene*.pck` 入口选择，`wasmRuntimeFor` 增加 `krkr` / `siglus`；`PlayerView` 对两者路由到 `runner-wasm.html`；`vendor/engines/**` 已随 `vendor/` 打包；`project.yml` 0.6.0 / 6。v0.6 起上传包（`git archive`）通过 `.gitattributes` 的 `export-ignore` 排除 `test/`，网页上传文件数保持 ≤ 100（仓库本身仍保留测试）。
- 引擎适配 v4（v0.5 与 Web 版同步）：`EngineCatalog.engines` 状态同步（`nscript` ready、`reallive` / `vnds` beta，预览 5、原生 2、规划 37）、`webRunnableKeys` 加入 `nscript` / `reallive` / `vnds`（共 13 个可运行）；`EngineDetector` 同步新识别规则（NScripter 扩展标记、RealLive、VNDS、Siglus）与 `findWasmEntry` / `nscriptRuntime` / `wasmRuntimeFor`；`LocalGameServer` 增加 `/<token>/api/<gameId>/files` 文件清单与 `makeWasmURL`，`/app/` 路由放行 `runner-wasm.*` 与 `vendor/engines/**`；`PlayerView` 对三个引擎路由到 `runner-wasm.html`；`project.yml` 打包运行器与 `vendor/`（版本 0.5.0 / 5）。
- 引擎适配 v3（v0.3 与 Web 版同步）：`EngineCatalog.engines` 增至 52 项、`webRunnableKeys` 加入 `renpyweb`（共 10 个可运行）；`EngineDetector` 新增 `isRenPyWebExport` 与 Monogatari 识别、MIME 补 `zip`；`SettingsView` 引擎说明与 `EnginesView` 计数/标签同步。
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
