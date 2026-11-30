#!/usr/bin/env node
/*
 * dict-build.js — 运行时词典合并 + 填模板（T005 / zh5 口径）
 *
 * 平表合并优先级（低→高，后者覆盖前者）：
 *   其余文件（按文件名字典序） < tier1 < chat-ui < hanhua
 * 同 key 不同值时高优先级胜出，并写 dict-conflicts.json。
 * patterns：两种结构（数组 / {patterns:{src:zh}}）归一后，按 pattern+flags 去重，
 *           再按「首个 { 之前的前缀」转成运行时前缀规则。
 * 回读校验：每个 value 必须是非空字符串。
 *
 * 探针：dictSize（平表键数）、sources（数组 [{file, entries}]）
 *
 * 用法：node tools/dict-build.js --template T --dict-dir SNAPSHOT --script-out S
 *        [--conflicts C] [--log L] [--json]
 */
'use strict';
const fs = require('fs');
const path = require('path');

const EXCLUDE = ['zh-dict.overlap-main.json', 'zh-dict.inline-html.yielded.json'];
const PRIORITY_ORDER = ['zh-dict.tier1.json', 'zh-dict.chat-ui.json', 'zh-dict.hanhua.json'];
function isPatternFile(name, data) {
  if (/patterns/i.test(name)) return true;
  if (Array.isArray(data)) return true;
  if (data && typeof data === 'object' && data.patterns && typeof data.patterns === 'object') return true;
  return false;
}

function normalizePatterns(name, data) {
  const out = [];
  if (Array.isArray(data)) {
    for (const e of data) {
      const src = e && (e.source || e.match || e.from || (e.fragments && e.fragments[0]));
      const zh = e && (e.suggestedZh || e.replace || e.zh || e.to);
      if (!src || !zh) continue;
      out.push({ src: String(src), zh: String(zh), flags: e.flags || '' });
    }
  } else if (data && typeof data === 'object') {
    const map = (data.patterns && typeof data.patterns === 'object') ? data.patterns : null;
    if (map) for (const k of Object.keys(map)) out.push({ src: k, zh: String(map[k]), flags: '' });
    else for (const k of Object.keys(data)) if (typeof data[k] === 'string') out.push({ src: k, zh: data[k], flags: '' });
  }
  return out;
}

function toPrefixRule(src, zh) {
  const iFrom = src.indexOf('{');
  const iTo = zh.indexOf('{');
  if (iFrom <= 0 || iTo <= 0) return null;
  const from = src.slice(0, iFrom);
  const to = zh.slice(0, iTo);
  if (!from.trim() || !to.trim()) return null;
  return { from: from, to: to };
}

function main() {
  const argv = process.argv.slice(2);
  const kv = {};
  const dirs = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    let k, v;
    if (eq > 0) { k = a.slice(2, eq); v = a.slice(eq + 1) } else { k = a.slice(2); v = (i + 1 < argv.length && !argv[i + 1].startsWith('--')) ? argv[++i] : '' }
    if (k === 'dict-dir' || k === 'dict') dirs.push(v); else kv[k] = v;
  }
  if (!kv.template || !dirs.length || !kv['script-out']) {
    console.error('usage: node tools/dict-build.js --template T --dict-dir SNAPSHOT --script-out S [--conflicts C] [--log L] [--json]');
    process.exit(2);
  }

  const L = [];
  const t0 = Date.now();
  const extraEx = (kv.exclude || '').split(',').map((s) => s.trim()).filter(Boolean);
  const exSet = new Set(EXCLUDE.concat(extraEx));
  if (extraEx.length) L.push('[dict] 额外排除: ' + extraEx.join(', '));
  const files = [];
  for (const d of dirs) {
    if (!fs.existsSync(d)) continue;
    for (const n of fs.readdirSync(d)) {
      if (!/^zh-dict[.-].*\.json$/.test(n)) continue;
      if (exSet.has(n)) continue;
      files.push({ name: n, file: path.join(d, n) });
    }
  }

  const flats = [], patsRaw = [];
  for (const f of files) {
    let data;
    try { data = JSON.parse(fs.readFileSync(f.file, 'utf8').replace(/^\uFEFF/, '')) } catch (e) {
      L.push('[dict] 跳过（解析失败）' + f.name + ': ' + e.message);
      continue;
    }
    if (isPatternFile(f.name, data)) patsRaw.push({ name: f.name, data: data });
    else flats.push({ name: f.name, data: data });
  }

  flats.sort((a, b) => {
    const ia = PRIORITY_ORDER.indexOf(a.name), ib = PRIORITY_ORDER.indexOf(b.name);
    const ra = ia < 0 ? -1 : ia, rb = ib < 0 ? -1 : ib;
    if (ra !== rb) return ra - rb;
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  });
  L.push('[dict] 平表应用顺序（后者覆盖前者）: ' + flats.map((f) => f.name).join(' → '));

  const dict = {}, origin = {}, conflicts = [], srcCount = [];
  for (const f of flats) {
    const keys = Object.keys(f.data);
    let added = 0, over = 0, illegal = 0;
    for (const k of keys) {
      const v = f.data[k];
      if (typeof v !== 'string' || v.trim() === '') { illegal++; continue }
      if (Object.prototype.hasOwnProperty.call(dict, k)) {
        if (dict[k] !== v) { over++; conflicts.push({ key: k, old: dict[k], now: v, oldFrom: origin[k], nowFrom: f.name }) }
      } else added++;
      dict[k] = v;
      origin[k] = f.name;
    }
    srcCount.push({ file: f.name, entries: keys.length, added: added, overridden: over, illegal: illegal });
    L.push('[dict] ' + f.name.padEnd(30) + ' 条数=' + String(keys.length).padStart(4) + ' 新增=' + String(added).padStart(4) + ' 覆盖=' + String(over).padStart(3) + ' 非法=' + illegal + ' 累计=' + Object.keys(dict).length);
  }

  const pat = {}, patSeen = new Map(), patSrc = [];
  let patSkipped = 0;
  for (const p of patsRaw) {
    const arr = normalizePatterns(p.name, p.data);
    let used = 0, dup = 0, unusable = 0;
    for (const it of arr) {
      const dk = it.src + '\u0000' + it.flags;
      if (patSeen.has(dk)) { dup++; continue }
      patSeen.set(dk, p.name);
      const rule = toPrefixRule(it.src, it.zh);
      if (!rule) { unusable++; patSkipped++; continue }
      pat[String(Object.keys(pat).length)] = rule;
      used++;
    }
    patSrc.push({ file: p.name, entries: arr.length, used: used, duplicate: dup, unusable: unusable });
    L.push('[dict] ' + p.name.padEnd(30) + ' patterns=' + arr.length + ' 采用=' + used + ' 去重=' + dup + ' 不可用=' + unusable);
  }

  const dictCount = Object.keys(dict).length;
  const patCount = Object.keys(pat).length;
  L.push('[dict] 合并结果: DICT ' + dictCount + ' / PATCH ' + patCount + ' / 冲突 ' + conflicts.length + ' / 跳过pattern ' + patSkipped);

  const bad = [];
  for (const k of Object.keys(dict)) {
    const v = dict[k];
    if (typeof v !== 'string' || v === '' || v === 'null' || v === 'undefined') bad.push({ key: k, value: v });
  }
  L.push('[dict] 回读校验: 非法值 ' + bad.length + ' 条' + (bad.length ? ' ' + JSON.stringify(bad.slice(0, 5)) : '（全部非空字符串）'));

  if (kv.conflicts) {
    fs.mkdirSync(path.dirname(path.resolve(kv.conflicts)), { recursive: true });
    fs.writeFileSync(kv.conflicts, JSON.stringify({
      generatedAt: new Date().toISOString(),
      priority: 'hanhua > chat-ui > tier1 > 其余（文件名字典序，后者覆盖前者）',
      totalConflicts: conflicts.length,
      conflicts: conflicts,
    }, null, 1), 'utf8');
    L.push('[dict] 冲突明细 -> ' + kv.conflicts);
  }

  const tplRaw = fs.readFileSync(kv.template, 'utf8');
  const tpl = tplRaw.replace(/^\uFEFF/, '');
  const sourcesArr = srcCount.map((s) => ({ file: s.file, entries: s.entries }))
    .concat(patSrc.map((p) => ({ file: p.file, entries: p.used, kind: 'patterns' })));
  const safe = (o) => JSON.stringify(o).replace(/<\/script/gi, '<\\/script');
  let script = tpl
    .replace('__DICT_JSON__', () => safe(dict))
    .replace('__PATTERN_JSON__', () => safe(pat));
  if (script.includes('__SOURCES_JSON__')) script = script.replace('__SOURCES_JSON__', () => safe(sourcesArr));

  fs.mkdirSync(path.dirname(path.resolve(kv['script-out'])), { recursive: true });
  fs.writeFileSync(kv['script-out'], script, 'utf8');
  L.push('[dict] 脚本 -> ' + kv['script-out'] + ' bytes=' + Buffer.byteLength(script));
  L.push('[done] elapsed_ms=' + (Date.now() - t0));

  if (kv.log) {
    fs.mkdirSync(path.dirname(path.resolve(kv.log)), { recursive: true });
    fs.appendFileSync(kv.log, L.join('\n') + '\n', 'utf8');
  }
  const summary = { dict: dictCount, patterns: patCount, conflicts: conflicts.length, badValues: bad.length, sources: srcCount, patternSources: patSrc };
  if (kv.report) {
    fs.mkdirSync(path.dirname(path.resolve(kv.report)), { recursive: true });
    fs.writeFileSync(kv.report, JSON.stringify({
      generatedAt: new Date().toISOString(),
      applyOrder: flats.map((f) => f.name),
      perFile: srcCount,
      patternPerFile: patSrc,
      dictSize: dictCount,
      patterns: patCount,
      conflictCount: conflicts.length,
      conflicts: conflicts,
      badValues: bad,
    }, null, 1), 'utf8');
    L.push('[dict] 合并明细 -> ' + kv.report);
  }
  if (argv.includes('--json')) process.stdout.write(JSON.stringify(summary) + '\n');
  else console.log(L.join('\n'));
  if (bad.length) process.exit(1);
}

try { main(); } catch (e) { console.error('[dict-build] 失败: ' + (e && e.stack || e)); process.exit(1); }