const fs=require('fs');
const a=process.argv[2];const fd=fs.openSync(a,'r');
const b=Buffer.alloc(120); fs.readSync(fd,b,0,120,6104420+5126912);
console.log(b.toString('utf8'));
