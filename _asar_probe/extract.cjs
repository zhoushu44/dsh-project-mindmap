const fs=require('fs'),path=require('path');
const idxPath=process.argv[2], archive=process.argv[3], outRoot=process.argv[4];
const idx=JSON.parse(fs.readFileSync(idxPath,'utf8'));
const fd=fs.openSync(archive,'r');
const base=Number(idx.baseOffset);
const pkgs=process.argv.slice(5);
for(const p of pkgs){
  const pref='/dsh/node_modules/@deepseek-ai/'+p+'/';
  for(const n of Object.keys(idx.files)){
    if(!n.startsWith(pref)) continue;
    const node=idx.files[n];
    if(node.unpacked) continue;
    const pos=base+Number(node.offset);
    const buf=Buffer.alloc(node.size);
    fs.readSync(fd,buf,0,node.size,pos);
    const rel=n.slice(pref.length);
    const dest=path.join(outRoot,p,rel);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.writeFileSync(dest,buf);
  }
}
console.log('done');
