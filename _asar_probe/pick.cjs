const fs=require('fs'),path=require('path');
const idxPath=process.argv[2], archive=process.argv[3], outRoot=process.argv[4];
const idx=JSON.parse(fs.readFileSync(idxPath,'utf8'));
const fd=fs.openSync(archive,'r');
const base=Number(idx.baseOffset);
const wanted=process.argv.slice(5);
for(const n of wanted){
  const f=idx.files[n];
  if(!f){console.log('MISSING '+n);continue;}
  if(f.unpacked){console.log('UNPACKED '+n);continue;}
  const buf=Buffer.alloc(f.size);fs.readSync(fd,buf,0,f.size,base+Number(f.offset));
  const dest=path.join(outRoot,n.replace(/^\/dsh\//,''));
  fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,buf);
  console.log('ok '+n+' '+f.size);
}
