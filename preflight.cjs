const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const root=__dirname;
const allowed=["CITATION.cff","LICENSE.md","LICENSES/CC-BY-4.0.txt","LICENSES/MIT.txt","METHODOLOGY.md","README.md","SKILL.md","cli.cjs","examples.json","lib/capex.cjs","lib/common.cjs","lib/electricity.cjs","lib/gpu.cjs","lib/opex.cjs","lib/power.cjs","lib/validate.cjs","output-schema.json","preflight.cjs","schema.json","tests.cjs"].sort();
function walk(dir,base='') {
  return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    const name=base+entry.name;
    if(entry.isSymbolicLink()) throw Error('symbolic link '+name);
    if(entry.isDirectory()) return walk(path.join(dir,entry.name),name+'/');
    if(!entry.isFile()) throw Error('unsupported file '+name);
    return [name];
  });
}
const actual=walk(root).filter(name=>name!=='MANIFEST.sha256').sort();
if(JSON.stringify(actual)!==JSON.stringify(allowed)) throw Error('Allowlist mismatch: '+actual.join(', '));
const manifest=allowed.map(name=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex')+'  '+name).join('\n')+'\n';
if(process.argv[2]==='--create') fs.writeFileSync(path.join(root,'MANIFEST.sha256'),manifest,{flag:'wx'});
else if(fs.readFileSync(path.join(root,'MANIFEST.sha256'),'utf8')!==manifest) throw Error('Manifest mismatch');
console.log('Verified '+allowed.length+' allowlisted files and integrity manifest.');
