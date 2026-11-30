#!/usr/bin/env node
/*
 * asar-pack.js — 用「基线 asar + 原始 header 形状」重建 app.asar，支持只替换指定路径的文件
 *
 * 设计要点
 *  - 文件顺序、header 形状一律取自基线 asar 的 header（顺序变了偏移就全变）；
 *  - 未替换的文件直接从基线 asar 按原 offset/size 复制字节，不经过解包目录，
 *    保证未改动文件零风险；
 *  - unpacked 项保持 unpacked 标记，不进数据区（原件数据区是紧密排列无填充；
 *    实测 dataStart + 非 unpacked 字节和 == 文件总长）；
 *  - integrity（SHA256 / blockSize 4194304 / blocks 每 4MB 一块）按实际内容重算，
 *    不照抄原值；
 *  - header 的 pickle 封装按实测布局写：
 *      u32@0  = 4
 *      u32@4  = headerBufLen = 8 + jsonLen + pad
 *      u32@8  = payloadLen   = 4 + jsonLen + pad
 *      u32@12 = jsonLen
 *      @16..  = JSON（utf8，末尾补 0 到 4 字节对齐）
 *    数据区起点 = 8 + headerBufLen
 *
 * 用法
 *   node tools/asar-pack.js --asar <基线.asar> --out <输出.asar>
 *        [--replace <相对路径>=<新文件>] ...   # 只替换这几个文件的字节
 *        [--replace-map '<json>']              # {"相对路径":"新文件", ...}
 *        [--log <日志文件>] [--json]
 *
 * 编程接口
 *   const { pack } = require('./tools/asar-pack');
 *   pack({ asar, out, replace: { 'out/bundle/main/index.mjs': Buffer }, log })
 *     -> { out, files, dataBytes, dataStart, headerSize, jsonLen, pad, outSize, elapsedMs, replaced }
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const BLOCK = 4194304;

function readHeader(asarPath) {
  const fd = fs.openSync(asarPath, 'r');
  const pre = Buffer.alloc(16);
  fs.readSync(fd, pre, 0, 16, 0);
  const headerSize = pre.readUInt32LE(4);
  const jsonLen = pre.readUInt32LE(12);
  const buf = Buffer.alloc(8 + headerSize);
  fs.readSync(fd, buf, 0, buf.length, 0);
  const start = buf[16] === 0x7b ? 16 : buf.indexOf(0x7b, 8);
  const idx = JSON.parse(buf.slice(start, start + jsonLen).toString('utf8'));
  const fileSize = fs.fstatSync(fd).size;
  return { fd, idx, headerSize, jsonLen, dataStart: 8 + headerSize, fileSize };
}

function integrityOf(buf) {
  const blocks = [];
  for (let i = 0; i < buf.length; i += BLOCK) {
    blocks.push(crypto.createHash('sha256').update(buf.slice(i, Math.min(i + BLOCK, buf.length))).digest('hex'));
  }
  const hash = crypto.createHash('sha256').update(buf).digest('hex');
  if (blocks.length === 0) blocks.push(hash);
  return { algorithm: 'SHA256', hash, blockSize: BLOCK, blocks };
}

function integrityOfAsarRange(fd, dataStart, offset, size, scratch) {
  const blocks = [];
  const h = crypto.createHash('sha256');
  let pos = dataStart + offset, left = size;
  while (left > 0) {
    const take = Math.min(BLOCK, left);
    fs.readSync(fd, scratch, 0, take, pos);
    const b = scratch.slice(0, take);
    h.update(b);
    blocks.push(crypto.createHash('sha256').update(b).digest('hex'));
    pos += take; left -= take;
  }
  const hash = h.digest('hex');
  if (blocks.length === 0) blocks.push(hash);
  return { algorithm: 'SHA256', hash, blockSize: BLOCK, blocks };
}

function setOffset(entry, value) {
  entry.offset = typeof entry.offset === 'string' ? String(value) : value;
}

function pack({ asar, out, replace, log }) {
  const t0 = Date.now();
  const lines = [];
  const say = (s) => { lines.push(s); console.log(s); };

  const src = readHeader(asar);
  say('[pack] base=' + asar);
  say('[pack] base fileSize=' + src.fileSize + ' headerSize=' + src.headerSize + ' jsonLen=' + src.jsonLen + ' dataStart=' + src.dataStart);
  say('[pack] out=' + out);

  // 替换清单：值可以是 Buffer 或文件路径
  const repl = {};
  for (const p of Object.keys(replace || {})) {
    const v = replace[p];
    repl[p] = Buffer.isBuffer(v) ? v : fs.readFileSync(v);
  }

  // header 顶层键按原顺序保留
  const header = {};
  Object.keys(src.idx).forEach((k) => { header[k] = src.idx[k]; });

  const scratch = Buffer.allocUnsafe(BLOCK);
  const chunks = [];
  const replaced = [];
  const seen = new Set();
  let offset = 0, files = 0, unpackedFiles = 0;

  (function visit(node, prefix) {
    for (const name of Object.keys(node.files)) {
      const e = node.files[name];
      const rel = prefix ? prefix + '/' + name : name;
      if (e.files) { visit(e, rel); continue; }
      if (e.unpacked) { unpackedFiles++; continue; }

      const origOffset = Number(e.offset);
      if (Object.prototype.hasOwnProperty.call(repl, rel)) {
        const buf = repl[rel];
        seen.add(rel);
        replaced.push({ path: rel, oldSize: Number(e.size) || 0, newSize: buf.length });
        e.size = buf.length;
        setOffset(e, offset);
        e.integrity = integrityOf(buf);
        chunks.push({ kind: 'buf', buf });
        offset += buf.length;
      } else {
        const size = Number(e.size) || 0;
        setOffset(e, offset);
        e.integrity = integrityOfAsarRange(src.fd, src.dataStart, origOffset, size, scratch);
        chunks.push({ kind: 'copy', from: src.dataStart + origOffset, size });
        offset += size;
      }
      files++;
    }
  })(src.idx, '');

  const missing = Object.keys(repl).filter((p) => !seen.has(p));
  if (missing.length) throw new Error('替换清单里这些路径在 asar 中不存在或为 unpacked: ' + missing.join(', '));

  const json = Buffer.from(JSON.stringify(header), 'utf8');
  const jsonLen = json.length;
  // 布局（与原文件实测一致）：
  //   @0  u32 = 4
  //   @4  u32 = headerBufLen
  //   @8  u32 = payloadLen = headerBufLen - 4
  //   @12 u32 = jsonLen
  //   @16..   = JSON + 补 0 直到数据区起点
  // 原文件：headerBufLen=8888320, payloadLen=8888316, jsonLen=8888310,
  //        JSON 结束于 8888326，再补 2 字节 0 到 dataStart=8888328。
  const padLen = (4 - (jsonLen % 4)) % 4;          // JSON 之后的 0 填充（相对 @12 长度前缀区已 4 对齐）
  const headerBufLen = 8 + jsonLen + padLen;
  const payloadLen = headerBufLen - 4;
  const dataStart = 8 + headerBufLen;

  const head = Buffer.alloc(8);
  head.writeUInt32LE(4, 0);
  head.writeUInt32LE(headerBufLen, 4);
  const inner = Buffer.alloc(headerBufLen);
  inner.writeUInt32LE(payloadLen, 0);
  inner.writeUInt32LE(jsonLen, 4);
  json.copy(inner, 8);

  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  const dst = fs.openSync(out, 'w');
  try {
    fs.writeSync(dst, head, 0, 8);
    fs.writeSync(dst, inner, 0, inner.length);
    const copyBuf = Buffer.allocUnsafe(8 * 1024 * 1024);
    for (const c of chunks) {
      if (c.kind === 'buf') { fs.writeSync(dst, c.buf, 0, c.buf.length); continue; }
      let left = c.size, pos = c.from;
      while (left > 0) {
        const take = Math.min(copyBuf.length, left);
        fs.readSync(src.fd, copyBuf, 0, take, pos);
        fs.writeSync(dst, copyBuf, 0, take);
        pos += take; left -= take;
      }
    }
  } finally {
    fs.closeSync(dst);
    fs.closeSync(src.fd);
  }

  const ms = Date.now() - t0;
  const outSize = fs.statSync(out).size;
  say('[pack] files=' + files + ' unpacked=' + unpackedFiles + ' dataBytes=' + offset + ' dataStart=' + dataStart);
  say('[pack] headerBufLen=' + headerBufLen + ' jsonLen=' + jsonLen + ' padLen=' + padLen);
  say('[pack] outSize=' + outSize + ' expected=' + (dataStart + offset) + ' match=' + (outSize === dataStart + offset));
  say('[pack] replaced=' + replaced.length + (replaced.length ? ' ' + JSON.stringify(replaced) : ''));
  say('[pack] elapsed_ms=' + ms);

  if (log) {
    fs.mkdirSync(path.dirname(path.resolve(log)), { recursive: true });
    fs.appendFileSync(log, lines.join('\n') + '\n', 'utf8');
  }

  return { out, files, unpackedFiles, dataBytes: offset, dataStart, headerSize: headerBufLen, jsonLen, pad: padLen, outSize, elapsedMs: ms, replaced };
}

module.exports = { pack };

if (require.main === module) {
  const argv = process.argv.slice(2);
  const kv = {};
  const flags = new Set();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq > 0) {
      const k = a.slice(2, eq), v = a.slice(eq + 1);
      // --replace 可重复：用 \u0000 累积，否则后一条会覆盖前一条
      if (k === 'replace') kv.replace = (kv.replace ? kv.replace + '\u0000' : '') + v;
      else kv[k] = v;
    }
    else if (a === '--replace') { // 允许 --replace 路径=文件 空格分隔
      kv['replace'] = (kv['replace'] ? kv['replace'] + '\u0000' : '') + (argv[++i] || '');
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) { kv[a.slice(2)] = argv[++i]; }
    else { flags.add(a.slice(2)); }
  }
  const opt = (n) => kv[n];
  try {
    const asar = opt('asar'), out = opt('out');
    if (!asar || !out) {
      console.error('usage: node tools/asar-pack.js --asar <base.asar> --out <out.asar> [--replace path=file]... [--replace-map json] [--log f] [--json]');
      process.exit(2);
    }
    const replace = {};
    if (opt('replace')) {
      opt('replace').split('\u0000').forEach((v) => {
        const eq = v.indexOf('=');
        if (eq < 0) throw new Error('--replace 需要 路径=文件: ' + v);
        replace[v.slice(0, eq)] = v.slice(eq + 1);
      });
    }
    const mapJson = opt('replace-map');
    if (mapJson) Object.assign(replace, JSON.parse(mapJson));
    const res = pack({ asar, out, replace, log: opt('log') });
    if (flags.has('json')) process.stdout.write(JSON.stringify(res) + '\n');
  } catch (e) {
    console.error('[asar-pack] 失败: ' + (e && e.stack || e));
    process.exit(1);
  }
}