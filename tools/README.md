# 工具说明 · Tools

`tools\` 里只保留长期有价值的脚本。原始工作区有 279 个文件，绝大部分是当次任务的临时脚本（一次性扫描器、差分探针、调试用片段），已剔除。

## 保留的 6 个

| 脚本 | 用途 | 谁在调用 |
| --- | --- | --- |
| `asar-extract-one.js` | 从 asar 里按相对路径解出单个文件 | `build.ps1 -Unpack` |
| `asar-pack.js` | 用原版 asar + 替换表重新打包，未替换文件按原 offset 逐字节复制 | `build.ps1 -Pack` |
| `dict-build.js` | 合并 `dicts\` 里的所有词典，产出运行时脚本 | `build.ps1 -Build` |
| `main-literal-replace.js` | 主进程字面量精确替换（按 manifest 的出现次数与序号） | `build.ps1 -Build` |
| `probe-key.js` | 查键器：模拟运行时三级匹配（原文 / trim / 小写兜底） | 手工排查用 |
| `global-reverse-audit.js` | 全库反向审计：抽所有候选英文串减词典，看还剩多少 | 贡献者自查 |

## 用法速查

```powershell
# 从 asar 里取一个文件
node tools\asar-extract-one.js <asar> <asar内相对路径> <输出文件>

# 合并词典，产出运行时脚本
node tools\dict-build.js --template patch\inject\zh-runtime-template.js --dict-dir dicts --script-out work\out\zh-runtime.js --conflicts work\out\dict-conflicts.json

# 回包（只替换指定文件）
node tools\asar-pack.js --asar <原版.asar> --out dist\app.asar --replace "out/bundle/renderer/index.html=<新文件>"

# 查一条英文在哪个词典里
node tools\probe-key.js "Save to library"

# 反向审计
node tools\global-reverse-audit.js
```

## 剔除的 273 个文件，理由分四类

| 类别 | 例子 | 为什么不留 |
| --- | --- | --- |
| 一次性扫描器 | `scan-*.mjs`、`inline-scan.mjs`、`inline-filter.mjs`、`inline-gate4.mjs` 等 | 只服务当次批次，输入是特定版本的 bundle，换版本就要重写；判据变化后结果也不再可复现 |
| 差分/探针脚本 | `probe-*.js`、`check-*.mjs`、`diff-*.js`、`cmp-*.js` | 一次性的对照实验，结论已写进 `docs\`，脚本本身无复用价值 |
| 单次修订脚本 | `fix-*.mjs`、`patch-*.mjs`、`add-*.mjs`、`restore-*.mjs` | 每条只改过一两行词典，用完即弃；留着反而让人误以为需要执行 |
| 实验与废弃方案 | `v1-*`、`try-*`、`exp-*`、`*_old*` | 方案已否决，留着会误导后来者 |

排序、统计、OCR、字体探测这类辅助脚本也归在「一次性」——它们依赖本机特定路径（`D:\AIRIpeizhi\work\...`），开源后直接跑会失败，不如不给。

## 需要注意的路径

`probe-key.js` 和 `global-reverse-audit.js` 保留了原始工作区的绝对路径（`D:/AIRIpeizhi/work/...`）。开源后使用前请先改成你自己的路径，或改成从命令行参数读。其余四个脚本都是纯参数式，可直接用。