const fs = require('fs');
const path = require('path');
const archive = process.argv[2];
const fd = fs.openSync(archive, 'r');
const sz = Buffer.alloc(8);
fs.readSync(fd, sz, 0, 8, 0);
const headerBufLen = sz.readUInt32LE(4);
const hb = Buffer.alloc(headerBufLen);
fs.readSync(fd, hb, 0, headerBufLen, 8);
const strLen = hb.readUInt32LE(4);
const json = hb.toString('utf8', 8, 8 + strLen);
const header = JSON.parse(json);
const baseOffset = 8 + headerBufLen;
const files = {};
function walk(node, prefix){
  for (const k of Object.keys(node.files)) {
    const child = node.files[k];
    const p = prefix + '/' + k;
    if (child.files) walk(child, p);
    else files[p] = child;
  }
}
walk(header, '');
globalThis.__ASAR = { fd, baseOffset, files };
const out = { count: Object.keys(files).length, sample: Object.keys(files).slice(0,5) };
fs.writeFileSync(process.argv[3], JSON.stringify({baseOffset, files: Object.fromEntries(Object.entries(files))}, null, 0));
console.log(JSON.stringify(out));
