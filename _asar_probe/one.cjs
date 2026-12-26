const fs=require('fs');
const idxPath=process.argv[2], archive=process.argv[3];
const idx=JSON.parse(fs.readFileSync(idxPath,'utf8'));
const fd=fs.openSync(archive,'r');
const base=Number(idx.baseOffset);
const f=idx.files['/dsh/node_modules/@deepseek-ai/dsh-llm/src/types.ts'];
console.log('llm types exists?', !!f);
if(f&&!f.unpacked){const buf=Buffer.alloc(f.size);fs.readSync(fd,buf,0,f.size,base+Number(f.offset));fs.writeFileSync(process.argv[4],buf);console.log('wrote');}
