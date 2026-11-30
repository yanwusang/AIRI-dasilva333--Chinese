# AIRI 简体中文汉化补丁 · Simplified Chinese Localization for AIRI

[中文](#中文) | [English](#english)

---

## 中文

### 这是什么

给 **AIRI**（`ai.moeru.airi.dasilva333`，Electron 桌面应用）做的**简体中文汉化补丁**。安装后，界面上的英文会被替换成人工校对的中文，源码一行不改。

当前版本 **zh23**，共 **8,857** 条词条。

### 原理

AIRI 装好后，全部前端代码压在一个 `resources/app.asar` 里（约 1.2GB，33,000 多个文件）。有两条路可以汉化：

1. **改源码重编译** —— 需要拉下整个 monorepo、装齐原生依赖、重新构建。成本高、易失败，而且上游一更新就得重来。
2. **改打包产物** —— 直接在 `app.asar` 上做精准替换。可控、可回滚、与上游版本解耦。

本项目选第 2 条。

具体做了两件事：

**① 语言包注入。** AIRI 本身用 `@proj-airi/i18n`，界面文案走 i18n 键。补丁把这些键在产物里的中文字符串对象块补齐（`data$X` JSON 块，带缩进、按 JSON 路径插键）。这部分是「本来就该有中文、但官方漏了」的位置。

**② 运行时词典替换。** 大量文案是硬编码在 minified 代码里的字符串字面量，i18n 管不到。补丁往渲染进程注入一段脚本，建立一张 `DICT`（英文 → 中文），然后：

- 用 `MutationObserver` 监听 DOM 变化
- 遍历新增的文本节点，把 `textContent` 与词典键做**精确匹配**（区分大小写，先原文、再 trim 兜底）
- 命中就改写该节点的文本
- 同时处理 `placeholder` / `title` / `aria-label` / `alt` 这些属性

**为什么这样能保持源码不动**：替换发生在**浏览器渲染之后**的 DOM 上，`app.asar` 里字符串的原始值一个字节都没变。所以即使同一句话既显示给用户看、又被当作 prompt 发给模型，模型收到的仍是英文原文，只有用户看到的字变成中文——两头都对。

主进程那部分例外：托盘菜单、原生对话框不在 DOM 里，词典够不到，只能改 `main/index.mjs` 里的字符串字面量（当前 79 条，见 `patch/`）。

### 当前进度

| 项 | 值 |
| --- | --- |
| 版本 | **zh23** |
| 词典键数 | **8,857** |
| 词典文件 | 36 份（`dicts/`） |
| 覆盖界面 | 设置页、聊天、舞台、角色卡创建向导、模型市场、引导流程、插件、托盘菜单、原生对话框、记忆、语音、街机、排练室、导演监视器、控制条等 |
| 补丁包 sha256（zh23） | `DF71D5A1E5A33972F09577B5E78A27D4B2741DD194770460F1BA6AA0A9627131` |
| 原版 `app.asar` sha256 | `C2618E5F66AF9E560696363290E355B04AAC51B3B4DFC2FF4715D13D90D9E8E3` |

另有 54 条前缀匹配规则（patterns）与 68 条待运行时支持的中段占位模板，不计入上表键数。

本仓库构建产出 **8857 键**。安装包版本随构建推进（当前 zh23），词典持续增补，键数只增不减。

覆盖率的统计口径：对产物里全部 `.js/.mjs` 逐字节抽取字符串字面量（约 44.8 万条），排除语言包对象与代码残片后得到候选，再按「这个串会不会显示在屏幕上给人读」逐条判。详见 `docs/残留清单.md`。

### 安装

**方式一：直接下载安装包（推荐普通用户）**

1. 到 [Releases](../../releases) 下载最新一版的 `airi-zh-patch-zhXX.zip`（约 1.2GB）
2. 解压到任意位置
3. 双击 `安装中文补丁.bat`
4. 启动 AIRI

**方式二：自己构建（适合开发者）**

见下方「构建」一节。

> **为什么安装包不在仓库里**：`app.asar` 约 1.2GB，超过 GitHub 单文件 100MB 上限，因此通过 Releases 分发。仓库只放词典与构建脚本。

### 构建

**前置**

- Windows 10/11
- Node.js 18 或更高（本项目在 Node 26 上验证）
- 已安装 AIRI，且知道它的 `resources/app.asar` 路径

**步骤**

```powershell
# 1. 解包原 asar（产物到 .\work\unpacked）
pwsh -File build.ps1 -Asar "C:\Program Files\AIRI\resources\app.asar" -Unpack

# 2. 合并 36 份词典 + 注入运行时脚本 + 替换主进程字面量
pwsh -File build.ps1 -Asar "C:\Program Files\AIRI\resources\app.asar" -Build

# 3. 回包，产物在 .\dist\app.asar
pwsh -File build.ps1 -Asar "C:\Program Files\AIRI\resources\app.asar" -Pack
```

也可以一条命令跑完三步：

```powershell
pwsh -File build.ps1 -Asar "C:\Program Files\AIRI\resources\app.asar" -All
```

`build.ps1 -Help` 查看全部参数。

**回滚**：`patch\rollback.ps1` 会把备份的 `app.asar` 还原回去。

### 贡献

最需要的是**翻译校对**：同一句英文在不同语境下该用不同中文，机器翻不出来。

怎么补译：

1. 打开对应界面的英文，找到你要译的那句
2. 在 `dicts/` 里合适的文件中加一条 `"英文原文": "中文"`
3. 跑 `node tools/global-reverse-audit.js` 自查有没有漏、有没有撞键
4. 提 PR

**判据只有一条：这个串会不会显示在屏幕上给人读？会就译。**

- 界面文案、按钮、标题、说明、错误提示 → **译**
- 模型名、产品名、角色名 → **保留英文**（译了用户反而搜不到）
- SVG 路径、代码标识符、CSS 类名、图标类名、绘图提示词 tag、枚举值 → **不译**
- 冒号后面直接接变量的 → **跳过**（渲染后是动态内容，精确匹配不到）
- 软件展示给用户看的示例（如示例场景描述）→ **译**
- 用户自己要填的空白模板 → **保留**

技术约定：

- **大小写变体都要写**：真机常把按钮显示成全大写，源码里是首字母大写，两种都得有
- **首尾空格原样保留**：源码里是 `" X "`，键就带空格；再补一条不带空格的兜底

术语统一见 `docs/术语表.md`。

### 免责

本项目仅供**学习与研究**。补丁不修改、不重新分发 AIRI 的原始代码与资源，只做显示层替换；`app.asar` 的版权归原作者所有。

AIRI 由 [moeru-ai](https://github.com/moeru-ai/airi) 开发，本项目与上游无隶属关系。使用本补丁产生的任何问题由使用者自行承担。

### 致谢

- [moeru-ai/airi](https://github.com/moeru-ai/airi) —— AIRI 本体
- 上游官方简体中文语言包 —— 本项目部分词条直接采用其译法，保证与官方用词一致
- 所有提交过校对意见的贡献者

---

## English

### What this is

A **Simplified Chinese localization patch** for **AIRI** (`ai.moeru.airi.dasilva333`, an Electron desktop app). Once installed, English UI text is replaced with hand-proofread Chinese — without touching a single line of source code.

Current release: **zh23**, **8,857** entries.

### How it works

A packaged AIRI ships all of its frontend code inside `resources/app.asar` (~1.2 GB, 33,000+ files). There are two ways to localize it:

1. **Rebuild from source** — clone the whole monorepo, install native dependencies, rebuild. Expensive, fragile, and you redo it every time upstream ships a release.
2. **Patch the build artifacts** — do surgical replacements inside `app.asar`. Controllable, reversible, and independent of upstream versions.

This project takes the second path.

Two things happen:

**① Locale injection.** AIRI uses `@proj-airi/i18n`, so most UI copy is keyed. The patch fills in the Chinese string blocks that live in the bundle (the indented `data$X` JSON objects) by inserting keys at their JSON paths. This covers strings that *should* already be Chinese but are missing from the official locale.

**② Runtime dictionary.** A large amount of copy is hard-coded as string literals inside minified code, out of reach for i18n. The patch injects a small script into the renderer that builds a `DICT` (English → Chinese) and then:

- watches the DOM with a `MutationObserver`
- walks newly added text nodes and does an **exact match** of `textContent` against dictionary keys (case-sensitive; raw match first, then a trimmed fallback)
- rewrites the node's text on a hit
- does the same for `placeholder`, `title`, `aria-label`, and `alt`

**Why the source stays pristine**: replacement happens on the rendered DOM, *after* the browser has parsed everything. Not one byte of the original strings inside `app.asar` changes. So even when the same sentence is both displayed to the user and sent to a model as a prompt, the model still receives the original English — only what the user sees turns Chinese. Both sides stay correct.

The main process is the exception: tray menus and native dialogs aren't in the DOM, so the dictionary can't reach them. Those are patched as string literals in `main/index.mjs` instead (79 entries at the moment — see `patch/`).

### Status

| Item | Value |
| --- | --- |
| Version | **zh23** |
| Dictionary entries | **8,857** |
| Dictionary files | 36 (in `dicts/`) |
| Covered surfaces | settings, chat, stage, character-card wizard, model marketplace, onboarding, plugins, tray menu, native dialogs, memory, voice, arcade, rehearsal room, director's monitor, control strip, and more |
| Patch sha256 (zh23) | `DF71D5A1E5A33972F09577B5E78A27D4B2741DD194770460F1BA6AA0A9627131` |
| Original `app.asar` sha256 | `C2618E5F66AF9E560696363290E355B04AAC51B3B4DFC2FF4715D13D90D9E8E3` |

54 prefix-match rules (patterns) and 68 mid-sentence templates awaiting runtime support are kept separately and not counted above.

A build from this repository yields **8,857 entries**. The installer version moves with each build (currently zh23); the dictionaries only ever grow, so the key count never decreases.

How coverage is measured: every `.js`/`.mjs` file in the bundle is scanned byte-by-byte for string literals (~448k of them). Locale objects and code fragments are filtered out, and every remaining candidate is judged by one rule — *does this string ever get rendered for a human to read?* Details in `docs/残留清单.md`.

### Installation

**Method 1: Download the prebuilt patch (for most users)**

1. Grab the latest `airi-zh-patch-zhXX.zip` from [Releases](../../releases) (~1.2 GB)
2. Unzip it anywhere you like
3. Double-click `安装中文补丁.bat`
4. Launch AIRI

**Method 2: Build it yourself (for developers)**

See the "Building" section below.

> **Why the installer isn't in this repo**: `app.asar` is roughly 1.2 GB, well past GitHub's 100 MB per-file limit, so it ships through Releases. This repository holds only the dictionaries and the build scripts.

### Building

**Requirements**

- Windows 10/11
- Node.js 18+ (validated on Node 26)
- AIRI installed, and you know where its `resources/app.asar` lives

**Steps**

```powershell
# 1. Unpack the original asar (outputs to .\work\unpacked)
pwsh -File build.ps1 -Asar "C:\Program Files\AIRI\resources\app.asar" -Unpack

# 2. Merge the 36 dictionaries, inject the runtime script, replace main-process literals
pwsh -File build.ps1 -Asar "C:\Program Files\AIRI\resources\app.asar" -Build

# 3. Repack — the result lands in .\dist\app.asar
pwsh -File build.ps1 -Asar "C:\Program Files\AIRI\resources\app.asar" -Pack
```

Or all three at once:

```powershell
pwsh -File build.ps1 -Asar "C:\Program Files\AIRI\resources\app.asar" -All
```

Run `build.ps1 -Help` for every option.

**Rollback**: `patch\rollback.ps1` restores the backed-up `app.asar`.

### Contributing

What we need most is **translation review** — the same English sentence often deserves different Chinese depending on context, and machine translation can't make that call.

To add a translation:

1. Find the English string in the running app
2. Add `"English source": "中文"` to the appropriate file under `dicts/`
3. Run `node tools/global-reverse-audit.js` to check for gaps and key collisions
4. Open a PR

**There is exactly one rule: does this string get rendered for a human to read? If yes, translate it.**

- UI copy, buttons, titles, descriptions, error messages → **translate**
- Model names, product names, character names → **keep as-is** (translating them makes them unsearchable)
- SVG paths, code identifiers, CSS classes, icon class names, image-prompt tags, enum values → **don't translate**
- A colon followed directly by a variable → **skip** (the rendered text is dynamic, exact match can't hit)
- Examples shown to the user (like sample scene descriptions) → **translate**
- Blank templates the user fills in themselves → **keep as-is**

Technical conventions:

- **Add case variants.** The UI frequently renders buttons in ALL CAPS while the source has sentence case — provide both.
- **Preserve leading/trailing spaces.** If the source is `" X "`, the key keeps the spaces; add a space-free fallback as well.

See `docs/术语表.md` for the glossary.

### Disclaimer

This project is for **study and research only**. It does not modify or redistribute AIRI's original code or assets — only display-layer text is replaced, and all rights to `app.asar` remain with its authors.

AIRI is developed by [moeru-ai](https://github.com/moeru-ai/airi); this project is not affiliated with upstream. Any issues arising from using this patch are the user's own responsibility.

### Credits

- [moeru-ai/airi](https://github.com/moeru-ai/airi) — AIRI itself
- The official upstream Simplified Chinese locale — several entries here adopt its wording so terminology matches the official release
- Everyone who has contributed review feedback