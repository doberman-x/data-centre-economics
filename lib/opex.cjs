const {number,basis,finite,assert,same}=require('./common.cjs');
const power=require('./power.cjs');
function opex(input) {
  power.yearHours(input.calendarYear);
  const electricity=power(input.power);
  const context={...basis(input),calendarYear:input.calendarYear};
  assert(same(context,electricity.basis),'electricity basis mismatch');
  const extra=input.electricityExtra??null;
  if(extra) {
    assert(extra.confirmedOutsideRate===true,'additional charges must be confirmed outside the rate');
    number(extra.amount,'electricityExtra.amount');
  }
  const categories={electricity:finite(electricity.cost+(extra?.amount??0))};
  const names=['nonElectricCooling','water','maintenance','staffing','network','other'];
  for(const name of names) {
    assert(Object.hasOwn(input.categories,name),'missing category '+name);
    categories[name]=input.categories[name]===null?null:number(input.categories[name],name);
  }
  assert(input.includedIn&&typeof input.includedIn==='object'&&!Array.isArray(input.includedIn),'includedIn ledger required');
  const includedIn={};
  for(const [name,target] of Object.entries(input.includedIn).sort()) {
    assert(names.includes(name)&&Object.hasOwn(categories,target)&&name!==target,'invalid bundled category');
    assert(categories[name]===0,'bundled category must have zero separate cost');
    assert(!Object.hasOwn(input.includedIn,target),'bundle chains and cycles are unsupported');
    includedIn[name]=target;
  }
  const complete=input.coverageConfirmed===true&&Object.values(categories).every(value=>value!==null);
  const knownSubtotal=finite(Object.values(categories).filter(value=>value!==null).reduce((a,b)=>a+b,0));
  return {basis:context,electricity,electricityExtra:extra,categories,includedIn,coverageConfirmed:input.coverageConfirmed,knownSubtotal,total:complete?knownSubtotal:null};
}
module.exports=opex;
