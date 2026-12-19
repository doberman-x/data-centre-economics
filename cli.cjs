const fs=require('node:fs');
const {comparison}=require('./lib/common.cjs');
const gpu=require('./lib/gpu.cjs');
const {InputError,validate}=require('./lib/validate.cjs');
const calculators={power:require('./lib/power.cjs'),electricity:require('./lib/electricity.cjs'),opex:require('./lib/opex.cjs'),capex:require('./lib/capex.cjs'),gpu:gpu.gpu};
function run(tool,input) {
  if(!Object.hasOwn(calculators,tool)) throw new InputError('$.tool','unknown tool');
  const calculate=(value,path)=>{
    validate(tool,value,path);
    try { return calculators[tool](value); }
    catch(error) {
      if(error instanceof InputError) throw error;
      throw new InputError(path,error.message);
    }
  };
  if(Array.isArray(input)) {
    if(input.length!==2||tool==='electricity') throw new InputError('$','comparison requires two scenarios');
    const [left,right]=input.map((value,index)=>calculate(value,'$['+index+']'));
    return {left,right,comparison:tool==='gpu'?gpu.compare(left,right):tool==='capex'&&(!left.comparable||!right.comparable)?{status:'ineligible',delta:null}:comparison(left,right,{power:'cost',opex:'total',capex:'costPerMW'}[tool])};
  }
  return calculate(input,'$');
}
function csv(value) {
  function cell(input) {
    if(input===null) return '""';
    if(typeof input==='number') return String(input);
    let text=String(input);
    if(/^[\s\uFEFF]*[=+\-@]/.test(text)||/^[\t\r\n]/.test(text)) text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  }
  const rows=[['path','value']];
  function walk(item,key) {
    if(item!==null&&typeof item==='object') for(const [name,value] of Object.entries(item)) walk(value,key?key+'.'+name:name);
    else rows.push([key,item]);
  }
  walk(value,'');
  return rows.map(row=>row.map(cell).join(',')).join('\n')+'\n';
}
if(require.main===module) {
  try {
    const [tool,file,format='json']=process.argv.slice(2);
    if(!['json','csv'].includes(format)) throw new InputError('$.format','format must be json or csv');
    let input;
    try { input=JSON.parse(fs.readFileSync(file,'utf8')); }
    catch { throw new InputError('$','input file is unreadable or malformed JSON'); }
    const result=run(tool,input);
    process.stdout.write(format==='csv'?csv(result):JSON.stringify(result,null,2)+'\n');
  } catch(error) {
    console.error(JSON.stringify({error:{code:error.code||'INTERNAL_ERROR',path:error.path||'$',message:error instanceof InputError?error.message:'calculation failed'}}));
    process.exitCode=1;
  }
}
module.exports={run,csv};
