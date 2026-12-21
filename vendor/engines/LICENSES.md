# 内置 WASM 运行时的来源与许可

`vendor/engines/` 下是第三方开源的视觉小说引擎 WebAssembly 构建产物（整包复制，未修改逻辑），
由 `runner-wasm.html` / `runner-wasm.js` 按引擎加载；每个引擎在独立的同源 iframe 中运行。
`vendor/engines/assets/runtime.js` 与 `assets/text-hooks.js` 是来自 noberu 项目的页面胶水脚本（音量、像素、文本钩子），可替换。

| 目录 | 引擎 | 上游项目 | 许可 | 说明 |
|---|---|---|---|---|
| `rlvm/` | rlvm（RealLive 克隆） | https://github.com/eglaysher/rlvm | GPL-3.0 | `rlvm.js` / `rlvm.wasm` / `rlvm.html` 取自 noberu 的 WASM 构建（含按需读取补丁） |
| `ons/` | OnscripterYuri（ONScripter 分支） | https://github.com/YuriSizuku/OnscripterYuri | GPL-2.0 | `onsyuri.js` / `onsyuri.wasm` / `ons.html`，含 noberu 的按需 `fopen` 补丁与英文菜单补丁 |
| `pons/` | Ponscripter | https://github.com/chronotrig/ponscripter-fork-wh | GPL-2.0 | UTF-8 脚本（`pscript.dat` / `0.utf`）的辅助内核；`runner-wasm.js` 检测到这些文件时自动改用它（`engine=pons`） |
| `vnds/` | VNDS-LOVE（LÖVE / love.js） | https://github.com/ajusa/VNDS-LOVE ，https://github.com/Davidobot/love.js | MIT | `love.js` / `love.wasm` / `game.js` / `game.data` / `jszip.min.js` / `vnds.html` |
| `kirikiri/` | Kirikiroid2 Web（nojspi 构建） | https://github.com/fenghengzhi/kirikiroid2-web （fork: https://github.com/kitakitaaura/kirikiroid2-web 分支 `noberu`） | Kirikiri 系修改版 BSD / 第三方组件见上游 | `nojspi/index.{html,js,wasm}`、`vlfs.js`、`assets.zip`、`jszip.min.js`、`noberu-glue.js`、`noberu-skin.css`；JSPI 关闭版，适配 iOS 16.4+（需 SIMD 与跨源隔离） |
| `siglus/` | siglus_rs（Rust → WASM） | https://github.com/xmoezzz/siglus_rs （分支 `noberu` 补丁见 `siglus/README` 所述上游提交） | MPL-2.0 | `pkg/siglus_scene_vm.js`、`pkg/siglus_scene_vm_bg.wasm`、`noberu.html`、`noberu-glue.js` |
| `renpy/` | Ren'Py 官方 Web 运行时（8.5.3 / 7.8.7） | https://www.renpy.org/ ，https://github.com/renpy/renpy | MIT | 官方 Web 支持包（`renpy.js/.wasm/.data`、`v7/index.*`、`engine-*.zip`），含 noberu 的 `stage.js` 分块按需读取、`noberu-audio.js` 音频回收、`noberu-*.js` 崩溃报告 / 加载页 / 视频 / 文本钩子胶水；`renpy.html` / `renpy7.html` |
| `luca/` | LUCA System 运行时（noberu 自研 Rust 引擎） | https://github.com/kitakitaaura/noberu-engines （crates `luca-web`） | GPL-3.0 | `pkg/luca_web.js`、`pkg/luca_web_bg.wasm`、`luca.js`、`luca.css`、`noberu.html`；按需读取 .PAK 区段 |
| `onsru/` | onscripter-ru（Umineko Project 的 ONScripter 分支） | https://github.com/umineko-project/onscripter-ru | GPL-2.0 | `onscripter-ru.js`、`onscripter-ru.wasm`、`onscripter-ru.html`；pthreads + WasmFS 按需切片读取（需跨源隔离），跑 default.cfg + `*.file` + game.hash 的 Umineko Project 发行
| `rlvm/assets/fallback.ttf`、`ons/assets/fallback.ttf` | Kosugi 字体 | https://opentype.jp/kosugi.htm | SIL OFL 1.1 | 作品目录没有 `default.ttf` / `msgothic.ttc` 时使用，见同目录 `fallback-font-NOTICE.txt` |
| `assets/runtime.js`、`assets/text-hooks.js` | 页面胶水 | https://github.com/kitakitaaura/noberu | GPL-3.0 | 来自 noberu 仓库（该仓库整体 GPL-3.0），只负责音量策略与文本钩子 |

## 说明
- 以上二进制由 noberu（https://github.com/kitakitaaura/noberu）整理/打补丁后在仓库内分发，对应上游源码与补丁可通过上表链接获取；
  如用于公开发行，请保留本说明、各目录下 `README.md`（noberu 的构建说明）与 `fallback-font-NOTICE.txt`，并遵守 GPL 的源码提供义务。
- 这些引擎仅运行用户自己合法持有的作品文件；应用不附带任何游戏内容（`demo-game/` 为原创示例）。
