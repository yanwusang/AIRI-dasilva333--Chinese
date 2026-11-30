const fs = require("fs");
const path = require("path");
const asarPath = process.argv[2];
const rel = process.argv[3];
const outPath = process.argv[4];

function readHeader(p) {
  const fd = fs.openSync(p, "r");
  const pre = Buffer.alloc(16);
  fs.readSync(fd, pre, 0, 16, 0);
  const headerSize = pre.readUInt32LE(4);
  const buf = Buffer.alloc(Math.max(16, 8 + headerSize));
  fs.readSync(fd, buf, 0, buf.length, 0);
  const start = buf[16] === 0x7b ? 16 : buf.indexOf(0x7b, 8);
  const jsonLen = pre.readUInt32LE(12);
  const txt = buf.slice(start, start + jsonLen).toString("utf8");
  const idx = JSON.parse(txt.slice(0, txt.lastIndexOf("}") + 1));
  return { fd, idx, dataStart: 8 + headerSize };
}

function find(node, parts, depth) {
  if (depth >= parts.length) return node;
  const kids = node.files;
  if (!kids) return null;
  const nxt = kids[parts[depth]];
  if (!nxt) return null;
  return find(nxt, parts, depth + 1);
}

const h = readHeader(asarPath);
const parts = rel.split("/");
const node = find(h.idx, parts, 0);
if (!node) { console.log("NOT FOUND: " + rel); process.exit(1); }
const off = Number(node.offset);
const size = Number(node.size);
const buf = Buffer.alloc(size);
fs.readSync(h.fd, buf, 0, size, h.dataStart + off);
fs.writeFileSync(outPath, buf);
console.log("extracted " + rel + "  size=" + size + "  -> " + outPath);
fs.closeSync(h.fd);