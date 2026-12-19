const {test}=require('node:test');
const assert=require('node:assert/strict');
const {run,csv}=require('./cli.cjs');
const examples=require('./examples.json');
function scenario(base,method,changes={}) {
  const result={...base,method,...changes};
  const owned=['purchase','residual','depreciationPeriods','wholeSystemKWh','ratePerKWh'];
  const hourly=['minimumHours','billingIncrementHours','hourlyRate'];
  const token=['inputTokens','inputPerMillion','outputTokensIncludingReasoning','outputPerMillion','tokenBilling','tokenDemand'];
  if(method==='api') {
    for(const key of [...owned,...hourly,'periodRate','rentalBilling','requestsPerReplica','variablePerRequest']) delete result[key];
    result.tokenBilling=result.tokenBilling||'all-requests-metered';
    result.tokenDemand=result.tokenDemand??result.requests;
    if(result.evidence) result.evidence={...result.evidence,endpointLimits:result.evidence.endpointLimits||'Synthetic endpoint limits'};
  } else {
    for(const key of token) delete result[key];
    if(method!=='ownership') for(const key of owned) delete result[key];
    if(method!=='rental') delete result.rentalBilling;
    if(method==='cloud') result.cloudProduct=result.cloudProduct||'vm'; else delete result.cloudProduct;
    if(method==='ownership'||result.rentalBilling==='period') for(const key of hourly) delete result[key];
    if(result.rentalBilling!=='period') delete result.periodRate;
  }
  return result;
}
function measurementIdentity(workload) {
  const names=['task','modelRevision','qualityProtocol','trafficProtocol','region','window','retryPolicy'];
  return Object.fromEntries(names.map(name=>[name,workload[name]]));
}

test('power independent arithmetic, purchased mode and bounds',()=>{
  const result=run('power',examples.power);
  assert.equal(result.itMWh,60000);
  assert.equal(result.facilityMWh,90000);
  assert.equal(result.cost,9000000);
  const {currency,tax,period,scope,calendarYear,ratePerMWh}=examples.power;
  assert.equal(run('power',{currency,tax,period,scope,calendarYear,ratePerMWh,mode:'purchased',purchasedMWh:0}).cost,0);
  assert.throws(()=>run('power',{...examples.power,pue:.99}));
  assert.throws(()=>run('power',{...examples.power,hours:8785}));
  for(const fraction of [0,.25,.5,1]) assert.equal(run('power',{...examples.power,purchasedFraction:fraction}).cost,9000000*fraction);
});
test('electricity profile, same-semester delta and gap',()=>{
  const result=run('electricity',examples.electricity);
  assert.deepEqual(result.ranking.map(row=>row.country),['AA','BB']);
  assert.ok(Math.abs(result.current[0].yoyPercent-20)<1e-10);
  assert.equal(result.current[2].pricePerKWh,null);
  assert.equal(result.current[2].yoyPercent,null);
  assert.throws(()=>run('electricity',{...examples.electricity,observations:[...examples.electricity.observations,examples.electricity.observations[0]]}));
});
test('opex sums non-electric categories, null is incomplete',()=>{
  assert.equal(run('opex',examples.opex).total,10100000);
  assert.equal(run('opex',{...examples.opex,categories:{...examples.opex.categories,water:null}}).total,null);
  assert.throws(()=>run('opex',{...examples.opex,currency:'USD'}));
});
test('CAPEX scope and denominator comparability',()=>{
  assert.equal(run('capex',examples.capex).costPerMW,8500000);
  const {itSubtype,...grid}=examples.capex;
  assert.equal(run('capex',[examples.capex,{...grid,denominator:'grid-permitted'}]).comparison.status,'ineligible');
  assert.equal(run('capex',[examples.capex,{...examples.capex,capex:90000000}]).comparison.delta,500000);
  assert.throws(()=>run('capex',{...examples.capex,capacity:0}));
  assert.equal(run('capex',[{...examples.capex,estimateStatus:'announcement'},{...examples.capex,estimateStatus:'announcement'}]).comparison.status,'ineligible');
});
test('GPU billing shapes and discontinuous step',()=>{
  const base=examples.gpu;
  assert.equal(run('gpu',base).cost,100);
  assert.equal(run('gpu',scenario(base,'cloud',{plannedHours:10.1})).cost,110);
  assert.equal(run('gpu',scenario(base,'ownership',{purchase:1000,residual:100,depreciationPeriods:10,wholeSystemKWh:100,ratePerKWh:.1})).cost,100);
  const api=scenario(base,'api',{inputTokens:1000000,inputPerMillion:1,outputTokensIncludingReasoning:1000000,outputPerMillion:5});
  assert.equal(run('gpu',api).cost,6);
  assert.equal(run('gpu',[base,api]).comparison.status,'ineligible');
  const self={...base,requestsPerReplica:650000,plannedHours:1,hourlyRate:500,variablePerRequest:.0002};
  for(const [requests,cost] of [[640000,628],[650000,630],[660000,1132]]) assert.equal(run('gpu',{...self,requests}).cost,cost);
});
test('GPU comparable user evidence and region rejection',()=>{
  const workload={task:'synthetic',modelRevision:'v1',qualityProtocol:'q',trafficProtocol:'t',region:'AA',window:'month',retryPolicy:'r',minQuality:.9,minSuccess:.95,maxTTFTms:100,maxTPOTms:30,peakRequestsPerSecond:10};
  const evidence={...measurementIdentity(workload),report:'synthetic report',documented:true,quality:.95,measuredAttempts:1000,acceptedSuccesses:980,provider:'Synthetic provider',sku:'Synthetic SKU',measurementDate:'2026-12-19',peakRequestsPerSecond:20,measuredRequests:1000,measuredReplicas:1,p95TTFTms:90,p95TPOTms:20,configuration:'synthetic-config',measuredHours:10,sustainedRequestsPerSecond:2};
  const rental={...examples.gpu,workload,evidence};
  const api=scenario(rental,'api',{inputTokens:1000000,inputPerMillion:1,outputTokensIncludingReasoning:1000000,outputPerMillion:5});
  const result=run('gpu',[rental,api]);
  assert.equal(result.comparison.status,'comparable-user-evidence');
  assert.equal(result.left.successfulRequests,980);
  assert.equal(result.left.costPerSuccess,100/980);
  assert.equal(result.right.costPerSuccess,6/980);
  assert.equal(run('gpu',[rental,{...api,evidence:{...api.evidence,region:'BB'}}]).comparison.status,'ineligible');
  assert.equal(run('gpu',{...rental,evidence:{...evidence,p95TTFTms:101}}).eligible,false);
  assert.equal(run('gpu',[rental,{...api,workload:{...workload,maxTTFTms:110}}]).comparison.status,'ineligible');
});
test('deterministic output and spreadsheet-safe text',()=>{
  assert.equal(JSON.stringify(run('power',examples.power)),JSON.stringify(run('power',examples.power)));
  assert.match(csv({untrusted:'=x',zero:0,missing:null}),/"'=x"/);
  assert.match(csv({zero:0,missing:null}),/"zero",0\n"missing",""/);
});

test('v0.2 electricity direction, break and rounded-zero constraints',()=>{
  const base=examples.electricity;
  assert.deepEqual(run('electricity',base).ranking.map(row=>row.country),['AA','BB']);
  const template=base.observations[0];
  const result=run('electricity',{...base,observations:[...base.observations,
    {...template,country:'DD',period:'2025-S1',pricePerKWh:.1,status:'observed'},
    {...template,country:'DD',period:'2026-S1',pricePerKWh:.2,status:'break'},
    {...template,country:'EE',period:'2026-S1',pricePerKWh:0,status:'rounded-zero'}]});
  assert.equal(result.current.find(row=>row.country==='DD').yoyPercent,null);
  assert.equal(result.current.find(row=>row.country==='DD').pricePerKWh,.2);
  assert.equal(result.current.find(row=>row.country==='EE').pricePerKWh,null);
  assert.deepEqual(result.ranking.map(row=>row.country),['AA','BB']);
});
test('v0.2 OPEX bundle ledger and annual hours',()=>{
  const base={...examples.opex,calendarYear:2026,power:{...examples.opex.power,calendarYear:2026},includedIn:{}};
  const included={...base,includedIn:{network:'electricity'},categories:{...base.categories,network:0}};
  assert.equal(run('opex',included).total,10000000);
  assert.throws(()=>run('opex',{...included,categories:{...included.categories,network:100000}}));
  assert.throws(()=>run('opex',{...base,includedIn:{network:'maintenance',maintenance:'network'}}));
  assert.throws(()=>run('opex',{...base,power:{...base.power,hours:8784}}));
  const leap={...base,calendarYear:2028,power:{...base.power,calendarYear:2028,hours:8784}};
  assert.equal(run('opex',leap).electricity.itMWh,65880);
});
test('v0.2 CAPEX explicit normalized kW, phase, ownership and FX',()=>{
  const base={...examples.capex,capacity:10,capacityUnit:'MW',itSubtype:'design-critical',phase:'phase-1',ownership:'owner-built',fxBasis:'native'};
  const kw={...base,capacity:10000,capacityUnit:'kW'};
  assert.equal(run('capex',kw).costPerMW,8500000);
  assert.equal(run('capex',[base,kw]).comparison.delta,0);
  for(const field of ['phase','ownership','itSubtype','fxBasis']) {
    const changed={...base,[field]:field==='fxBasis'?'unverified':'other'};
    assert.equal(run('capex',[base,changed]).comparison.status,'ineligible');
  }
  assert.throws(()=>run('capex',{...base,capacityUnit:'MVA'}));
  assert.equal(run('capex',[base,{...base,currency:'USD'}]).comparison.status,'ineligible');
});
test('v0.2 GPU positive billed workload and matched measurement configuration',()=>{
  const base=examples.gpu;
  const workload={task:'synthetic',modelRevision:'v1',qualityProtocol:'q',trafficProtocol:'t',region:'AA',window:'month',retryPolicy:'r',minQuality:.9,minSuccess:.95,maxTTFTms:100,maxTPOTms:30,peakRequestsPerSecond:10};
  const evidence={...measurementIdentity(workload),report:'synthetic report',documented:true,quality:.95,measuredAttempts:1000,acceptedSuccesses:980,provider:'Synthetic provider',sku:'Synthetic SKU',measurementDate:'2026-12-19',peakRequestsPerSecond:20,measuredRequests:1000,measuredReplicas:1,p95TTFTms:90,p95TPOTms:20,configuration:'synthetic-config',measuredHours:10,sustainedRequestsPerSecond:2};
  const rental={...base,quoteConfiguration:'synthetic-config',workload,evidence};
  assert.equal(run('gpu',rental).eligible,true);
  assert.equal(run('gpu',{...rental,plannedHours:0}).eligible,false);
  const api=scenario(rental,'api',{inputTokens:0,inputPerMillion:1,outputTokensIncludingReasoning:0,outputPerMillion:5});
  assert.throws(()=>run('gpu',api));
  assert.equal(run('gpu',{...api,inputTokens:1000000,outputTokensIncludingReasoning:1000000}).cost,6);
  assert.equal(run('gpu',{...rental,evidence:{...evidence,configuration:'different'}}).eligible,false);
  assert.equal(run('gpu',{...rental,evidence:{...evidence,measuredHours:9}}).eligible,false);
});

test('v0.2 marginal billing increments, negative tariff and throughput bound',()=>{
  const base=examples.gpu;
  const hourly={...base,plannedHours:2.1,billingIncrementHours:.3,hourlyRate:100};
  assert.equal(run('gpu',hourly).billedHours,2.1);
  assert.equal(run('gpu',hourly).cost,210);
  assert.equal(run('gpu',scenario(base,'rental',{rentalBilling:'period',periodRate:100})).cost,100);
  assert.throws(()=>run('gpu',scenario(base,'api',{inputTokens:1.5,inputPerMillion:1,outputTokensIncludingReasoning:1,outputPerMillion:1})));
  assert.equal(run('power',{...examples.power,ratePerMWh:-10}).cost,-900000);
  const workload={task:'synthetic',modelRevision:'v1',qualityProtocol:'q',trafficProtocol:'t',region:'AA',window:'month',retryPolicy:'r',minQuality:.9,minSuccess:.95,maxTTFTms:100,maxTPOTms:30,peakRequestsPerSecond:2};
  const evidence={...measurementIdentity(workload),report:'synthetic report',documented:true,quality:.95,measuredAttempts:1000,acceptedSuccesses:980,provider:'Synthetic provider',sku:'Synthetic SKU',measurementDate:'2026-12-19',peakRequestsPerSecond:2,sustainedRequestsPerSecond:2,measuredRequests:1000,measuredReplicas:1,p95TTFTms:90,p95TPOTms:20,configuration:'synthetic-config',measuredHours:10};
  const result=run('gpu',{...base,plannedHours:.01,workload,evidence});
  assert.equal(result.eligible,false);
  assert.equal(result.cost,10);
  assert.throws(()=>run('power',{...examples.power,calendarYear:2026,hours:8784}));
  assert.equal(run('capex',[examples.capex,{...examples.capex,fxBasis:'unverified'}]).comparison.status,'ineligible');
});

test('v0.3 strict snapshot validation also examines unselected rows',()=>{
  const base=examples.electricity;
  assert.throws(()=>run('electricity',{...base,observations:[...base.observations,{...base.observations[0],band:'IB',flags:'bu'}]}),error=>error.code==='INVALID_INPUT'&&error.path==='$.'+'observations[4].flags');
  assert.throws(()=>run('electricity',{...base,observations:[...base.observations,{...base.observations[0],band:'IB',pricePerKWh:-1}]}),error=>error.code==='INVALID_INPUT'&&error.path==='$.observations[4].pricePerKWh');
});
test('v0.3 unsupported and malformed fields have structured paths',()=>{
  const check=(tool,value,path)=>assert.throws(()=>run(tool,value),error=>error.code==='INVALID_INPUT'&&error.path===path);
  check('opex',{...examples.opex,categories:{...examples.opex.categories,extra:50}},'$.categories.extra');
  check('opex',{...examples.opex,legacyDuplicate:true},'$.legacyDuplicate');
  check('capex',{...examples.capex,ownershipShareBasis:'unknown'},'$.ownershipShareBasis');
  check('power',null,'$');
  check('opex',{...examples.opex,power:null},'$.power');
  check('electricity',{...examples.electricity,observations:[null]},'$.observations[0]');
});
test('v0.3 tiny positive duration bills one increment',()=>{
  const base=examples.gpu;
  assert.equal(run('gpu',{...base,plannedHours:1e-16,billingIncrementHours:.3,hourlyRate:100}).cost,30);
});
test('v0.3 API plan and measured peak consistency',()=>{
  const base=examples.gpu;
  const workload={task:'synthetic',modelRevision:'v1',qualityProtocol:'q',trafficProtocol:'t',region:'AA',window:'month',retryPolicy:'r',minQuality:.9,minSuccess:.95,maxTTFTms:100,maxTPOTms:30,peakRequestsPerSecond:2};
  const evidence={...measurementIdentity(workload),report:'synthetic report',documented:true,quality:.95,measuredAttempts:1000,acceptedSuccesses:980,provider:'Synthetic provider',sku:'Synthetic SKU',measurementDate:'2026-12-19',peakRequestsPerSecond:2,sustainedRequestsPerSecond:2,measuredRequests:1000,measuredReplicas:1,p95TTFTms:90,p95TPOTms:20,configuration:'synthetic-config',measuredHours:.01};
  const api=scenario(base,'api',{plannedHours:.01,tokenBilling:'all-requests-metered',inputTokens:1,inputPerMillion:1,outputTokensIncludingReasoning:0,outputPerMillion:5,workload,evidence});
  assert.equal(run('gpu',api).eligible,false);
  assert.equal(run('gpu',{...base,plannedHours:.01,workload,evidence:{...evidence,sustainedRequestsPerSecond:100}}).eligible,false);
});

test('v0.3 mode-specific fields and API quote qualifiers',()=>{
  const base=examples.gpu;
  assert.throws(()=>run('gpu',{...base,periodRate:50}),error=>error.path==='$.periodRate');
  assert.throws(()=>run('power',{...examples.power,purchasedMWh:77}),error=>error.path==='$.purchasedMWh');
  const workload={task:'synthetic',modelRevision:'v1',qualityProtocol:'q',trafficProtocol:'t',region:'AA',window:'month',retryPolicy:'r',minQuality:.9,minSuccess:.95,maxTTFTms:100,maxTPOTms:30,peakRequestsPerSecond:2};
  const evidence={...measurementIdentity(workload),report:'synthetic report',documented:true,quality:.95,measuredAttempts:1000,acceptedSuccesses:980,provider:'Synthetic provider',sku:'Synthetic SKU',measurementDate:'2026-12-19',peakRequestsPerSecond:2,sustainedRequestsPerSecond:2,measuredRequests:1000,measuredReplicas:1,p95TTFTms:90,p95TPOTms:20,configuration:'synthetic-config',measuredHours:10};
  const api=scenario(base,'api',{inputTokens:1000,inputPerMillion:1,outputTokensIncludingReasoning:0,outputPerMillion:5,workload,evidence});
  assert.equal(run('gpu',api).eligible,true);
  assert.equal(run('gpu',{...api,inputTokens:1}).eligible,false);
  assert.equal(run('gpu',{...api,tokenBilling:'discounted-or-exempt'}).eligible,false);
  assert.equal(run('gpu',{...api,plannedHours:.01}).eligible,false);
  assert.equal(run('gpu',{...api,evidence:{...api.evidence,measuredHours:.01}}).eligible,false);
  assert.equal(run('gpu',[api,{...api,plannedHours:9}]).comparison.status,'ineligible');
});

test('v0.4 public Power purchased MW, exact rate units',()=>{
  const base={currency:'EUR',tax:'excluding-recoverable',period:'annual',scope:'site-electricity',calendarYear:2026};
  const a={...base,mode:'it',itMW:10,hours:8000,loadFraction:1,pue:1.35,purchasedFraction:1,ratePerKWh:.12};
  const b={...base,mode:'power',purchasedMW:12,hours:8000,ratePerKWh:.11};
  const result=run('power',[a,b]);
  assert.equal(result.left.cost,12960000);
  assert.equal(result.right.cost,10560000);
  assert.equal(result.right.facilityMWh,null);
  assert.equal(result.comparison.delta,-2400000);
  assert.throws(()=>run('power',{...b,ratePerMWh:110}));
});
test('v0.4 CAPEX unknown announcement basis and contracted denominator',()=>{
  const base=examples.capex;
  const announcement={...base,estimateStatus:'announcement',priceYear:null,capex:1224800000,capacity:144,itSubtype:'planned IT'};
  assert.ok(Math.abs(run('capex',announcement).costPerMW-8505555.555555555)<1e-8);
  assert.equal(run('capex',[announcement,announcement]).comparison.status,'ineligible');
  const {itSubtype,...grid}=base;
  assert.equal(run('capex',{...grid,denominator:'grid-contracted',capacity:14}).costPerMW,85000000/14);
  assert.equal(run('capex',[base,{...base,ownershipShare:50}]).comparison.status,'ineligible');
  assert.equal(run('capex',[base,{...base,priceYear:null}]).comparison.status,'ineligible');
});
test('v0.4 explicit extra electricity charges and rental quote without demand',()=>{
  const base=examples.opex;
  const extra={amount:20000,confirmedOutsideRate:true,reference:'synthetic separate capacity fee'};
  assert.equal(run('opex',{...base,electricityExtra:extra}).total,10120000);
  assert.throws(()=>run('opex',{...base,electricityExtra:{...extra,confirmedOutsideRate:false}}));
  const {requests,requestsPerReplica,variablePerRequest,plannedHours,minimumHours,billingIncrementHours,hourlyRate,...rental}=examples.gpu;
  const quote={...rental,rentalBilling:'period',periodRate:100,quotedReplicas:1};
  assert.equal(run('gpu',quote).cost,100);
  assert.equal(run('gpu',quote).eligible,false);
  assert.equal(run('gpu',quote).plannedHours,null);
  assert.throws(()=>run('gpu',{...quote,requests:1000}));
});

test('v0.5 public eligible synthetic comparison and refusal reasons',()=>{
  const base={...examples.gpu,quoteRegion:'Example region'};
  const workload={task:'Synthetic quality test',modelRevision:'Synthetic model v1',qualityProtocol:'Synthetic quality test',trafficProtocol:'Synthetic SLO protocol',region:'Example region',window:'10 hours in one month',retryPolicy:'retries included',minQuality:.9,minSuccess:.95,maxTTFTms:100,maxTPOTms:30,peakRequestsPerSecond:2};
  const commonEvidence={...measurementIdentity(workload),report:'Synthetic record only',measurementDate:'2026-12-19',documented:true,quality:.95,measuredAttempts:1000,acceptedSuccesses:980,peakRequestsPerSecond:2,sustainedRequestsPerSecond:.03,measuredRequests:1000,measuredReplicas:1,p95TTFTms:90,p95TPOTms:20,measuredHours:10};
  const rental=scenario(base,'rental',{rentalBilling:'period',periodRate:100,quoteProvider:'Fictional rental provider',quoteSku:'Synthetic rental SKU',quoteConfiguration:'Synthetic rental configuration',workload,evidence:{...commonEvidence,provider:'Fictional rental provider',sku:'Synthetic rental SKU',configuration:'Synthetic rental configuration'}});
  const api=scenario(base,'api',{inputTokens:1000000,inputPerMillion:1,outputTokensIncludingReasoning:1000000,outputPerMillion:5,tokenDemand:1000,quoteProvider:'Fictional API provider',quoteSku:'Synthetic API SKU',quoteConfiguration:'Synthetic API configuration',workload,evidence:{...commonEvidence,provider:'Fictional API provider',sku:'Synthetic API SKU',configuration:'Synthetic API configuration',endpointLimits:'Synthetic quota covers demand and peak'}});
  const result=run('gpu',[rental,api]);
  assert.equal(result.left.cost,100);
  assert.equal(result.right.cost,6);
  assert.equal(result.left.successfulRequests,980);
  assert.equal(result.right.successfulRequests,980);
  assert.equal(result.left.costPerSuccess,100/980);
  assert.equal(result.right.costPerSuccess,6/980);
  assert.equal(result.comparison.status,'comparable-user-evidence');
  assert.equal(result.comparison.reason,null);
  const extended=run('gpu',[{...rental,horizonMonths:3},{...api,horizonMonths:3}]);
  assert.equal(extended.left.cost,300);
  assert.equal(extended.right.cost,18);
  assert.equal(extended.left.successfulRequests,2940);
  assert.equal(extended.right.successfulRequests,2940);
  assert.equal(extended.comparison.status,'comparable-user-evidence');
  assert.equal(run('gpu',[rental,{...api,horizonMonths:3}]).comparison.reason,'comparison-basis-mismatch');
  const mismatch=run('gpu',[rental,{...api,evidence:{...api.evidence,region:'Different synthetic region'}}]);
  assert.equal(mismatch.right.cost,6);
  assert.equal(mismatch.right.eligible,false);
  assert.equal(mismatch.right.costPerSuccess,null);
  assert.equal(mismatch.right.eligibilityReason,'workload-mismatch');
  assert.equal(mismatch.comparison.reason,'requires-two-eligible-options');
  assert.equal(run('gpu',{...api,tokenDemand:999}).eligibilityReason,'incompatible-token-coverage');
  assert.equal(run('gpu',{...api,evidence:{...api.evidence,provider:'Other provider'}}).eligibilityReason,'quote-identity-mismatch');
  assert.equal(run('gpu',{...api,evidence:{...api.evidence,sku:'Other SKU'}}).eligibilityReason,'quote-identity-mismatch');
  assert.throws(()=>run('gpu',{...api,evidence:{...api.evidence,acceptedSuccesses:1001}}));
  assert.equal(run('gpu',{...api,evidence:{...api.evidence,acceptedSuccesses:949}}).eligibilityReason,'quality-or-success-threshold');
});

test('v0.6 three-month ownership and cloud quote-only with cash and kWh',()=>{
  const base={...examples.gpu,horizonMonths:3};
  const {requests,requestsPerReplica,variablePerRequest,minimumHours,billingIncrementHours,hourlyRate,rentalBilling,...quote}=base;
  const ownership={...quote,method:'ownership',quotedReplicas:2,purchase:1200,residual:120,depreciationPeriods:12,activeW:500,idleW:100,poweredHours:20,ratePerKWh:.2,setupPerUnit:50,operationsPerUnitMonth:20};
  const owned=run('gpu',ownership);
  assert.equal(owned.energyKWh,36);
  assert.equal(owned.cost,767.2);
  assert.equal(owned.cashOutlay,2627.2);
  assert.equal(owned.eligible,false);
  const cloud={...quote,method:'cloud',cloudProduct:'managed',quotedReplicas:2,hourlyRate:4,billableHoursPerMonth:15,setupPerUnit:25,operationsPerUnitMonth:10};
  assert.equal(run('gpu',cloud).cost,470);
  assert.equal(run('gpu',{...cloud,cloudProduct:'vm'}).cost,470);
  assert.equal(run('gpu',cloud).cloudProduct,'managed');
  assert.throws(()=>run('gpu',{...cloud,billableHoursPerMonth:9}));
  assert.throws(()=>run('gpu',{...ownership,horizonMonths:13}));
});
test('v0.6 three-month reasoning accounting and setup',()=>{
  const base=examples.gpu;
  const {requests,requestsPerReplica,variablePerRequest,plannedHours,minimumHours,billingIncrementHours,hourlyRate,rentalBilling,...quote}=base;
  const api={...quote,method:'api',horizonMonths:3,setupPerUnit:1,operationsPerUnitMonth:2,tokenDemand:1000,tokenBilling:'all-requests-metered',inputTokens:1000000,inputPerMillion:1,outputPerMillion:5,outputTokenMode:'separate',visibleOutputTokens:200000,separateReasoningTokens:300000};
  const result=run('gpu',api);
  assert.equal(result.cost,17.5);
  assert.equal(result.outputTokensIncludingReasoning,500000);
  assert.equal(result.visibleOutputTokens,200000);
  assert.equal(result.separateReasoningTokens,300000);
  assert.equal(result.eligible,false);
  assert.throws(()=>run('gpu',{...api,outputTokensIncludingReasoning:500000}));
  const {visibleOutputTokens,separateReasoningTokens,...inclusive}=api;
  assert.equal(run('gpu',{...inclusive,outputTokenMode:'inclusive',outputTokensIncludingReasoning:500000}).cost,17.5);
});

test('v0.6 household and all-band profiles isolate dataset identity',()=>{
  const profile={customer:'household',band:'DC',tax:'excluding-recoverable',currency:'EUR',period:'2026-S1'};
  const row=(country,period,pricePerKWh,customer='household',band='DC')=>({...profile,country,period,pricePerKWh,customer,band,status:'observed',source:'synthetic'});
  const observations=[row('AA','2026-S1',.3),row('AA','2025-S1',.25),row('BB','2026-S1',.2),row('AA','2026-S1',.1,'non-household','ALL'),row('AA','2026-S1',.32,'household','ALL')];
  const result=run('electricity',{profile,observations});
  assert.deepEqual(result.ranking.map(r=>r.country),['AA','BB']);
  assert.ok(Math.abs(result.current[0].yoyPercent-20)<1e-10);
  assert.equal(run('electricity',{profile:{...profile,band:'ALL'},observations}).current[0].pricePerKWh,.32);
  assert.throws(()=>run('electricity',{profile:{...profile,band:'IE'},observations}));
  assert.throws(()=>run('electricity',{profile,observations:[...observations,row('CC','2026-S1',.1,'non-household','DC')]}));
});
test('v0.6 dated user benchmark requires full-year volume and matched scope',()=>{
  const base=examples.power;
  const {ratePerMWh,...withoutRate}=base;
  const benchmark={dataset:'nrg_pc_205',country:'AA',siteCountry:'AA',period:'2026-S1',band:'IE',tax:'excluding-recoverable',currency:'EUR',ratePerKWh:.15,status:'provisional',source:'Synthetic user benchmark',captureId:'synthetic',retrievedDate:'2026-12-19',annualConfirmed:true};
  const scenario={...withoutRate,itMW:10,hours:4000,loadFraction:1,pue:1.35,benchmark};
  assert.equal(run('power',scenario).cost,8100000);
  assert.equal(run('power',scenario).benchmark.status,'provisional');
  assert.throws(()=>run('power',{...scenario,hours:8000}));
  assert.throws(()=>run('power',{...scenario,benchmark:{...benchmark,annualConfirmed:false}}));
  assert.throws(()=>run('power',{...scenario,benchmark:{...benchmark,siteCountry:'BB'}}));
  assert.throws(()=>run('power',{...scenario,ratePerMWh:150}));
});
test('v0.6 unconfirmed OPEX coverage preserves subtotal and blocks total',()=>{
  const base=examples.opex;
  const result=run('opex',[base,{...base,coverageConfirmed:false}]);
  assert.equal(result.left.total,10100000);
  assert.equal(result.right.knownSubtotal,10100000);
  assert.equal(result.right.total,null);
  assert.equal(result.comparison.status,'ineligible');
});

test('v0.7 API one-endpoint quote refuses multi-endpoint evidence and impossible monthly hours',()=>{
  const base=examples.gpu;
  const workload={task:'synthetic',modelRevision:'v1',qualityProtocol:'q',trafficProtocol:'t',region:'AA',window:'month',retryPolicy:'r',minQuality:.9,minSuccess:.95,maxTTFTms:100,maxTPOTms:30,peakRequestsPerSecond:2};
  const evidence={...measurementIdentity(workload),report:'synthetic report',documented:true,quality:.95,measuredAttempts:1000,acceptedSuccesses:980,provider:base.quoteProvider,sku:base.quoteSku,measurementDate:'2026-12-19',peakRequestsPerSecond:2,sustainedRequestsPerSecond:2,measuredRequests:1000,measuredReplicas:1,p95TTFTms:90,p95TPOTms:20,configuration:base.quoteConfiguration,measuredHours:10};
  const api=scenario(base,'api',{inputTokens:1000,inputPerMillion:1,outputTokensIncludingReasoning:0,outputPerMillion:5,workload,evidence});
  assert.equal(run('gpu',api).eligible,true);
  const mismatch=run('gpu',{...api,evidence:{...api.evidence,measuredReplicas:2}});
  assert.equal(mismatch.cost,.001);
  assert.equal(mismatch.eligible,false);
  assert.equal(mismatch.eligibilityReason,'insufficient-measured-capacity');
  assert.throws(()=>run('gpu',{...api,plannedHours:795}),error=>error.path==='$.plannedHours');
  assert.throws(()=>run('gpu',{...api,evidence:{...api.evidence,measuredHours:795}}),error=>error.path==='$.evidence.measuredHours');
});
test('v0.7 unknown and ambiguous IT boundaries cannot produce CAPEX delta',()=>{
  const base=examples.capex;
  for(const itSubtype of ['planned IT (basis unspecified)','planned IT','other','unknown']) {
    const scenario={...base,itSubtype};
    assert.equal(run('capex',scenario).costPerMW,8500000);
    assert.equal(run('capex',[scenario,scenario]).comparison.status,'ineligible');
  }
  for(const technicalStandard of ['not known','unverified design','n/a','TBD']) {
    const scenario={...base,technicalStandard};
    assert.equal(run('capex',[scenario,scenario]).comparison.status,'ineligible');
  }
  assert.equal(run('capex',[{...base,itSubtype:'rated IT'},{...base,itSubtype:'rated IT'}]).comparison.delta,0);
});
test('v0.7 YoY does not cross an observed series break, rank is explicit',()=>{
  const profile=examples.electricity.profile;
  const row=(country,period,pricePerKWh,status)=>({...profile,country,period,pricePerKWh,status,source:'synthetic'});
  const observations=[row('AA','2025-S1',.1,'observed'),row('AA','2025-S2',.2,'break'),row('AA','2026-S1',.2,'observed'),row('BB','2025-S1',.1,'provisional'),row('BB','2026-S1',.15,'observed'),row('CC','2026-S1',0,'rounded-zero')];
  const result=run('electricity',{profile,observations});
  assert.equal(result.current[0].yoyPercent,null);
  assert.equal(result.current[0].yoyReason,'series-break');
  assert.equal(result.current[1].priorStatus,'provisional');
  assert.ok(Math.abs(result.current[1].yoyPercent-50)<1e-10);
  assert.equal(result.current[2].yoyReason,'current-unavailable');
  assert.deepEqual(result.ranking.map(r=>[r.country,r.rank]),[['AA',1],['BB',2]]);
});
