# 贡献指南 · Contributing

[中文](#中文) | [English](#english)

---

## 中文

### 最需要什么

**翻译校对。** 词条已经铺开了 8,713 条，但同一句英文在不同语境下该用不同中文——机器翻不出来，只能靠人读界面。

### 怎么补一条译文

1. 跑起 AIRI，找到界面上的英文原句
2. 在 `dicts/` 里找归属最接近的那份文件（见 `dicts/README.md`）
3. 加一条 `"英文原文": "中文译文"`
4. 自查：

```powershell
node tools/global-reverse-audit.js
```

5. 提 PR，说明改了哪份词典、多少条

### 判据（唯一一条）

**这个串会不会显示在屏幕上给人读？会就译。**

| 情况 | 处置 |
| --- | --- |
| 界面文案、按钮、标题、说明、错误提示 | **译** |
| 模型名、产品名、角色名（`Whisper`、`Cloudflare`、`Gawr Gura`） | **保留英文** |
| SVG 路径、代码标识符、CSS 类名、图标类名（`i-solar:user-id-bold`） | **不译** |
| 绘图提示词 tag（`masterpiece, best quality`） | **不译** |
| 枚举值、状态常量（`Nearest`、`Linear`、`true`） | **不译** |
| 冒号后直接接变量的（`Something: ${x}`） | **跳过** |
| 软件展示给用户看的示例（如示例场景描述） | **译** |
| 用户自己要填的空白模板 | **保留** |

判断时不要猜「这个值会不会写进用户数据」——**只看它会不会被渲染出来给人读**。运行时词典只替换 DOM 文本，不改源码里的原值，所以同一句话即便也当 prompt 用，译了也不会影响模型。

### 技术约定

**1. 大小写变体都要写**

界面常把按钮渲染成全大写，源码里是首字母大写：

```json
{
  "Save to library": "保存到库",
  "SAVE TO LIBRARY": "保存到库"
}
```

**2. 首尾空格原样保留**

源码里是带空格的 `" Follows scroll "`，键就要带空格；再补一条不带空格的兜底：

```json
{
  " Follows scroll ": "跟随滚动",
  "Follows scroll": "跟随滚动",
  "FOLLOWS SCROLL": "跟随滚动"
}
```

**3. 不要把不同的标点/大小写合并**

`Unknown error`、`Unknown Error`、`Unknown error.` 在源码里是三份不同的字面量，要写成三个键。

**4. 词典是纯键值对**

```json
{ "English source": "中文译文" }
```

含变量插值的整句（如 `*greets ${name} with a bounce*`）不能作为键——渲染后形态不定，精确匹配不到。这类要放进 `*patterns.json`（数组形态，见 `dicts/README.md`）。

### 术语

新词先查 `docs/术语表.md`。常用对照：

| English | 中文 |
| --- | --- |
| Providers | 服务来源 |
| Profile | 个人资料 |
| Character | 角色设定 |
| Memory | 记忆体 |
| Artistry | 绘图 |
| Modules | 机体模块 |
| Journal | 日记 |
| Preset | 预设 |
| Greetings | 问候语 |
| Staging | 形象 |
| Stage | 舞台 |
| Cast | 角色阵容 |

### 提交前自查

- [ ] JSON 合法（能被 `JSON.parse` 读）
- [ ] 没有空值
- [ ] 键里不含中文
- [ ] 键里不含代码特征（`{}`、`=>`、`===`、`&&`）
- [ ] 与其它词典零重叠（`node tools/global-reverse-audit.js` 会报撞键）
- [ ] 新词已对照 `docs/术语表.md`

### 不要做的事

- 不要改 `patch/inject/zh-runtime-template.js` 的匹配逻辑去迁就某条译文——先确认那条译文本身是不是该换写法
- 不要把 `work/`、`logs/`、`dist/`、任何 `*.asar` 提交上来
- 不要提交任何密钥、令牌、API Key

---

## English

### What we need most

**Translation review.** 8,713 entries are in place, but the same English sentence often deserves different Chinese in different contexts. Machine translation can't make that call — someone has to read the UI.

### Adding a translation

1. Run AIRI and find the English string on screen
2. Pick the closest dictionary file under `dicts/` (see `dicts/README.md`)
3. Add `"English source": "中文"` to it
4. Check yourself:

```powershell
node tools/global-reverse-audit.js
```

5. Open a PR describing which dictionary changed and how many entries

### The rule (there is only one)

**Does this string ever get rendered for a human to read? If yes, translate it.**

| Case | What to do |
| --- | --- |
| UI copy, buttons, titles, descriptions, error messages | **translate** |
| Model names, product names, character names (`Whisper`, `Cloudflare`, `Gawr Gura`) | **keep as-is** |
| SVG paths, code identifiers, CSS classes, icon class names (`i-solar:user-id-bold`) | **don't translate** |
| Image-prompt tags (`masterpiece, best quality`) | **don't translate** |
| Enum values, status constants (`Nearest`, `Linear`, `true`) | **don't translate** |
| A colon followed directly by a variable (`Something: ${x}`) | **skip** |
| Examples shown to the user (e.g. sample scene descriptions) | **translate** |
| Blank templates the user fills in themselves | **keep as-is** |

Don't guess whether a value ends up stored in user data — **only ask whether it gets rendered for someone to read**. The runtime dictionary rewrites DOM text after rendering and never touches the original strings in the bundle, so translating a string that also serves as a model prompt doesn't affect the model.

### Technical conventions

**1. Add case variants**

The UI often renders buttons in ALL CAPS while the source uses sentence case:

```json
{
  "Save to library": "保存到库",
  "SAVE TO LIBRARY": "保存到库"
}
```

**2. Preserve leading and trailing spaces**

If the source string is `" Follows scroll "`, the key keeps those spaces — and add a space-free fallback too:

```json
{
  " Follows scroll ": "跟随滚动",
  "Follows scroll": "跟随滚动",
  "FOLLOWS SCROLL": "跟随滚动"
}
```

**3. Never merge case or punctuation variants**

`Unknown error`, `Unknown Error`, and `Unknown error.` are three distinct literals in the bundle and need three distinct keys.

**4. Dictionaries are plain key–value files**

```json
{ "English source": "中文译文" }
```

Sentences containing interpolation (like `*greets ${name} with a bounce*`) cannot be keys — the rendered form varies at runtime, so exact matching never hits. Those belong in a `*patterns.json` file instead (array format; see `dicts/README.md`).

### Glossary

Check `docs/术语表.md` first for new terms. Common ones:

| English | Chinese |
| --- | --- |
| Providers | 服务来源 |
| Profile | 个人资料 |
| Character | 角色设定 |
| Memory | 记忆体 |
| Artistry | 绘图 |
| Modules | 机体模块 |
| Journal | 日记 |
| Preset | 预设 |
| Greetings | 问候语 |
| Staging | 形象 |
| Stage | 舞台 |
| Cast | 角色阵容 |

### Checklist before you submit

- [ ] Valid JSON (`JSON.parse` succeeds)
- [ ] No empty values
- [ ] No Chinese characters in keys
- [ ] No code fragments in keys (`{}`, `=>`, `===`, `&&`)
- [ ] Zero overlap with other dictionaries (`node tools/global-reverse-audit.js` reports collisions)
- [ ] New terminology cross-checked against `docs/术语表.md`

### Please don't

- Don't change the matching logic in `patch/inject/zh-runtime-template.js` to accommodate a translation — first check whether that translation should be worded differently
- Don't commit `work/`, `logs/`, `dist/`, or any `*.asar`
- Don't commit keys, tokens, or API credentials of any kind