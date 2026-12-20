# Ren'Py 原生内核移植方案（GalBox iOS）

> 目标：在 GalBox 原生壳内运行用户自己导入的 Ren'Py 作品，不内置、不下载、不分发任何游戏内容。
> 依据：2026-12-20 查阅 Ren'Py 官方文档与 `renpy/renpy` 源码（`master` 分支）；文中引用的源码行为均可在对应文件复核。标 **【R0 核对】** 的条目是必须在 macOS 上跑一遍才能定论的部分，不靠猜测落地。

---

## 0. 结论摘要

1. **推荐路线：不改引擎逻辑，只做"启动参数注入"的宿主改造。** 以官方 `renios` 生成的 Xcode 工程为运行时基底，宿主在启动 Ren'Py 前把 `sys.argv` 设为 `["renpy", <作品目录>, "--savedir", <每作品存档目录>]`，即可让同一份引擎运行时运行任意导入的 Ren'Py 作品 —— Ren'Py 源码本身支持位置参数 `basedir` 和 `--savedir`，且 `--savedir` 会覆盖 iOS 默认的 Documents 存档路径（见 §3，均为源码核实结论）。
2. **现有 renios 工程是"单游戏工程"**：官方流程里每个游戏单独 Create Xcode Project，Update 只是把该游戏的 `game/` 同步进去。要支持用户导入的任意作品，必须把"游戏文件目录"从 App 包里外部化到可写容器目录。这是本方案与官方流程的唯一结构性差异，改动集中在**入口 trampoline**（1 个文件）与**打包脚本**。
3. **必须先解决的三个未知数（R0，macOS 上 2–3 天）**：
   - renios 生成工程中设置 `sys.argv` 的确切位置（旧版原型 `prototype/main.c` 里写死为 `base/main.py`）；
   - 引擎运行时文件（`renpy/`、`lib/` 等）与游戏文件（`base/game/`）能否干净分离、`renpy_base` 是否始终指向包内只读目录；
   - 实测单运行时包体增量、冷启动耗时，以及切后台/音频/文本输入的基线表现。
4. **范围与节奏**：M2（本轮）交付原生壳 + 方案 + 宿主接口桩；R0–R4 预计 1 人 2–3 周（需要 macOS 环境）。多运行时（8.5 + 7.8）放 R3，v1 只随包 **Ren'Py 8.5.x 单运行时**，避免符号冲突。
5. **主要风险不在技术，在审核与许可**：导入的 Ren'Py 作品会执行 Python 脚本，需按 4.7（模拟器/解释器类工具）组织申报材料；Ren'Py 含 LGPL 组件，需要按官方要求提供许可声明与源码获取方式（见 §6）。

---

## 1. Ren'Py 的组成与 iOS 现状

| 层 | 内容 | 许可 | 说明 |
|---|---|---|---|
| 引擎（Python） | `renpy/*.py`、`renpy/common/` | MIT 为主，部分 LGPL | 运行时只读，随 App 包分发 |
| 解释器 | CPython（静态库）+ C 扩展（`_renpy` 等） | PSF / MIT | renios 负责编译与链接 |
| 显示/输入/音频 | `renpy.pygame`（8.5 起内置，原 pygame_sdl2）+ SDL（8.5 仍在向 SDL3 迁移） | MIT / LGPL / zlib | iOS 上走 UIKit 后端，无需 JIT |
| 游戏数据 | `game/*.rpyc`、`*.rpa`、图片/音频/字体；`*.rpy` 源码通常已剥离 | 作品自己的许可 | `.rpa` 由引擎直接读取，**不需要解包** |
| 作品版本记号 | `script_version.txt`（可选）；`.rpyc` 内 `version` 字段 | — | 用于选择匹配的运行时版本（§4） |

**官方 iOS 构建流程（Ren'Py 8.x）**，来自 `launcher/game/ios.rpy` 与 iOS 文档：

- Launcher 的 iOS 菜单需要先下载 `renios` 附加包（放在 SDK 的 `renios/` 目录）；
- `Create Xcode Project` 调 `renios.create.create_project(...)`，**为当前项目生成一个独立 Xcode 工程**；
- 工程位置在用户选定的 Xcode Projects 目录，游戏改动后要 `Update Xcode Project` 重新同步 `game/` 文件；
- 最终由 Xcode 编译、签名、安装。

→ 结论：**"引擎能不能在 iOS 上跑"官方已经解决**；我们要做的是把"每作品一个工程"改成"一个宿主 + 外部作品目录"。

---

## 2. 路线对比

| 路线 | 做法 | 工作量 | 升级成本 | 结论 |
|---|---|---|---|---|
| **A. renios 工程改多游戏宿主（推荐）** | 以官方生成工程为基底，新增入口 trampoline 读取宿主传入的 `basedir/savedir`，引擎其余代码不动 | 中 | 低（每次升级重打 1 处补丁） | ✅ 首选 |
| B. 自建 `RenPy.xcframework` | 自行编译 CPython + renpy + SDL 打成 framework，宿主内嵌启动 | 高（等于重做 renios） | 高 | 仅作为 R3 多运行时共存时的封装形态 |
| C. 每作品单独构建 | 用 Launcher 给每个游戏生成工程单独安装 | 低 | — | 用户必须有 Mac，不可行；只用于 R0 基线验证 |

**分阶段路线**：R0 基线验证 → R1 运行时参数化 → R2 宿主集成 → R3 版本兼容与第二运行时 → R4 上架准备。

---

## 3. 关键机制：把"游戏目录"外部化（源码依据）

### 3.1 Ren'Py 启动时如何决定 `basedir / gamedir / savedir`

| 行为 | 源码位置（`renpy/renpy` master） | 对宿主的含义 |
|---|---|---|
| 位置参数 `basedir` 决定作品根；缺省用 `renpy_base` | `renpy/bootstrap.py` `bootstrap()`：`if args.basedir: basedir = os.path.abspath(args.basedir)` | 传入导入作品的目录即可切换游戏 |
| `gamedir` 取 `basedir/game`（依次尝试 `name`、`data`、`launcher/game`） | `renpy.py` `path_to_gamedir(basedir, name)` | 作品目录**保留 `game/` 子目录**布局即可被识别 |
| iOS 默认存档目录 = `NSDocumentDirectory`（忽略 `config.save_directory`） | `renpy.py` `path_to_saves()` 的 `if renpy.ios:` 分支 | 不处理的话**所有 Ren'Py 作品的存档与 persistent 会混在同一个 Documents 目录** |
| `--savedir` 覆盖默认存档目录 | `renpy/main.py`：`if renpy.game.args.savedir: renpy.config.savedir = renpy.game.args.savedir` | ✅ 每作品独立存档，无需改引擎源码 |
| `RENPY_PATH_TO_SAVES` 只在桌面分支生效，iOS 分支不读取 | `renpy.py` `path_to_saves()` | 不要依赖这个环境变量做 iOS 存档隔离 |
| iOS 的"备用 base"：`Application Support/base/update/version.json` 存在且版本匹配时会改用它 | `renpy/bootstrap.py` `get_alternate_base()` | 宿主**不要**在 `Application Support/base` 创建该结构，即可保证始终使用传入的 `basedir` |
| `.rpyc` 为 RPYC2 格式：`RENPY RPC2` 头 + 槽位表；槽位 1 是 zlib 压缩的 pickle，内含 `data["version"] = renpy.script_version`（整数；8.5.3 为 `5003000`） | `renpy/script.py`（`RPYC2_HEADER`、`write_rpyc_header`、`load_file`） | 可用于"不执行代码"的版本探测（§4） |
| 引擎支持 `ios_create` 命令行命令，供 CI 调用 | `launcher/game/ios.rpy` 注册 `ios_create` | 可在 GitHub Actions macOS runner 上自动生成基线工程 |

> 说明：以上是 Ren'Py 8.x 主线的当前行为；Ren'Py 7.x 的差异在 R3 用 7.8 运行时单独验证。

### 3.2 宿主启动流程

```
GalBox 导入阶段（Swift，已实现 Web 部分；R2 放行 renpy）
  1. 解压/复制到临时目录 → 识别引擎为 renpy
  2. 归一化目录（§3.3）→ 移到 Library/Application Support/GalBox/Games/<gameId>/
  3. 记录元数据；不修改任何游戏文件
      │
      ▼ 点击「开始游玩」
GalBox 播放器（PlayerView）
  4. 存档目录 = Library/Application Support/GalBox/Saves/<gameId>/（已实现 saveDirectory(for:)）
  5. 探测 runtimeHint（§4）→ 选择运行时 8.5.x（v1 只有这一个）
  6. 调 NativeEngineRegistry.renPyHost()（已留桩：NSClassFromString("GalBoxRenPyHost")）
      │
      ▼ 进入 Ren'Py 宿主（R1 产出）
  7. Host 把 basedir / savedir 写入环境变量或参数对象
  8. 启动 trampoline：sys.argv = ["renpy", basedir, "--savedir", savedir]
  9. renpy.bootstrap.bootstrap(renpy_base)  →  正常游戏主循环
      │
      ▼ 退出作品 / 切后台 / 出错
 10. 退出：dismiss 原生控制器；切后台：flush 存档（R1 验证 Ren'Py 自身行为）
 11. 出错：读取作品目录下 traceback.txt，回传路径给宿主展示「复制错误信息」
```

Trampoline 伪代码（**R0 核对 renios 实际入口文件名后写入唯一补丁文件**）：

```python
# renios 入口的宿主注入片段（伪代码）
import os, sys

basedir = os.environ.get("GALBOX_BASEDIR")
savedir = os.environ.get("GALBOX_SAVEDIR")
if basedir:
    sys.argv = ["renpy", basedir]
    if savedir:
        sys.argv += ["--savedir", savedir]

# 之后保持 renios 原有的 renpy 启动调用不变
```

**设计约束**

- 未设置 `GALBOX_BASEDIR` 时保持 renios 默认行为 → 官方示例工程、R0 基线验证都能直接用同一份代码。
- 运行时目录（`renpy/`、`common/` 等）永远留在只读 App 包内，`renpy_base` 不指向外部；只有 `basedir` 指向可写容器。
- 作品目录必须可写：Ren'Py 在 iOS 上会把 `log.txt`、`traceback.txt` 写到 `basedir`（`path_to_logdir`），并可能写缓存。
- 不使用 `renpy.config.savedir` 的游戏级设置，一律以 `--savedir` 为准（源码中 `args.savedir` 在 `path_to_saves` 之后赋值，优先级最高）。

### 3.3 导入归一化（R2 在 `GameImporter` / `GameStore.finishImport` 增加 renpy 分支）

| 玩家拿到的目录形态 | 处理 |
|---|---|
| `<root>/game/*.rpyc|*.rpa`（标准发行包，含 `lib/`、`renpy.exe` 等 PC 文件） | `basedir = <root>`；PC 二进制（`*.exe`、`*.dll`、`lib/`、`renpy/`）导入时剔除以省空间，`game/` 原样保留 |
| `<root>/*.rpyc`（玩家只压了 `game/` 里的内容） | 自动补一层 `game/`，`basedir = <root>` |
| `<root>/<项目名>/game/...`（压缩包带一层工程目录） | 取包含 `game/` 的那层为 `basedir` |
| 没有任何 `.rpyc|.rpy|.rpa` | 不按 Ren'Py 接收，回退到 `EngineDetector` 的其它判断或报"未识别" |

校验规则：`game/` 下至少存在一个 `.rpyc` / `.rpy` / `.rpa`；允许 `game/` 内嵌 `tl/`、`cache/`、`saves/` 等子目录（`saves/` 忽略，存档统一进 `--savedir`）。

---

## 4. 版本兼容与多运行时

### 4.1 为什么需要多运行时

- Ren'Py 7.x 与 8.x 的 `.rpyc` 分别是 Python 2 / Python 3 字节码，支持的能力不同；8.x 对 7.x 作品有**部分前向兼容**，反向不成立（8.x 作品不能跑在 7.x 上）。
- 同类产品 Spark 的公开文档把这一点做成了产品能力：按作品构建版本自动匹配 7.x 或 8.x 运行时，覆盖 7.0.3–7.8.x 与 8.0.x–8.5.x 多条版本线。
- 现实作品里 7.x 老作品占比不低，因此 v1 单运行时只覆盖 8.x 是**阶段性取舍**，不是终态。

### 4.2 版本探测（不执行作品代码）

1. **快速路径**：作品带 `game/script_version.txt` → 读出并解析成 `(major, minor, patch)`，直接选运行时。该文件由 Launcher 分发时写入，内容是 `repr(version_tuple[:-1])`（如 `(8, 5, 3)`，见 `launcher/game/distribute.rpy`）。
2. **主路径**：作品只有 `.rpyc` 时，扫描 `game/` 下第一个 `.rpyc`：
   - 校验前 10 字节为 `RENPY RPC2`；
   - 读槽位表，找到 slot 1 的 `(start, length)`（`script.py` 中槽位项为 3 个 little-endian `uint32`：`slot, start, length`）；
   - 对 slot 1 数据做 zlib 解压，**只在解压后的字节流里**定位 `version` 字段并解析其后的整数（`renpy.script_version`，如 8.5.3 对应 `5003000`），再用维护的 `scriptVersion → Ren'Py 版本` 映射表换算；
   - **绝不 unpickle**（pickle 可执行任意代码，属于不可信输入）。
3. **回退路径**：探测不到就用最新的 8.5 运行时启动；启动失败时读 `traceback.txt`，命中版本不匹配关键字则按阶梯 8.5 → 7.8 重试；仍失败弹出"选择运行时"让用户手动指定。
4. 探测结果缓存进 `games.json` 的 `runtimeHint` 字段，避免每次启动重复扫描。

> 【R0 核对】① 各版本 `script_version` 整数与 `(major, minor, patch)` 的对应表（8.x 各版本、7.8.x）；② 只有 `.rpyc` 的作品（没有 `script_version.txt`）能否稳定探测，否则回退到"先试 8.5，失败读 traceback 再换"；③ 扫描器必须对任意字节输入安全（长度校验、解压上限 4 MB、失败即回退），因为输入是用户提供的不可信文件。

### 4.3 多运行时共存策略（R3）

- **禁止**把两份 Ren'Py 静态库链进同一个 Mach-O：两套 CPython / SDL 存在同名符号（`Py_Initialize`、`SDL_*`、`renpy_*`），必然重复定义或互相覆盖。
- 方案一（优先）：每个运行时编译为独立动态框架（`RenPy85.framework`、`RenPy78.framework`），各自导出不同的宿主类（`GalBoxRenPyHost85` / `GalBoxRenPyHost78`），宿主按 `runtimeHint` 选择；`NativeEngineRegistry` 改为按类名查找。
- 方案二（备选）：第二运行时做成独立 app extension / 独立可执行目标，通过 XPC 不可行（iOS 不支持），实际只能做成 App Clip 之外的另一 App —— 体验差，不采用。
- v1 只随包 8.5.x，把第二个框架的接入点留在 `NativeEngineRegistry`（类名常量数组）。
- **不做事**：运行期联网下载引擎运行时（触及 2.5.2 / 4.7 的自包含要求）。运行时升级一律跟随 App 版本更新。

---

## 5. 宿主 ↔ 运行时接口（本轮已落地的衔接点）

本轮原生壳（`galbox/ios/`）已写好以下接入点，**R1 产出物只要"按名字出现"就能自动接通**：

| 位置 | 内容 |
|---|---|
| `Engines/EngineRuntime.swift` | `protocol RenPyHosting`：`init()` + `makeRenPyViewController(gameDirectory:saveDirectory:) throws -> UIViewController`；`NativeEngineRegistry.renPyHost()` 通过 `NSClassFromString("GalBoxRenPyHost")` 查找 |
| `Engines/RenPyRuntime.swift` | `RenPyRuntime.isLinked` / 未链接时的说明文案；`NativeEngineRouter` 路由入口 |
| `Store/GameStore.swift` | `saveDirectory(for:)` 已为每部作品创建独立存档目录；`importGame` 的 `finishImport` 在 R2 放行 `renpy` |
| `Views/PlayerView.swift` | `prepare()` 中 `needsRenPyRuntime` 分支：宿主链接后在此 present Ren'Py 控制器 |
| `Views/ImportOverlay.swift` | `BlockedEngineSheet`：未接入时的统一拦截说明 |

R1 运行时包需要导出的类（由 renios 工程改造后的 target 编译进去）：

```swift
@objc(GalBoxRenPyHost)
final class GalBoxRenPyHost: NSObject, RenPyHosting {
    override init() { super.init() }

    func makeRenPyViewController(gameDirectory: URL, saveDirectory: URL) throws -> UIViewController {
        // 1) 写入 GALBOX_BASEDIR / GALBOX_SAVEDIR（或等价的参数传递）
        // 2) 返回承载 SDL 主循环的 RenPyViewController
        // 3) 启动失败时抛出带 traceback.txt 路径的错误
    }
}
```

> 落地时可让运行时 target 自己声明一份同签名的 Swift 协议，或把 `EngineRuntime.swift` 编进运行时包；R1 以"类名 + 方法签名"为准，接入时统一。

**生命周期与细节**

- **启动**：Ren'Py/SDL 主循环必须在主线程；宿主全屏 present；启动期间显示 `PlayerView` 的"正在准备运行环境…"，之后由 Ren'Py 自己的 presplash 接管。
- **切后台**：不额外操作，让 SDL 收到 focus lost / 进入后台事件自行暂停音频与计时；【R0/R1 核对】Ren'Py 在切后台时是否落盘 persistent，若不可靠，在 trampoline 里注册 `scenePhase` 回调调用官方导出函数，不臆造 API。
- **退出**：悬浮条「游戏库」→ 先 `dismiss` 控制器 → Host 在 `viewWillDisappear` 里请求 Ren'Py 退出（`renpy.quit()` 或 R1 增加的退出回调），1.5 秒未退出则强制结束；退出前确保存档目录已 flush。
- **错误**：Ren'Py 错误屏出现时仍停留在原生控制器内；宿主可通过 `traceback.txt` 提供"复制错误信息"，便于用户反馈。
- **输入**：触屏点击/滑动由 SDL 处理；文本输入（存档命名、改名）依赖 SDL 文本输入，R0 用带 `renpy.input()` 的示例验证键盘弹出与中文输入法。
- **屏幕方向**：不强制锁定；游戏按 `config.screen_width/height` 自适应，Info.plist 已放开 iPhone 竖屏 + 横屏、iPad 四方向。刘海/home indicator 遮挡在 R0 真机核对，必要时对 Ren'Py 控制器单独设置 `preferredScreenEdgesDeferringSystemGestures`。
- **音频**：静音开关、蓝牙耳机、来电中断走 SDL2/SDL3 的 iOS 音频会话；R0 记录基线，异常则跟随 Ren'Py 主线升级 SDL。
- **RPA 归档**：引擎直接读，不解包、不复制；导入后作品只占一份空间。
- **多任务**：iPad 分屏下 WKWebView 与 Ren'Py 控制器都按全屏窗口渲染，不额外适配。

---

## 6. 合规与许可

### 6.1 App Store 审核（4.7 / 2.5.2）

- **定位**：工具类 App（非游戏），免费下载 + 内购；不提供游戏商店、下载目录或推荐列表；包内只带自研示例《星灯》。
- **风险点**：Ren'Py 作品是"带 Python 脚本的内容"，由引擎解释执行，审核可能按 4.7（模拟器/解释器）或 2.5.2（自包含）提问。
- **有利先例**：Spark（多版本 Ren'Py 运行时，App Store 在架并公开版本兼容文档）、NekoBox、Galplay 等均以"工具 + 运行用户合法拥有的游戏"过审。
- **应对**：
  - 审核备注写明：App 只是本地运行环境；作品由用户通过系统文件选择器导入，不上传、不下载；网络只用于内购与用户主动访问的外部链接；
  - 隐私标签"不收集数据"，无账号、无追踪（`PrivacyInfo.xcprivacy` 已按此填写）；
  - 准备好 4.7.1 的内容过滤/举报说明（本 App 无用户生成内容发布通道，说明即可）；
  - 首次提交以 **TestFlight** 验证，必要时先提交不含 Ren'Py 的版本、后续版本再启用原生内核。
- **剩余风险**：中。最终以审核结论为准，无法保证一次通过。

### 6.2 开源许可（LGPL）

- Ren'Py 官方许可页结论：引擎主体 MIT；二进制包含 LGPL 组件（如 FFmpeg、FriBidi、pygame_sdl2 等）与众多宽松许可组件；官方给出的合规做法是**随分发附带许可全文**，并在 README / App Store 描述中注明：
  > This program contains free software licensed under a number of licenses, including the GNU Lesser General Public License. A complete list of software is available at http://www.renpy.org/doc/html/license.html.
- 落地动作（R4）：
  1. 把 Ren'Py 的 `LICENSE.txt`（含各依赖声明）打包进 App，并在「设置 → 开源许可与免责声明」中展示（页面已建，待 R4 补入完整文本）；
  2. App Store 描述附上官方要求的那句声明与链接；
  3. 静态链接 LGPL 组件时，按 LGPL 要求向用户提供可重新链接所需的目标文件或源码获取方式（随包 LICENSE 附获取地址；若法务要求更严，则把相关组件改为动态框架）。本方案不构成法律意见，正式上架前请按学校/团队要求做一次法务确认。

### 6.3 数据与隐私

- 作品、存档、`traceback.txt` 全部留在 App 沙盒；Web 运行时的本地 HTTP 服务只监听 `127.0.0.1` 且路径带随机 token（审核备注中说明一句即可）。
- 无第三方统计、无广告 SDK。

---

## 7. 里程碑、产出与验收

| 阶段 | 内容 | 产出 | 验收（DoD） | 预估 |
|---|---|---|---|---|
| **R0 可行性验证**（macOS） | 装 Ren'Py SDK + renios DLC；对开源示例（如 The Question / 自建 hello 工程）执行 `ios_create` 生成工程；定位入口与 `sys.argv`；手工把 `basedir` 指到外部目录 + `--savedir` 跑通 | 验证记录（工程结构、入口文件、补丁点、包体/启动耗时、切后台/输入/音频基线） | **不改引擎源码**，用外部目录的作品在真机/模拟器启动并通关；存档只落在指定目录；两个不同作品 persistent 互不污染 | 2–3 人日 |
| **R1 运行时参数化** | 写 trampoline（读 `GALBOX_BASEDIR/GALBOX_SAVEDIR`，未设置时保持原行为）；导出 `GalBoxRenPyHost`；封装为可被宿主链接的 framework/target；traceback 路径回传；退出回传 | 可复现的构建脚本 + 补丁文件 + 框架产物 | 宿主传参即可启动任意 8.x 测试作品；卸载/删除作品后存档目录同步清理 | 3–5 人日 |
| **R2 宿主集成** | `finishImport` 放行 renpy；`PlayerView` 通过 `NativeEngineRouter` present 原生控制器；加载/错误/退出 UI；导入归一化；`runtimeHint` 落库 | 可在原生壳内完成「导入 ZIP → 运行 Ren'Py 作品 → 退出 → 删除」全流程 | 端到端 demo 跑通；4 个测试作品（标准发行包 / 压扁的 game / 带外层目录 / 含中文路径）全部启动成功 | 3–4 人日 |
| **R3 版本兼容** | rpyc 版本探测；7.8 第二运行时框架；失败回退与手动选择；输入法/RPA/大文件回归 | 版本矩阵 + 回退策略 | 8.x 作品全部由 8.5 直接运行；7.x 测试集在 7.8 下运行；不匹配时给出可操作的提示 | 3–5 人日 |
| **R4 上架准备** | 许可全文与设置页；审核备注；隐私标签复核；TestFlight 回归；商店截图与描述 | 可提交的构建 + 审核材料 | 审核备注覆盖 4.7 与本地服务说明；TestFlight 无崩溃 | 2–3 人日 |

合计约 **2–3 周**（1 人，含 macOS 环境；不含 Apple 开发者账号申请与审核等待时间）。

**环境要求**：R0–R4 至少需要以下之一：一台 Mac（Xcode 16+）；或 GitHub Actions `macos-15` runner（本仓库已配好 `ios-unsigned.yml`，可跑 `xcodebuild`、生成未签名 IPA，在 Windows 上用 Sideloadly 自签真机验证）。正式签名与上架必须有 Apple Developer Program 账号（$99/年）。

---

## 8. 测试矩阵（R2/R3 用）

| 维度 | 用例 |
|---|---|
| 目录形态 | 标准发行包（`game/` + PC 杂项）；压扁的 `game/`；带一层外层目录；含中文/空格路径 |
| 作品特征 | 仅 `.rpyc`；`.rpyc` + `.rpa`；含 `tl/` 多语言；含 `renpy.input()`；自定义字体；Live2D（高版本特性，标注预期） |
| 运行时 | 8.5.x 运行 8.0/8.2/8.4/8.5 构建的作品；7.8 运行 7.4–7.7 构建的作品；版本不匹配的提示 |
| 存档 | 新存档、读档、persistent 跨启动保留、删除作品后存档清理、两个作品 persistent 互不干扰 |
| 系统 | 切后台/回前台、锁屏、来电中断音频、静音开关、旋转、iPad 分屏（DoD 内不强求）、深色模式、中文输入法 |
| 异常 | 损坏 ZIP、加密 ZIP、路径穿越条目（`../`）、缺少 `game/`、超出磁盘空间、引擎启动报错后的 traceback 展示 |

---

## 9. 已落地与未落地

**本轮已交付**

- `galbox/ios/`：XcodeGen 工程 + SwiftUI 原生壳（游戏库 / 详情 / 导入 / 播放器 / 设置 / 引擎清单 51 项）+ StoreKit 2 代码（默认隐藏入口）+ 隐私清单 + 1024 图标 + 本方案（`docs/renpy-native-port.md`）。
- 宿主接入点：`RenPyHosting` 协议、`NativeEngineRegistry` 查找逻辑、`RenPyRuntime` 状态与错误文案、`GameStore.saveDirectory(for:)`。
- GitHub Actions：`.github/workflows/ios-unsigned.yml` 在 macOS runner 上生成工程并产出未签名 IPA。

**尚未落地（需要 macOS）**

- R0–R4 全部阶段；当前导入 Ren'Py 作品会被拦截并展示说明，不写入存储。
- 构建/安装说明见 `ios/README.md`。

---

## 10. 参考来源（2026-12-20 查阅）

- Ren'Py iOS 文档（中文镜像）：https://doc.renpy.cn/zh-CN/ios.html
- Ren'Py 许可与依赖列表：https://www.renpy.org/l/license/
- Ren'Py 源码 `renpy/renpy`（`master`）：`renpy/bootstrap.py`、`renpy/main.py`、`renpy/arguments.py`、`renpy.py`、`renpy/script.py`、`launcher/game/ios.rpy`
- Ren'Py 版本发布记录（8.5.3，2026-05-15）：https://renpy.org/release/8.5.3
- Spark 版本兼容说明（公开文档，作产品先例）：https://spark.devl.ai/zh-cn/troubleshooting/version-compat
- 旧版 Ren'iOS 原型（历史参考，`prototype/main.c`）：https://github.com/chrismear/renios
