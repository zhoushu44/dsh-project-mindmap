const fs=require('fs');
const idxPath=process.argv[2], archive=process.argv[3];
const idx=JSON.parse(fs.readFileSync(idxPath,'utf8'));
const fd=fs.openSync(archive,'r');
const base=Number(idx.baseOffset);
const kws=process.argv.slice(4);
const hits={};
for(const n of Object.keys(idx.files)){
  if(!n.startsWith('/dsh/node_modules/@deepseek-ai/')&&!n.startsWith('/dsh/src/')&&!n.startsWith('/dsh/lib/')) continue;
  if(!/\.(ts|tsx|js|md|json)$/.test(n)) continue;
  const f=idx.files[n];
  if(f.unpacked||!f.size||f.size>3_000_000) continue;
  let s;
  try{const buf=Buffer.alloc(f.size);fs.readSync(fd,buf,0,f.size,base+Number(f.offset));s=buf.toString('utf8');}catch(e){continue;}
  const lines=s.split('\n');
  for(let i=0;i<lines.length;i++){
    for(const kw of kws){
      if(lines[i].includes(kw)){
        (hits[kw]=hits[kw]||[]).push(n+':'+(i+1)+': '+lines[i].trim().slice(0,160));
      }
    }
  }
}
for(const kw of kws){console.log('##### '+kw+' ('+(hits[kw]||[]).length+')');console.log((hits[kw]||[]).slice(0,40).join('\n'));}
