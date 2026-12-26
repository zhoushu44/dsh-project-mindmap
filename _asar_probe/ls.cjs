const fs=require('fs');
const idx=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const pkgs=process.argv.slice(3);
for(const p of pkgs){
  const pref='/dsh/node_modules/@deepseek-ai/'+p+'/';
  const list=Object.keys(idx.files).filter(n=>n.startsWith(pref)).map(n=>n.slice(pref.length));
  console.log('=== '+p+' ('+list.length+') ===');
  console.log(list.join('\n'));
}
