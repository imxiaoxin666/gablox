# GalBox iOS 原生壳（Milestone 2）

SwiftUI + WKWebView 的 iOS 原生壳：把 MILESTONE 1 的「Web 运行时」搬进原生 App，并预留 Ren'Py 原生内核的接入点。

> 当前仓库状态：**尚未在 macOS / Xcode 上实际编译验证**（本机为 Windows）。工程、工作流与代码已按 Xcode 16 + iOS 16 目标写好并通过 YAML / plist / JSON / Swift 语法解析检查；首次在 macOS 或 GitHub Actions 上构建时如遇编译报错，按 §6 排查即可。

---

## 1. 目录结构

```
ios/
├─ project.yml                  # XcodeGen 工程定义（唯一事实来源，不提交 .xcodeproj）
├─ GalBox/
│  ├─ Info.plist                # 显示名、方向、文件共享（Inbox）、本地网络 ATS、导出合规
│  ├─ PrivacyInfo.xcprivacy     # 隐私清单：不追踪、不收集；仅 UserDefaults(CA92.1)
│  ├─ App/
│  │  ├─ GalBoxApp.swift        # @main、FeatureFlags.iapEnabled
│  │  ├─ Theme.swift            # 配色、封面渐变、Color(hex:)
│  ├─ Models/
│  │  ├─ Game.swift             # 作品模型、格式化（体积/时长/相对时间）
│  │  ├─ EngineCatalog.swift    # 52 个引擎目录（对应 lib.js）
│  ├─ Store/GameStore.swift     # games.json、Games/、Saves/、示例作品、导入安装
│  ├─ Services/
│  │  ├─ EngineDetector.swift   # 与 lib.js 同构的引擎识别、入口选择（含 Flash .swf 入口）、标题派生、MIME
│  │  ├─ GameImporter.swift     # ZIPFoundation 解压（zip slip 防护）、文件夹复制、进度
│  │  ├─ LocalGameServer.swift  # 127.0.0.1 静态文件服务（Range 206、固定候选端口、/app/ 运行器资源、COOP+COEP）
│  │  ├─ PurchaseStore.swift    # StoreKit 2：购买 / 恢复 / 权益监听（默认隐藏入口）
│  ├─ Engines/
│  │  ├─ EngineRuntime.swift    # RenPyHosting 协议 + NativeEngineRegistry(NSClassFromString)
│  │  ├─ RenPyRuntime.swift     # Ren'Py 接入点：未链接时的状态与错误；NativeEngineRouter
│  ├─ Views/
│  │  ├─ LibraryView.swift      # 首页/游戏库：继续游玩、书架、导入、进度遮罩、拦截弹层
│  │  ├─ GameCover.swift        # 程序化封面 + 卡片
│  │  ├─ GameDetailSheet.swift  # 详情弹层：元信息、开始游玩、两步确认移除
│  │  ├─ PlayerView.swift       # 全屏播放器：WKWebView、悬浮条自动隐藏、时长统计
│  │  ├─ WebGameView.swift      # WKWebView 封装
│  │  ├─ SettingsView.swift     # 存储、引擎清单入口、恢复示例、Pro、关于、开源许可
│  │  ├─ EnginesView.swift      # 引擎支持清单（分组 + 搜索）
│  │  ├─ ImportOverlay.swift    # 导入进度遮罩 + BlockedEngineSheet
│  ├─ Resources/Assets.xcassets # AppIcon（1024，由 tools/make_app_icon.py 生成）
├─ tools/make_app_icon.py       # 程序化生成不透明 1024 图标
└─ ../.github/workflows/ios-unsigned.yml   # GitHub Actions：产未签名 IPA
```

存储布局（App 沙盒内）：

| 路径 | 用途 |
|---|---|
| `Library/Application Support/GalBox/Games/<gameId>/` | 导入的作品文件（与 `games.json` 分离，删除作品即整目录删除） |
| `Library/Application Support/GalBox/Saves/<gameId>/` | 每部作品独立存档目录（Ren'Py 内核通过 `--savedir` 使用） |
| `Library/Application Support/GalBox/games.json` | 作品元数据 |
| `Documents/Inbox/` | 在「文件」App / Finder 里可见的导入箱（放 ZIP 或作品文件夹，再用「导入」选择） |

---

## 2. 为什么这样设计（与 PWA 版的分工）

- **Service Worker 在 WKWebView 里不可用**：PWA 用 `sw.js` + Cache Storage 做的虚拟文件系统无法直接搬进原生 `galbox://` 自定义协议（SW 需要 http/https 且 origin 可信）。原生壳改为：作品文件直接落盘在 `Games/<id>/`，由 **只监听 127.0.0.1 的本机 HTTP 服务** 提供真实的 `http://` origin —— `localStorage` 存档、`fetch`/XHR、WASM 流式编译都按标准 Web 语义工作。
- **端口稳定性**：`localStorage` 按 origin（含端口）隔离。服务优先复用上次成功的端口（`UserDefaults["galbox.webPort"]`），否则依次尝试 17873–17880；只有端口被占而换端口时，旧 origin 下的 localStorage 存档才会读不到（游戏内文件存档、Ren'Py 存档不受影响）。
- **原生导入**：ZIP 解压用 ZIPFoundation 在后台线程流式写盘，不受 WebKit 内存限制；`__MACOSX`、`.DS_Store`、`._*` 过滤与 Web 版一致；`../` 路径穿越条目丢弃。
- **原生价值（避免 4.2 纯网页壳）**：原生游戏库、Files 导入、本地存储管理、StoreKit 2、引擎路由与原生内核对接口；WKWebView 只负责运行 Web 系作品画面。
- **PWA 保留**：不依赖 Mac 的 iPhone 用户仍可直接把仓库根目录部署成 HTTPS 静态站点使用（见 `../README.md`）。

---

## 3. 在 macOS 上构建

前置：Xcode 16+（含命令行工具）、[XcodeGen](https://github.com/yonaskolb/XcodeGen)（`brew install xcodegen`）、首次解析 SPM 依赖需要网络。

```bash
cd ios
xcodegen generate                    # 生成 GalBox.xcodeproj
open GalBox.xcodeproj                # 选择 Team 与真机/模拟器运行
```

命令行出未签名包（与 CI 等价）：

```bash
cd ios
xcodegen generate
xcodebuild -project GalBox.xcodeproj -scheme GalBox -configuration Release \
  -sdk iphoneos -destination 'generic/platform=iOS' -derivedDataPath build \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" build
```

模拟器调试：`-sdk iphonesimulator -destination 'platform=iOS Simulator,name=iPhone 16'`（模拟器不需要签名，最适合先验证 UI 与导入流程）。

> 注意：`project.yml` 通过相对路径引用仓库根目录的资源：`../demo-game`（示例作品）、`../runner-flash.html`、`../runner-flash.js`、`../vendor/`（内置 Ruffle 0.8，约 29 MB），**`ios/` 不能脱离仓库单独拷贝**；工作流也要求把 `galbox/` 目录作为仓库根目录推送（`.github/workflows/` 在 galbox 内），且触发路径已含 `runner-flash.*` 与 `vendor/**`。

---

## 4. 没有 Mac：用 GitHub Actions 产未签名 IPA

1. 把 `galbox/` 整个目录作为一个 GitHub 仓库的根目录推送（`.github/workflows/ios-unsigned.yml` 必须在仓库根）。
2. 仓库页 → Actions → **iOS Unsigned IPA** → Run workflow（推送到 `main` 且改动命中 `ios/**`、`demo-game/**` 时也会自动触发）。
3. 工作流在 `macos-15` 上：安装 XcodeGen → `xcodegen generate` → `xcodebuild`（关闭签名）→ 把 `GalBox.app` 打进 `Payload/` 压缩成 `GalBox-unsigned.ipa` → 上传 artifact **GalBox-unsigned-ipa**（保留 14 天）。
4. 下载 artifact 得到 `GalBox-unsigned.ipa`。

---

## 5. 在 Windows 上把未签名 IPA 装到 iPhone

1. 准备：数据线、iPhone（iOS 16+）、自己的 Apple ID（免费账号即可，不需要开发者账号）。
2. 安装 [Sideloadly](https://sideloadly.io/)（Windows 版），并安装 **非 Microsoft Store 版** 的 iTunes 与 iCloud（Sideloadly 依赖其驱动；微软商店版会报错）。
3. iPhone 上打开「设置 → 隐私与安全性 → 开发者模式」（iOS 16+ 首次侧载后需要重启确认）。
4. Sideloadly：把 `GalBox-unsigned.ipa` 拖入 → 填自己的 Apple ID → Start，按提示输入密码/双重认证验证码，等待安装完成。
5. 首次打开若提示「不受信任的开发者」：设置 → 通用 → VPN 与设备管理 → 信任你的 Apple ID 证书。
6. **免费账号签名有效期 7 天**：到期后 App 无法打开，重新用 Sideloadly 安装即可（作品与存档在 App 沙盒内，重装同一个 Bundle ID 时通常保留；长期使用建议加入 Apple Developer Program 或用 LiveContainer 之类的容器方案保数据）。

导入作品：把 ZIP 通过「文件」App 拷到「我的 iPhone › GalBox › Inbox」，或在电脑用 iTunes/Finder 文件共享拖进 GalBox 的 Documents/Inbox；打开 GalBox → 「导入」→ 选择该 ZIP（或直接选择文件夹）。

---

## 6. 首次构建排查清单

| 现象 | 处理 |
|---|---|
| `xcodegen: command not found` | `brew install xcodegen`；CI 里已包含这步 |
| `demo-game` 找不到 / 资源缺失 | 确认 `../demo-game` 存在（相对 `ios/`），且 `project.yml` 的 `sources[1]` 未改路径 |
| SPM 解析 ZIPFoundation 失败 | 检查网络；`project.yml` 固定 `exactVersion: 0.9.19`，可临时放宽为 `from: 0.9.19` |
| `xcodebuild` 报签名错误 | 确认带上了 `CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" CODE_SIGN_ENTITLEMENTS=""` |
| App 图标告警 | `AppIcon-1024.png` 必须是不透明 RGB、无 alpha（生成脚本已保证） |
| 运行后播放器提示「本地运行环境启动失败」 | 查看 Xcode 控制台；通常是模拟器/真机上 17873–17880 被占，或 `NWListener` 绑定失败，重启 App 再试 |
| 导入时提示「需要原生内核 / 规划中」 | 预期行为：仅剩 35 个闭源引擎暂无可用内核；Flash 由内置 Ruffle 支持；NScripter（含 Umineko Project）/ RealLive / VNDS / KRKR / SiglusEngine / 原生 Ren'Py / PROTOTYPE（LUCA System）走内置 WASM 运行器，见 `../docs/renpy-native-port.md` 与 `../vendor/engines/LICENSES.md` |
| Flash 作品黑屏并提示 Ruffle 加载失败 | 确认 App 包内存在 `runner-flash.html`、`runner-flash.js` 与 `vendor/ruffle/ruffle.js`、两个 `.wasm`（`project.yml` 的 resources 已包含）；`LocalGameServer` 的 `/app/` 路由只放行这三类资源 |
| 真机上 `WKWebView` 白屏 | 真机 Safari 开发者工具检查 `http://127.0.0.1:<port>/...` 是否可访问；`Info.plist` 已带 `NSAppTransportSecurity → NSAllowsLocalNetworking = true`（只放行本地网络，不全局关闭 ATS）；若仍被 ATS 拦截，临时把请求 URL 改用 `http://localhost:<port>` 验证 |

**未在真机/编译层面验证的内容（诚实清单）**：全部 Swift 代码的编译与运行、`project.yml` 在 XcodeGen 的最终产物、`NWListener` 绑定 127.0.0.1 指定端口的实际行为、`FileManager` 拷贝 bundle 内 `demo-game`（文件夹引用是否保留目录结构）、`fileImporter` 在真机上的权限行为。以上依赖 R0/首次 CI 构建确认。

---

## 7. 已实现 / 未实现

**已实现（代码就绪，待 macOS 构建验证）**

- 游戏库首页、继续游玩、2 列书架、详情弹层、两步确认删除、删除时级联清理作品与存档目录
- ZIP / 文件夹导入：后台解压与复制、进度遮罩、zip slip 防护、垃圾文件过滤、引擎识别与入口选择（含 Flash `.swf` 入口）、`titleFrom` 命名、未接入引擎拦截说明
- 52 个引擎的支持清单（分组、搜索、徽标、适配要点标签）；17 个可运行（含内置 WASM 内核的 NScripter / RealLive / VNDS / KRKR / SiglusEngine / 原生 Ren'Py / PROTOTYPE）
- **内置 WASM 内核**（v0.5–v0.7）：`PlayerView` 路由到 `runner-wasm.html`，`LocalGameServer` 提供 `/<token>/api/<gameId>/files` 文件清单与 `/app/vendor/engines/**` 静态资源；作品文件仍从 `/<token>/g/<gameId>/` 读取；新增 Ren'Py（官方 Web 运行时 8.5.3/7.8.7 自动选）、LUCA System、Umineko（onscripter-ru）三个内核
- 播放器：本机 HTTP 服务（COOP/COEP/CORP 跨源隔离 + `/app/` 运行器资源路由）、WKWebView、悬浮胶囊 2.6 秒自动隐藏/点顶部唤回、重载、游玩时长累计与最近游玩排序
- **Flash（.swf）播放**：`PlayerView` 路由到 `runner-flash.html?swf=…`，由打包的 Ruffle 0.8（WASM）运行；17 个可运行引擎与 Web 版对齐
- **Ren'Py 官方 Web 导出包（`renpyweb`）与 Monogatari 识别**（v0.3）：识别规则、`isRenPyWebExport` 与 `lib.js` 同构，`webRunnableKeys` 加入 `renpyweb`；此类作品直接走 Web 播放器（WKWebView + 本机服务），无需原生内核
- 内置示例《星灯》打包进 App 并在首次启动复制到作品库；设置里可恢复
- StoreKit 2 购买/恢复/监听（`FeatureFlags.iapEnabled = false`，上架前创建商品后开启）
- 隐私清单、1024 图标、Info.plist（文件共享、导出合规、设备方向）

**未实现 / 下一步**

- **首次编译与真机回归**（R0 之前先让 CI 把工程编过）
- **Ren'Py 原生内核**：方案见 `../docs/renpy-native-port.md`；接入点已留（`RenPyHosting` / `NativeEngineRegistry` / `PlayerView.prepare()` / `GameStore.saveDirectory(for:)`）
- 其余 35 个闭源引擎；iCloud 同步；本地通知；手柄映射（NScripter / RealLive / VNDS / KRKR / SiglusEngine / 原生 Ren'Py / PROTOTYPE / Flash 已由内置 WASM 内核覆盖）
- 商店上架材料：App 图标/截图/描述/审核备注、App 备案（中国区）、内购商品配置

---

## 8. 上架前检查清单

- [ ] 把 `PRODUCT_BUNDLE_IDENTIFIER` 从占位 `app.galbox.ios` 改成自己的反向域名（同时同步 `project.yml` 与 App Store Connect）
- [ ] Apple Developer Program 账号 + 签名证书/描述文件；CI 增加签名构建（或 Xcode Archive）
- [ ] App Store Connect 创建非消耗型内购 `app.galbox.ios.pro`，把 `FeatureFlags.iapEnabled` 改为 `true`
- [ ] 类别选「工具」；年龄分级按问卷如实填写；隐私标签「不收集数据」
- [ ] 审核备注：只运行用户本地导入文件；Web 运行时仅监听 127.0.0.1；不含游戏内容/下载源；Ren'Py 不匹配时解释为开源解释器
- [ ] 开源许可页补入 Ren'Py 完整 `LICENSE.txt` 与官方 LGPL 声明（R4）
- [ ] 中国区：App 备案（备案名 = 图标显示名 = 中国区店名）+「App 合规」页安全评估声明
