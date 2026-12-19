const {number,basis,finite,choice,assert}=require('./common.cjs');
function yearHours(year) {
  if(!Number.isInteger(year)||year<1900||year>2200) throw Error('calendarYear must be an integer from 1900 to 2200');
  return year%4===0&&(year%100!==0||year%400===0)?8784:8760;
}
function power(input) {
  const context={...basis(input),calendarYear:input.calendarYear};
  const maxHours=yearHours(input.calendarYear);
  const mode=choice(input.mode,['purchased','power','it'],'mode');
  let itMWh=null, facilityMWh=null, purchasedMWh;
  if(mode==='purchased') purchasedMWh=number(input.purchasedMWh,'purchasedMWh');
  else if(mode==='power') purchasedMWh=finite(number(input.purchasedMW,'purchasedMW')*number(input.hours,'hours',0,maxHours));
  else {
    itMWh=finite(number(input.itMW,'itMW')*number(input.hours,'hours',0,maxHours)*number(input.loadFraction,'loadFraction',0,1));
    facilityMWh=finite(itMWh*number(input.pue,'pue',1));
    purchasedMWh=finite(facilityMWh*number(input.purchasedFraction,'purchasedFraction',0,1));
  }
  const benchmark=input.benchmark??null;
  let rate;
  if(benchmark) {
    assert(benchmark.annualConfirmed===true,'benchmark requires confirmed annual purchased MWh');
    assert(purchasedMWh>=20000&&purchasedMWh<70000,'IE benchmark requires 20,000 to under 70,000 annual purchased MWh');
    assert(benchmark.country===benchmark.siteCountry,'benchmark country mismatch');
    assert(benchmark.tax===context.tax&&benchmark.currency===context.currency,'benchmark tax or currency mismatch');
    rate=finite(number(benchmark.ratePerKWh,'benchmark.ratePerKWh')*1000);
  } else rate=input.ratePerKWh===undefined?number(input.ratePerMWh,'ratePerMWh',-Number.MAX_SAFE_INTEGER):finite(number(input.ratePerKWh,'ratePerKWh',-Number.MAX_SAFE_INTEGER)*1000);
  return {basis:context,itMWh,facilityMWh,purchasedMWh,ratePerMWh:rate,benchmark,cost:finite(purchasedMWh*rate)};
}
module.exports=power;
module.exports.yearHours=yearHours;
