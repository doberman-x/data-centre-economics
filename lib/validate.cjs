const schema=require('../schema.json');
class InputError extends Error {
  constructor(path,message) {
    super(message);
    this.name='InputError';
    this.code='INVALID_INPUT';
    this.path=path;
  }
}
function fail(path,message) { throw new InputError(path,message); }
function object(value) { return value!==null&&typeof value==='object'&&!Array.isArray(value); }
function typeMatches(value,type) {
  switch(type) {
    case 'object': return object(value);
    case 'array': return Array.isArray(value);
    case 'null': return value===null;
    case 'number': return typeof value==='number'&&Number.isFinite(value);
    case 'integer': return Number.isSafeInteger(value);
    default: return typeof value===type;
  }
}
function matches(value,rule,path) {
  try { check(value,rule,path); return true; }
  catch(error) { if(error instanceof InputError) return false; throw error; }
}
function check(value,rule,path) {
  if(rule===false) fail(path,'field is not supported in this mode');
  if(rule===true) return;
  if(rule.$ref) {
    const key=rule.$ref.split('/').pop();
    check(value,schema.$defs[key],path);
  }
  if(rule.type&&!([rule.type].flat().some(type=>typeMatches(value,type)))) fail(path,'expected '+[rule.type].flat().join(' or '));
  if(rule.enum&&!rule.enum.includes(value)) fail(path,'unsupported value');
  if(Object.hasOwn(rule,'const')&&value!==rule.const) fail(path,'unexpected value');
  if(typeof value==='number') {
    if(!Number.isFinite(value)||Math.abs(value)>Number.MAX_SAFE_INTEGER) fail(path,'number outside supported range');
    if(rule.minimum!==undefined&&value<rule.minimum) fail(path,'below minimum');
    if(rule.maximum!==undefined&&value>rule.maximum) fail(path,'above maximum');
    if(rule.exclusiveMinimum!==undefined&&value<=rule.exclusiveMinimum) fail(path,'must exceed minimum');
  }
  if(typeof value==='string') {
    if(rule.minLength&&value.trim().length<rule.minLength) fail(path,'required text');
    if(rule.pattern&&!new RegExp(rule.pattern).test(value)) fail(path,'invalid format');
    if(rule.format==='date') {
      const date=new Date(value);
      if(!Number.isFinite(date.valueOf())||date.toISOString().slice(0,10)!==value) fail(path,'invalid calendar date');
    }
  }
  if(Array.isArray(value)) {
    if(rule.minItems!==undefined&&value.length<rule.minItems) fail(path,'too few items');
    if(rule.maxItems!==undefined&&value.length>rule.maxItems) fail(path,'too many items');
    if(rule.items) value.forEach((item,index)=>check(item,rule.items,path+'['+index+']'));
  }
  if(object(value)) {
    for(const key of rule.required||[]) if(!Object.hasOwn(value,key)) fail(path+'.'+key,'required field');
    for(const [key,item] of Object.entries(value)) {
      const child=path+'.'+key;
      if(rule.propertyNames) check(key,rule.propertyNames,child);
      if(rule.properties&&Object.hasOwn(rule.properties,key)) check(item,rule.properties[key],child);
      else if(rule.additionalProperties===false) fail(child,'unsupported field');
      else if(object(rule.additionalProperties)) check(item,rule.additionalProperties,child);
    }
  }
  if(rule.anyOf&&!rule.anyOf.some(variant=>matches(value,variant,path))) fail(path,'does not satisfy alternatives');
  for(const entry of rule.allOf||[]) check(value,entry,path);
  if(rule.if) {
    const branch=matches(value,rule.if,path)?rule.then:rule.else;
    if(branch!==undefined) check(value,branch,path);
  }
}
function validate(tool,input,path='$') {
  if(!Object.hasOwn(schema.$defs,tool)) fail(path,'unknown calculator');
  check(input,schema.$defs[tool],path);
}
module.exports={InputError,validate};
