#!/usr/bin/env node
/*
 * main-literal-replace.js — 通道二：主进程「字面量边界」精确替换
 *
 * 为什么不能裸 indexOf 子串替换：
 *   `Generation failed` 作为字面量只出现 2 次，裸子串却 16 次（还嵌在更长句子里和 locale 数据里）；
 *   `Companion Wizard` 字面量 1 次、裸子串 28 次。按子串替换会改坏更长的句子。
 *
 * 做法（只认「引号包裹的完整字面量」）：
 *   1) 线性扫描目标文件，把每个字符串字面量（"..." / '...' / `...`）的【源码区间 + 解码值】建索引
 *      - 普通字符串：解码后按值精确匹配 record.match
 *      - 模板字面量：把每个 ${...} 换成 U+0001 得 skeleton，按 skeleton 匹配
 *   2) 每条 record 必须找到 出现次数 == countInFile 的候选，否则报问题、不替换（不猜）
 *   3) 只替换命中区间，其余字节不动；从后往前替换避免偏移错乱
 *   4) 硬校验：字节增量 == Σ(新-旧)
 *
 * manifest（ui 权威版 work/ui/manifest-ui.json）：
 *   { meta, entries:[{file, match, replace, countInFile, occurrenceIndex, region, action, templateLiteral, note}] }
 *   只处理 action === "replace"；templateLiteral=true 时 match/replace 用 U+0001 作 ${...} 占位。
 *
 * 用法：
 *   node tools/main-literal-replace.js --manifest work/ui/manifest-ui.json \
 *     --file <输入 js> --file-key main/index.mjs --out <输出 js> \
 *     [--list <替换清单>] [--log L] [--json]
 */
'use strict';
const fs = require('fs');
const path = require('path');

const U1 = '\u0001';

function unescapeJs(raw) {
  try { return JSON.parse('"' + raw + '"') } catch (e) { /* 手写解码 */ }
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c !== '\\') { out += c; continue }
    const n = raw[++i];
    if (n === undefined) { out += '\\'; break }
    switch (n) {
      case 'n': out += '\n'; break;
      case 'r': out += '\r'; break;
      case 't': out += '\t'; break;
      case 'b': out += '\b'; break;
      case 'f': out += '\f'; break;
      case 'v': out += '\v'; break;
      case '0': out += '\0'; break;
      case 'u': {
        const hex = raw.slice(i + 1, i + 5);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) { out += String.fromCharCode(parseInt(hex, 16)); i += 4 } else out += 'u';
        break;
      }
      case 'x': {
        const hex = raw.slice(i + 1, i + 3);
        if (/^[0-9a-fA-F]{2}$/.test(hex)) { out += String.fromCharCode(parseInt(hex, 16)); i += 2 } else out += 'x';
        break;
      }
      default: out += n;
    }
  }
  return out;
}

function indexLiterals(src) {
  const plain = new Map();
  const tpl = new Map();
  const n = src.length;
  let i = 0;
  const push = (map, key, item) => { if (!map.has(key)) map.set(key, []); map.get(key).push(item) };

  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue }
    if (c === '/' && src[i + 1] === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++; i += 2; continue }
    if (c === '"' || c === "'") {
      const q = c, start = i;
      i++;
      const rawStart = i;
      while (i < n) {
        if (src[i] === '\\') { i += 2; continue }
        if (src[i] === q) break;
        if (src[i] === '\n') break;
        i++;
      }
      const rawStr = src.slice(rawStart, i);
      const end = i;
      i++;
      push(plain, unescapeJs(rawStr), { s: start, e: end });
      continue;
    }
    if (c === '`') {
      const start = i;
      i++;
      const exprs = [];
      let skeleton = '';
      let segStart = i;
      while (i < n) {
        if (src[i] === '\\') { i += 2; continue }
        if (src[i] === '$' && src[i + 1] === '{') {
          skeleton += unescapeJs(src.slice(segStart, i));
          let depth = 1, j = i + 2;
          while (j < n && depth > 0) {
            if (src[j] === '{') depth++;
            else if (src[j] === '}') { depth--; if (depth === 0) break }
            j++;
          }
          exprs.push(src.slice(i, j + 1));
          skeleton += U1;
          i = j + 1;
          segStart = i;
          continue;
        }
        if (src[i] === '`') break;
        i++;
      }
      skeleton += unescapeJs(src.slice(segStart, i));
      const end = i;
      i++;
      push(tpl, skeleton, { s: start, e: end, exprs: exprs });
      // 无插值的反引号字面量（`Invalid input`）在语义上就是普通字符串字面量，
      // manifest 的 countInFile 会把它算进去，所以这里同时登记进 plain 表。
      if (exprs.length === 0) push(plain, skeleton, { s: start, e: end });
      continue;
    }
    i++;
  }
  return { plain, tpl };
}

function quoteFor(v) { return JSON.stringify(v) }

function fillTemplate(value, exprs) {
  let k = 0, out = '';
  for (let i = 0; i < value.length; i++) {
    if (value[i] === U1) {
      if (k >= exprs.length) throw new Error('占位符多于模板插值');
      out += exprs[k++];
    } else out += value[i];
  }
  if (k !== exprs.length) throw new Error('占位符 ' + k + ' 与模板插值 ' + exprs.length + ' 不匹配');
  return '`' + out.replace(/`/g, '\\`').replace(/\$\{/g, '\\${') + '`';
}

function main() {
  const argv = process.argv.slice(2);
  const kv = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq > 0) kv[a.slice(2, eq)] = a.slice(eq + 1);
    else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) kv[a.slice(2)] = argv[++i];
    else kv[a.slice(2)] = '';
  }
  const manifestPath = kv.manifest, file = kv.file, out = kv.out;
  const fileKey = kv['file-key'] || 'main/index.mjs';
  if (!manifestPath || !file || !out) {
    console.error('usage: node tools/main-literal-replace.js --manifest M --file F --out O [--file-key k] [--list L] [--log G] [--json]');
    process.exit(2);
  }

  const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const all = Array.isArray(raw) ? raw : (raw.entries || raw.items || []);
  const inFile = all.filter((e) => e.file === fileKey);
  const toReplace = inFile.filter((e) => (e.action ? e.action === 'replace' : true));
  const skipped = inFile.filter((e) => e.action === 'skip');

  const L = [];
  const t0 = Date.now();
  L.push('[lit] manifest=' + manifestPath + ' 总记录=' + all.length + ' 本文件=' + inFile.length + ' 待替换=' + toReplace.length + ' skip=' + skipped.length);

  let s = fs.readFileSync(file, 'utf8');
  const bytes0 = Buffer.byteLength(s);
  const idx = indexLiterals(s);
  let plainTotal = 0, tplTotal = 0;
  idx.plain.forEach((v) => { plainTotal += v.length });
  idx.tpl.forEach((v) => { tplTotal += v.length });
  L.push('[lit] 索引：字符串字面量 ' + plainTotal + ' 个（唯一 ' + idx.plain.size + '），模板字面量 ' + tplTotal + ' 个（唯一 ' + idx.tpl.size + '）');

  const problems = [];
  const edits = [];
  const recDelta = new Map();   // match -> {delta, how, hits}
  let expectDelta = 0;

  // manifest 里同一条原文可能出现多条记录（不同 region/来源），按 match+templateLiteral 去重，
  // 否则同一区间会被替换多次，偏移与增量都会错。
  const seenRec = new Set();
  const uniqReplace = [];
  for (const rec of toReplace) {
    const k = rec.match + '\u0000' + (rec.templateLiteral ? 'T' : 'P');
    if (seenRec.has(k)) continue;
    seenRec.add(k);
    uniqReplace.push(rec);
  }
  L.push('[lit] 去重后待替换 record=' + uniqReplace.length + '（原 ' + toReplace.length + '）');

  for (const rec of uniqReplace) {
    const want = rec.countInFile;
    let hit = null, how = null;

    if (!rec.templateLiteral) {
      const list = idx.plain.get(rec.match);
      if (list && list.length === want) { hit = list; how = 'literal' }
      else problems.push({ match: String(rec.match).slice(0, 45), why: '字面量计数不符或找不到', declared: want, found: list ? list.length : 0 });
    } else {
      const list = idx.tpl.get(rec.match);
      if (list && list.length === want) { hit = list; how = 'template' }
      else problems.push({ match: String(rec.match).slice(0, 45), why: '模板 skeleton 计数不符或找不到', declared: want, found: list ? list.length : 0 });
    }
    if (!hit) continue;

    for (const it of hit) {
      let dst;
      try { dst = how === 'template' ? fillTemplate(rec.replace, it.exprs) : quoteFor(rec.replace) } catch (e) {
        problems.push({ match: String(rec.match).slice(0, 40), why: String(e.message) });
        continue;
      }
      edits.push({ s: it.s, e: it.e, dst: dst, label: String(rec.match).slice(0, 36), how });
      const dd = Buffer.byteLength(dst) - Buffer.byteLength(s.slice(it.s, it.e + 1));
      expectDelta += dd;
      const prev = recDelta.get(rec.match) || { delta: 0, how: how, hits: 0 };
      recDelta.set(rec.match, { delta: prev.delta + dd, how: how, hits: prev.hits + 1 });
    }
  }

  edits.sort((a, b) => b.s - a.s);
  let applied = 0;
  for (const ed of edits) { s = s.slice(0, ed.s) + ed.dst + s.slice(ed.e + 1); applied++ }

  const bytes1 = Buffer.byteLength(s);
  const realDelta = bytes1 - bytes0;

  L.push('[lit] 应用替换=' + applied + '（record ' + (toReplace.length - problems.length) + ' 条）出错=' + problems.length);
  problems.slice(0, 12).forEach((p) => L.push('    PROBLEM ' + JSON.stringify(p)));
  L.push('[lit] 硬校验 字节增量: 实际=' + realDelta + ' 期望=' + expectDelta + ' 相等=' + (realDelta === expectDelta));

  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, s, 'utf8');
  L.push('[lit] 输出 ' + out + ' 原 ' + bytes0 + ' / 新 ' + bytes1 + ' / 差 ' + (realDelta >= 0 ? '+' : '') + realDelta);

  if (kv.list) {
    const list = toReplace.map((e) => {
      const d = recDelta.get(e.match);
      return {
        match: e.match, replace: e.replace, countInFile: e.countInFile,
        occurrenceIndex: e.occurrenceIndex === undefined ? null : e.occurrenceIndex,
        file: e.file, region: e.region, action: e.action, templateLiteral: !!e.templateLiteral,
        applied: !!d, hits: d ? d.hits : 0, how: d ? d.how : null, bytesDelta: d ? d.delta : 0,
        oldBytes: Buffer.byteLength(e.match), newBytes: Buffer.byteLength(e.replace),
      };
    });
    fs.mkdirSync(path.dirname(path.resolve(kv.list)), { recursive: true });
    fs.writeFileSync(kv.list, JSON.stringify(list, null, 1), 'utf8');
    L.push('[lit] 替换清单 -> ' + kv.list + ' 条目=' + list.length);
  }
  L.push('[lit] elapsed_ms=' + (Date.now() - t0));

  if (kv.log) {
    fs.mkdirSync(path.dirname(path.resolve(kv.log)), { recursive: true });
    fs.appendFileSync(kv.log, L.join('\n') + '\n', 'utf8');
  }
  const summary = { fileKey, records: inFile.length, replace: toReplace.length, skipped: skipped.length, applied, problems: problems.length, bytesDeltaReal: realDelta, bytesDeltaExpect: expectDelta, deltaMatch: realDelta === expectDelta };
  if (argv.includes('--json')) process.stdout.write(JSON.stringify(summary) + '\n');
  else console.log(L.join('\n'));
  if (problems.length || realDelta !== expectDelta) process.exit(1);
}

try { main(); } catch (e) { console.error('[lit] 失败: ' + (e && e.stack || e)); process.exit(1); }