#!/usr/bin/env node
// 打印 manifest 里出现过的所有 file（去重、排序），一行一个。
const fs = require('fs');
const p = process.argv[2] || 'patch/manifest-ui.json';
const j = JSON.parse(fs.readFileSync(p, 'utf8'));
const rels = [...new Set((j.entries || []).map((x) => x.file).filter(Boolean))].sort();
for (const r of rels) console.log(r);