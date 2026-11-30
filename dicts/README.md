# 词典说明 · Dictionaries

本目录 36 份文件，全部是「英文原文 → 中文译文」的键值对，由 `tools\dict-build.js` 合并成运行时的 `DICT`。

## 合并规则

| 项 | 说明 |
| --- | --- |
| 覆盖顺序 | 按文件名排序，其中 `zh-dict.tier1.json` < `zh-dict.chat-ui.json` < `zh-dict.hanhua.json` 三级优先级更高，同级按文件名 |
| 同键冲突 | 高优先级胜出，冲突明细写到 `work/out/dict-conflicts.json` |
| 排除文件 | `zh-dict.overlap-main.json`（重叠记录）、`zh-dict.inline-html.yielded.json`（让位记录）不参与合并 |
| 总键数 | 合并后 **8,857** 条（另 54 条 patterns） |

## 文件清单

### 主界面与通用

| 文件 | 管什么 |
| --- | --- |
| `zh-dict.main-ui.json` | 主界面外壳：侧栏、导航、顶栏、窗口标题 |
| `zh-dict.tier1.json` | 一级界面词条（最大的一份，覆盖通用按钮与菜单） |
| `zh-dict.visible.json` | 真机可见面上抓到的英文串 |
| `zh-dict.visible-noguide.json` | 同上，排除引导流程部分 |
| `zh-dict.missed.json` | 早期漏扫补遗 |
| `zh-dict.misc.json` | 零散界面文案 |
| `zh-dict.misc2.json` | Spine 运行时的资源未找到类消息 |
| `zh-dict.fixes.json` | 术语修订与错译修正 |
| `zh-dict.upstream-official.json` | 上游官方简体中文语言包（814 条，作为术语基准） |

### 各功能界面

| 文件 | 管什么 |
| --- | --- |
| `zh-dict.chat.json` | 聊天窗口（会话、消息气泡、输入区） |
| `zh-dict.chat-ui.json` | 聊天侧栏与面板标签 |
| `zh-dict.chat-extra.json` | 聊天页附加区域（Micro-App 库、记忆看板、语音卡） |
| `zh-dict.stage.json` | 舞台（排练台、场景、灯光、导演监视器） |
| `zh-dict.cast-review.json` | 角色审阅页 |
| `zh-dict.modules.json` | 机体模块（插件、提供方、连接器） |
| `zh-dict.settings.json` | 设置页主体 |
| `zh-dict.settings-labels.json` | 设置页字段标签 |
| `zh-dict.studio.json` | 工作室（绘图、创作工具） |
| `zh-dict.studio` 系列同目录 | — |
| `zh-dict.control-strip.json` | 浮动控制条 |
| `zh-dict.cloud-vault.json` | 云同步与边缘服务 |
| `zh-dict.bootswap.json` | 启动屏与开机流程 |
| `zh-dict.guide.json` | 引导流程、模型市场、模型工坊（本仓库主要贡献之一） |
| `zh-dict.memory*` | 记忆相关界面（长期/短期/日记） |

### 组件级

| 文件 | 管什么 |
| --- | --- |
| `zh-dict.comp-a.json` | 组件批次 A（12 个组件） |
| `zh-dict.comp-b.json` | 组件批次 B（体量最大） |
| `zh-dict.comp-c.json` | 组件批次 C |
| `zh-dict.comp-d.json` | 组件批次 D（角色卡创建四 tab） |
| `zh-dict.components.json` | 通用组件（空态、加载态、对话框） |
| `zh-dict.studio.json` | 创作工坊 |

### 内联 HTML 与特殊通道

| 文件 | 管什么 |
| --- | --- |
| `zh-dict.inline-html.json` | 内联在 HTML 模板串里的文案（标签之间的文本） |
| `zh-dict.inline-html-b.json` | 同上，第二批 |
| `zh-dict.hardcoded-foreign.json` | 硬编码的非英文串（保底用） |
| `zh-dict.hanhua.json` | 补充词条 |
| `zh-manifest-main.json` | 主进程字面量替换清单（不是词典，配合 `manifest-ui.json` 用） |

### patterns（数组形态，不是键值对）

| 文件 | 管什么 |
| --- | --- |
| `zh-dict-patterns.json` | 前缀匹配规则（2 条） |
| `zh-dict.hanhua-patterns.json` | 前缀匹配规则（53 条） |
| `zh-dict.guide-patterns.json` | 含人名插值的整句模板（68 条）。**当前运行时只支持前缀匹配，这批中段占位暂不生效**，等运行时升级 |

## 加词条怎么加

1. 选归属最接近的文件（不确定就放 `zh-dict.misc.json`）
2. 加一行 `"英文原文": "中文译文"`
3. 跑 `node tools/global-reverse-audit.js` 自查撞键
4. 遵循 `CONTRIBUTING.md` 的判据与技术约定（大小写变体、首尾空格）

**不要改这个目录里已有的译文去适配某条规则**——先确认译文本身是否该改写。