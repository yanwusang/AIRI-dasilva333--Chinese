#!/usr/bin/env node
/*
 * inject-dict.js —— 把 dict-build.js 产出的运行时脚本注入打包产物
 *
 * 用法：
 *   node patch/inject-dict.js --template <zh-runtime.js> --bundle <main-XXXX.js> --out <新文件>
 *   node patch/inject-dict.js --template <zh-runtime.js> --html <index.html> --out <新文件>
 *
 * --bundle：把模板里的 var DICT = __DICT_JSON__; 换成真实词典表，整段脚本
 *           以 IIFE 形式追加到 bundle 末尾（bundle 里本来没有 DICT 时）。
 * --html  ：在 </head> 前插入 <script> 指向 bundle 同目录的 zh-runtime.js。
 */
'use strict';
const fs = require('fs');

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
}

const tpl = arg('template');
const out = arg('out');
if (!tpl || !out) {
  console.error('用法: node patch/inject-dict.js --template <zh-runtime.js> (--bundle <js> | --html <html>) --out <文件>');
  process.exit(1);
}
const tplText = fs.readFileSync(tpl, 'utf8');

const bundle = arg('bundle');
const html = arg('html');

if (html) {
  const src = fs.readFileSync(html, 'utf8');
  if (src.includes('zh-runtime.js')) {
    fs.writeFileSync(out, src, 'utf8');
    console.log(JSON.stringify({ mode: 'html', changed: false, note: '已含 zh-runtime.js，跳过' }));
    process.exit(0);
  }
  const tag = '<script src="./zh-runtime.js"></script>';
  const idx = src.lastIndexOf('</head>');
  const next = idx >= 0 ? src.slice(0, idx) + tag + '\n' + src.slice(idx) : src + '\n' + tag;
  fs.writeFileSync(out, next, 'utf8');
  console.log(JSON.stringify({ mode: 'html', changed: true, insertedAt: idx }));
  process.exit(0);
}

if (bundle) {
  const src = fs.readFileSync(bundle, 'utf8');
  if (src.includes('__AIRI_ZH_RUNTIME__')) {
    fs.writeFileSync(out, src, 'utf8');
    console.log(JSON.stringify({ mode: 'bundle', changed: false, note: '已含运行时词典，跳过' }));
    process.exit(0);
  }
  // dict-build.js --script-out 产出的是「已填好词典」的最终脚本；
  // 若拿到的是未渲染模板（仍含 __DICT_JSON__），这里补一个空表以免语法错误。
  const body = tplText.includes('__DICT_JSON__') ? tplText.replace('__DICT_JSON__', '{}') : tplText;
  fs.writeFileSync(out, src + '\n;' + body + '\n', 'utf8');
  console.log(JSON.stringify({ mode: 'bundle', changed: true, appendedBytes: body.length }));
  process.exit(0);
}

console.error('必须指定 --bundle 或 --html');
process.exit(1);