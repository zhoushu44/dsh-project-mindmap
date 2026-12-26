const fs=require('fs');
const idx=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const names=Object.keys(idx.files);
const kws=["approval","permission","tool","confirm","hook"];
const hits=names.filter(n=>/@deepseek-ai\/[^/]+/.test(n)).map(n=>n.match(/@deepseek-ai\/([^/]+)/)[1]);
const uniq=[...new Set(hits)].sort();
console.log(JSON.stringify(uniq,null,0));
