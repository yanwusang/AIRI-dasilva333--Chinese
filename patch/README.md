# 补丁说明 · Patch

[中文](#中文) | [English](#english)

---

## 中文

这个目录放**运行时词典脚本**和**安装/回滚脚本**。

| 文件 | 作用 |
| --- | --- |
| `inject/zh-runtime-template.js` | 运行时替换脚本的模板。`dict-build.js` 把 `__DICT_JSON__` 换成真实词典表后产出可用脚本 |
| `inject-dict.js` | 把产物脚本注入 renderer bundle 与 `index.html` |
| `manifest-ui.json` | 主进程字面量替换清单（129 条记录，落在 4 个文件） |
| `list-manifest-files.js` | 从 manifest 里列出涉及的 asar 内路径（给 `build.ps1` 用） |
| `apply.ps1` | 安装：备份原 `app.asar` → 校验 → 覆盖 → 复验 |
| `rollback.ps1` | 回滚：选最新备份还原 |

### 运行时脚本做了什么

1. 建 `DICT`（英文 → 中文）、`DICT_TRIM`（去首尾空格）、`DICT_LOWER`（小写兜底）三张表
2. `MutationObserver` 监听 `document.body` 子树变化
3. 每个新增文本节点：`textContent` 先按原文精确查，未命中再去 trim / 小写查
4. 命中就写回中文，计数 +1
5. 同时处理 `placeholder` / `title` / `aria-label` / `alt`
6. 穿透 shadow DOM（AIRI 的组件树用了 shadow root）
7. 首屏做一次全量扫描，之后只处理增量
8. 暴露 `window.__AIRI_ZH_RUNTIME__` 便于排查（`hits` / `misses` / `samples`）

**它不改源码。** 替换发生在渲染后的 DOM 上，`app.asar` 里字符串的原始值不变——所以同一句话即便同时被当 prompt 发给模型，模型收到的仍是英文原文。

### 为什么要单独处理主进程

托盘菜单、原生文件对话框、右键菜单不在 DOM 里，运行时脚本够不到。这些只能改 `main/*.mjs` 里的字符串字面量，由 `manifest-ui.json` 驱动，`main-literal-replace.js` 执行。

那条工具不按子串替换，只认「引号包裹的完整字面量」，并且要求「出现次数 == manifest 记录的次数」才动手——否则报问题、不替换。这样避免把 `Generation failed` 误改到更长的句子里。

### 已知限制

- **patterns 只支持前缀匹配。** 含人名插值的整句模板（`*greets ${name} with a bounce*`）占位符在句子中间，当前运行时只做前缀替换，这批暂不生效（`dicts/zh-dict.guide-patterns.json` 68 条）。
- **动态拼接的文本无法命中。** 源码里是 `"Prefix: " + value` 这种形态，渲染后是 `Prefix: 具体值`，精确匹配不到。这类靠 i18n 或改源码解决，不在本补丁范围。
- **主进程清单随版本变化。** `manifest-ui.json` 的记录带「出现次数」，AIRI 升级后如果这些文件变了，替换会因次数不符而跳过（不会改错），需要重新生成清单。

### 安装与回滚

```powershell
# 安装（先备份，失败自动中止）
pwsh -File patch\apply.ps1 -TargetRoot "C:\Program Files\AIRI"

# 回滚（自动选最新备份）
pwsh -File patch\rollback.ps1 -TargetRoot "C:\Program Files\AIRI"
```

---

## English

This folder holds the **runtime dictionary script** and the **install/rollback scripts**.

| File | Purpose |
| --- | --- |
| `inject/zh-runtime-template.js` | Template for the runtime replacement script. `dict-build.js` swaps `__DICT_JSON__` for the real dictionary and emits a usable script |
| `inject-dict.js` | Injects that script into the renderer bundle and `index.html` |
| `manifest-ui.json` | Main-process literal replacement list (129 records across 4 files) |
| `list-manifest-files.js` | Lists the asar paths a manifest touches (used by `build.ps1`) |
| `apply.ps1` | Install: back up `app.asar` → verify → overwrite → re-verify |
| `rollback.ps1` | Restore the newest backup |

### What the runtime script does

1. Builds `DICT` (English → Chinese), `DICT_TRIM` (whitespace-stripped), and `DICT_LOWER` (lowercase fallback)
2. Watches `document.body` subtrees with a `MutationObserver`
3. For each new text node: exact lookup of `textContent` first, then trimmed, then lowercase
4. On a hit, writes the Chinese back and bumps a counter
5. Handles `placeholder`, `title`, `aria-label`, and `alt` the same way
6. Pierces shadow DOM (AIRI's component tree uses shadow roots)
7. Does one full sweep on first paint, then only processes increments
8. Exposes `window.__AIRI_ZH_RUNTIME__` for debugging (`hits` / `misses` / `samples`)

**It never touches source.** Replacement happens on the rendered DOM; the original strings inside `app.asar` stay byte-identical. So even when the same sentence is also sent to a model as a prompt, the model still gets the original English.

### Why the main process needs separate handling

Tray menus, native file dialogs, and context menus aren't in the DOM, so the runtime script can't reach them. Those are patched as string literals in `main/*.mjs`, driven by `manifest-ui.json` and executed by `main-literal-replace.js`.

That tool doesn't do substring replacement. It only touches complete quoted literals, and only when the number of occurrences in the file matches what the manifest recorded — otherwise it reports a problem and leaves the file alone. That's what keeps `Generation failed` from being rewritten inside longer sentences.

### Known limitations

- **Patterns are prefix-only.** Sentence templates with interpolation (`*greets ${name} with a bounce*`) have their placeholder mid-sentence; the current runtime only does prefix replacement, so this batch is inactive (68 entries in `dicts/zh-dict.guide-patterns.json`).
- **Dynamically concatenated text can't match.** When the source is `"Prefix: " + value`, the rendered text is `Prefix: <value>` and exact matching misses. That needs i18n or a source change — out of scope here.
- **The main-process manifest is version-bound.** Its records carry occurrence counts; when AIRI upgrades and those files change, replacements are skipped on a count mismatch (never applied wrongly), and the manifest needs regenerating.

### Install and rollback

```powershell
# Install (backs up first, aborts on any verification failure)
pwsh -File patch\apply.ps1 -TargetRoot "C:\Program Files\AIRI"

# Rollback (picks the newest backup)
pwsh -File patch\rollback.ps1 -TargetRoot "C:\Program Files\AIRI"
```