const fs = require("fs"), path = require("path");
// 全库反向审计：抽所有候选英文串，减去词典，看剩多少
var dirs = "D:/AIRIpeizhi/work/ui/dict|D:/AIRIpeizhi/work/i18n/dict".split("|");
var dict = new Set();
dirs.forEach(function (d) {
  fs.readdirSync(d).forEach(function (f) {
    if (f.indexOf(".json") < 0 || f.indexOf(".bak") >= 0 || f.indexOf("yielded") >= 0 || f.indexOf("manifest") >= 0) return;
    var j;
    try { j = JSON.parse(fs.readFileSync(d + "/" + f, "utf8").replace(/^\uFEFF/, "")) } catch (e) { return }
    if (Array.isArray(j)) return;
    Object.keys(j).forEach(function (k) { if (k !== "_source") dict.add(k.trim()) });
  });
});
console.log("词典键 = " + dict.size);
var assets = "D:/AIRIpeizhi/work/baseline/unpacked/out/bundle/renderer/assets";
var files = fs.readdirSync(assets).filter(function (f) { return f.endsWith(".js") });
var SKIP = /worker|wasm|ort-|ammo|shiki|grammar|langs|tiktoken|vocab|\.min\./i;
var Q = String.fromCharCode(34);
var ALLOWED = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ,./&:;!?'()%-+";
function ok(v) {
  var t = v.trim();
  if (t.length < 4 || t.length > 200) return false;
  var c = t.charCodeAt(0);
  if (!(c >= 65 && c <= 90)) return false;
  for (var i = 0; i < t.length; i++) if (ALLOWED.indexOf(t.charAt(i)) < 0) return false;
  var lw = t.toLowerCase();
  if (lw.indexOf(".js") >= 0 || lw.indexOf(".css") >= 0 || lw.indexOf("http") >= 0) return false;
  var words = t.split(" ").filter(function (w) { return w.length > 0 });
  if (words.length < 2) return false;
  return true;
}
var seen = new Set();
var total = 0, covered = 0, uncovered = 0;
var samples = new Array();
files.forEach(function (f) {
  if (SKIP.test(f)) return;
  var s;
  try { s = fs.readFileSync(path.join(assets, f), "utf8") } catch (e) { return }
  var parts = s.split(Q);
  for (var i = 1; i < parts.length; i += 2) {
    var v = parts[i];
    if (!ok(v)) continue;
    var k = v.trim();
    if (seen.has(k)) continue;
    seen.add(k);
    total++;
    if (dict.has(k)) covered++;
    else { uncovered++; if (samples.length < 40) samples.push({ k: k, f: f }); }
  }
});
console.log("候选英文串 = " + total);
console.log("  已覆盖 = " + covered + "  (" + (covered / total * 100).toFixed(1) + "%)");
console.log("  未覆盖 = " + uncovered + "  (" + (uncovered / total * 100).toFixed(1) + "%)");
console.log("");
console.log("=== 未覆盖样例 25 ===");
samples.slice(0, 25).forEach(function (x) { console.log("  " + JSON.stringify(x.k.substring(0, 62)) + "   @" + x.f.substring(0, 28)) });