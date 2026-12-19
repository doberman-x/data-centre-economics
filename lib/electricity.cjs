const {assert,number,string,choice,finite}=require('./common.cjs');
function electricity(input) {
  const {profile,observations}=input;
  const allowedBands=customer=>choice(customer,['household','non-household'],'customer')==='household'?['ALL','DA','DB','DC','DD','DE']:['ALL','IA','IB','IC','ID','IE','IF','IG'];
  const customer=choice(profile.customer,['household','non-household'],'customer');
  const band=choice(profile.band,allowedBands(customer),'band');
  const tax=choice(profile.tax,['excluding-all','excluding-recoverable','including-all'],'tax');
  assert(/^[A-Z]{3}$/.test(string(profile.currency,'currency')),'invalid currency');
  assert(/^\d{4}-S[12]$/.test(profile.period),'invalid semester');
  assert(Array.isArray(observations),'observations must be array');
  const keys=new Set();
  const comparable=row=>row&&['observed','provisional'].includes(row.status);
  const rows=observations.map(row=>{
    string(row.country,'country'); string(row.source,'source');
    assert(/^\d{4}-S[12]$/.test(row.period),'invalid semester');
    choice(row.band,allowedBands(row.customer),'observation band');
    const key=JSON.stringify([row.customer,row.country,row.period,row.band,row.tax,row.currency]);
    assert(!keys.has(key),'duplicate observation'); keys.add(key);
    choice(row.status,['observed','provisional','missing','confidential','other','break','rounded-zero'],'status');
    const value=['observed','provisional','break'].includes(row.status)?number(row.pricePerKWh,'pricePerKWh'):null;
    if(row.status==='rounded-zero') assert(row.pricePerKWh===0||row.pricePerKWh===null,'rounded-zero must be zero or null');
    if(['missing','confidential','other'].includes(row.status)) assert(row.pricePerKWh===null,'unavailable observation must be null');
    return {...row,pricePerKWh:value};
  }).filter(row=>row.customer===customer&&row.band===band&&row.tax===tax&&row.currency===profile.currency).map(({country,period,pricePerKWh,status,source})=>({country,period,pricePerKWh,status,source})).sort((a,b)=>a.country.localeCompare(b.country,'en')||a.period.localeCompare(b.period,'en'));
  const previous=String(Number(profile.period.slice(0,4))-1).padStart(4,'0')+profile.period.slice(4);
  const current=rows.filter(row=>row.period===profile.period).map(row=>{
    const prior=rows.find(item=>item.country===row.country&&item.period===previous);
    const crossesBreak=rows.some(item=>item.country===row.country&&item.period>=previous&&item.period<=row.period&&item.status==='break');
    const reason=crossesBreak?'series-break':!comparable(row)?'current-unavailable':!comparable(prior)?'prior-unavailable':prior.pricePerKWh===0?'zero-prior':null;
    return {...row,priorPeriod:previous,priorPricePerKWh:prior?.pricePerKWh??null,priorStatus:prior?.status??null,yoyReason:reason,yoyPercent:reason===null?finite((row.pricePerKWh/prior.pricePerKWh-1)*100):null};
  });
  const ranking=current.filter(comparable).sort((a,b)=>b.pricePerKWh-a.pricePerKWh||a.country.localeCompare(b.country,'en')).map((row,index)=>({...row,rank:index+1}));
  return {profile:{customer,band,tax,currency:profile.currency,period:profile.period},history:rows,current,ranking};
}
module.exports=electricity;
