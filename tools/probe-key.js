// 通用查键器：同时试「原文」「trim 后」「小写兜底」，模拟运行时 look-up 的三级匹配
const fs = require("fs");
const dirs = "D:/AIRIpeizhi/work/ui/dict|D:/AIRIpeizhi/work/i18n/dict".split("|");
const dicts = {};
for (const d of dirs) {
  for (const f of fs.readdirSync(d)) {
    if (f.indexOf(".json") < 0 || f.indexOf(".bak") >= 0) continue;
    let j;
    try { j = JSON.parse(fs.readFileSync(d + "/" + f, "utf8").replace(/^\uFEFF/, "")) } catch (e) { continue }
    if (Array.isArray(j)) continue;
    dicts[f] = j;
  }
}
const TRIM = {}, LOWER = {};
for (const f of Object.keys(dicts)) {
  for (const k of Object.keys(dicts[f])) {
    const tk = k.trim();
    if (!(tk in TRIM)) TRIM[tk] = { v: dicts[f][k], f: f };
    const lk = tk.toLowerCase();
    if (!(lk in LOWER)) LOWER[lk] = { v: dicts[f][k], f: f };
  }
}
function probe(q) {
  for (const f of Object.keys(dicts)) if (Object.prototype.hasOwnProperty.call(dicts[f], q)) return { hit: "raw", v: dicts[f][q], f: f };
  if (q in TRIM) return { hit: "trim", v: TRIM[q].v, f: TRIM[q].f };
  if (q.toLowerCase() in LOWER) return { hit: "lower", v: LOWER[q.toLowerCase()].v, f: LOWER[q.toLowerCase()].f };
  return null;
}
const qs = process.argv.slice(2);
if (!qs.length) { console.log("用法: node probe-key.js 词1 词2 ..."); process.exit(0) }
for (const q of qs) {
  const r = probe(q);
  if (r) console.log("HIT[" + r.hit + "] " + JSON.stringify(q) + " -> " + JSON.stringify(r.v) + "   @ " + r.f);
  else console.log("MISS     " + JSON.stringify(q));
}