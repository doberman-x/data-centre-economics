const {number,basis,finite,choice,string,assert,same}=require('./common.cjs');
function integer(value,name,min=0) {
  number(value,name,min);
  assert(Number.isSafeInteger(value),name+' must be an integer');
  return value;
}
function billableHours(hours,minimum,increment) {
  const quotient=Math.max(hours,minimum)/increment;
  const nearby=Math.round(quotient);
  const steps=Math.max(Math.max(hours,minimum)>0?1:0,Math.abs(quotient-nearby)<=Number.EPSILON*Math.max(1,Math.abs(quotient))*4?nearby:Math.ceil(quotient));
  return finite(steps*increment);
}
function gpu(input) {
  const horizonMonths=integer(input.horizonMonths??1,'horizonMonths',1);
  const context={...basis(input),horizonMonths};
  const method=choice(input.method,['ownership','rental','cloud','api'],'method');
  const explicitQuote=method!=='api'&&input.quotedReplicas!==undefined;
  const requests=input.requests===undefined?null:integer(input.requests,'requests',1);
  const fixed=number(input.fixedCost,'fixedCost');
  const quote={source:string(input.quoteSource,'quoteSource'),date:string(input.quoteDate,'quoteDate'),configuration:string(input.quoteConfiguration,'quoteConfiguration'),provider:string(input.quoteProvider,'quoteProvider'),sku:string(input.quoteSku,'quoteSku'),region:string(input.quoteRegion,'quoteRegion')};
  assert(/^\d{4}-\d{2}-\d{2}$/.test(quote.date)&&new Date(quote.date).toISOString().slice(0,10)===quote.date,'invalid quoteDate');
  const hours=input.plannedHours===undefined?null:number(input.plannedHours,'plannedHours',0,744);
  const setupPerUnit=number(input.setupPerUnit??0,'setupPerUnit');
  const operationsPerUnitMonth=number(input.operationsPerUnitMonth??0,'operationsPerUnitMonth');
  let cost, replicas=null, billedHours=null, inputTokens=null, outputTokens=null, rentalBilling=null, tokenBilling=null, tokenDemand=null, cloudProduct=null, outputTokenMode=null, energyKWh=null, energyCost=null, cashOutlay=null, allocatedCapital=null;
  if(method==='api') {
    tokenBilling=choice(input.tokenBilling,['all-requests-metered','discounted-or-exempt'],'tokenBilling');
    tokenDemand=integer(input.tokenDemand,'tokenDemand',1);
    inputTokens=integer(input.inputTokens,'inputTokens');
    outputTokenMode=choice(input.outputTokenMode??'inclusive',['inclusive','separate'],'outputTokenMode');
    outputTokens=outputTokenMode==='inclusive'?integer(input.outputTokensIncludingReasoning,'outputTokensIncludingReasoning'):integer(input.visibleOutputTokens,'visibleOutputTokens')+integer(input.separateReasoningTokens,'separateReasoningTokens');
    integer(outputTokens,'total billed output tokens');
    assert(inputTokens>0||outputTokens>0,'positive load requires nonzero billed tokens');
    cost=fixed+setupPerUnit+horizonMonths*(operationsPerUnitMonth+inputTokens*number(input.inputPerMillion,'inputPerMillion')/1e6+outputTokens*number(input.outputPerMillion,'outputPerMillion')/1e6);
  } else {
    if(explicitQuote) replicas=integer(input.quotedReplicas,'quotedReplicas',1);
    else replicas=Math.ceil(requests/integer(input.requestsPerReplica,'requestsPerReplica',1));
    if(method==='ownership') {
      const purchase=number(input.purchase,'purchase');
      const residual=number(input.residual,'residual',0,purchase);
      const periods=integer(input.depreciationPeriods,'depreciationPeriods',1);
      assert(horizonMonths<=periods,'horizon exceeds useful life');
      let monthlyEnergy;
      if(input.wholeSystemKWh!==undefined) monthlyEnergy=number(input.wholeSystemKWh,'wholeSystemKWh');
      else {
        const active=number(input.activeW,'activeW');
        const idle=number(input.idleW,'idleW',0,active);
        const powered=number(input.poweredHours,'poweredHours',hours,744);
        monthlyEnergy=finite((active*hours+idle*(powered-hours))/1000);
      }
      energyKWh=finite(replicas*horizonMonths*monthlyEnergy);
      energyCost=finite(energyKWh*number(input.ratePerKWh,'ratePerKWh'));
      allocatedCapital=finite(replicas*(purchase-residual)/periods*horizonMonths);
      const outlays=fixed+replicas*(setupPerUnit+operationsPerUnitMonth*horizonMonths)+energyCost;
      cost=allocatedCapital+outlays;
      cashOutlay=finite(replicas*purchase+outlays);
    } else {
      rentalBilling=method==='rental'?choice(input.rentalBilling,['hourly','period'],'rentalBilling'):'hourly';
      if(method==='cloud') cloudProduct=choice(input.cloudProduct,['vm','managed'],'cloudProduct');
      const recurringBase=fixed+replicas*(setupPerUnit+operationsPerUnitMonth*horizonMonths);
      if(rentalBilling==='period') cost=recurringBase+replicas*horizonMonths*number(input.periodRate,'periodRate');
      else {
        if(input.billableHoursPerMonth!==undefined) billedHours=number(input.billableHoursPerMonth,'billableHoursPerMonth',hours,744);
        else {
          const minimum=number(input.minimumHours,'minimumHours');
          const increment=number(input.billingIncrementHours,'billingIncrementHours',Number.MIN_VALUE);
          billedHours=billableHours(hours,minimum,increment);
        }
        cost=recurringBase+replicas*horizonMonths*billedHours*number(input.hourlyRate,'hourlyRate');
      }
    }
    if(!explicitQuote) {
      const variable=finite(requests*horizonMonths*number(input.variablePerRequest,'variablePerRequest'));
      cost+=variable;
      if(cashOutlay!==null) cashOutlay=finite(cashOutlay+variable);
    }
  }
  cost=finite(cost);
  const evidence=input.evidence;
  let eligible=false, successfulRequests=null, evidenceBasis=null, eligibilityReason='missing-evidence';
  if(evidence!==undefined && evidence!==null) {
    const workload=input.workload;
    assert(workload&&typeof workload==='object','workload required with evidence');
    const fields=['task','modelRevision','qualityProtocol','trafficProtocol','region','window','retryPolicy'];
    evidenceBasis={};
    for(const field of fields) evidenceBasis[field]=string(workload[field],field);
    const matches=fields.every(field=>evidence[field]===evidenceBasis[field]);
    for(const field of ['minQuality','minSuccess','maxTTFTms','maxTPOTms','peakRequestsPerSecond']) evidenceBasis[field]=number(workload[field],field);
    evidenceBasis.requests=requests;
    evidenceBasis.plannedHours=hours;
    const quality=number(evidence.quality,'quality',0,1);
    const attempts=integer(evidence.measuredAttempts,'measuredAttempts',1);
    const accepted=number(evidence.acceptedSuccesses,'acceptedSuccesses',0,attempts);
    assert(Number.isSafeInteger(accepted),'acceptedSuccesses must be an integer');
    const success=accepted/attempts;
    const goodput=number(evidence.peakRequestsPerSecond,'peakRequestsPerSecond');
    const measuredCapacity=integer(evidence.measuredRequests,'measuredRequests');
    const measuredReplicas=integer(evidence.measuredReplicas,'measuredReplicas',1);
    const measuredHours=number(evidence.measuredHours,'measuredHours',0,744);
    const sustainable=number(evidence.sustainedRequestsPerSecond,'sustainedRequestsPerSecond');
    const timeFits=hours>0&&measuredHours>=hours&&hours*3600*sustainable>=requests;
    const internallyConsistent=sustainable<=goodput&&measuredCapacity<=measuredHours*3600*sustainable&&attempts<=measuredHours*3600*sustainable;
    const tokensFit=method!=='api'||(tokenBilling==='all-requests-metered'&&tokenDemand===requests&&inputTokens+outputTokens>=requests);
    const quoteMatches=evidence.configuration===quote.configuration&&evidence.provider===quote.provider&&
      evidence.sku===quote.sku&&quote.region===workload.region;
    const checks=[
      [matches,'workload-mismatch'],
      [quoteMatches,'quote-identity-mismatch'],
      [evidence.documented===true&&typeof evidence.report==='string'&&evidence.report.trim().length>0,'unverified-evidence'],
      [quality>=number(workload.minQuality,'minQuality',0,1)&&success>=number(workload.minSuccess,'minSuccess',0,1)&&success>0,'quality-or-success-threshold'],
      [number(evidence.p95TTFTms,'p95TTFTms')<=number(workload.maxTTFTms,'maxTTFTms')&&number(evidence.p95TPOTms,'p95TPOTms')<=number(workload.maxTPOTms,'maxTPOTms'),'latency-threshold'],
      [goodput>=number(workload.peakRequestsPerSecond,'peakRequestsPerSecond')&&measuredCapacity>=requests&&measuredReplicas===(replicas??1),'insufficient-measured-capacity'],
      [measuredHours>0&&sustainable>0&&internallyConsistent&&timeFits,'inconsistent-or-insufficient-duration'],
      [tokensFit,'incompatible-token-coverage'],
      [method!=='api'||(typeof evidence.endpointLimits==='string'&&evidence.endpointLimits.trim().length>0),'missing-endpoint-limits']
    ];
    eligibilityReason=checks.find(([passes])=>!passes)?.[1]??null;
    eligible=eligibilityReason===null;
    if(eligible) successfulRequests=finite(requests*success*horizonMonths);
  }
  return {basis:context,method,quote,cost,replicas,plannedHours:hours,billedHours,rentalBilling,cloudProduct,setupPerUnit,operationsPerUnitMonth,allocatedCapital,cashOutlay,energyKWh,energyCost,tokenBilling,tokenDemand,inputTokens,outputTokenMode,visibleOutputTokens:input.visibleOutputTokens??null,separateReasoningTokens:input.separateReasoningTokens??null,outputTokensIncludingReasoning:outputTokens,measurement:evidence??null,eligible,eligibilityReason,evidenceBasis,successfulRequests,costPerSuccess:eligible?finite(cost/successfulRequests):null};
}
function compare(left,right) {
  if(!left.eligible||!right.eligible) return {status:'ineligible',delta:null,reason:'requires-two-eligible-options'};
  if(!same(left.basis,right.basis)||!same(left.evidenceBasis,right.evidenceBasis)) return {status:'ineligible',delta:null,reason:'comparison-basis-mismatch'};
  return {status:'comparable-user-evidence',delta:finite(right.costPerSuccess-left.costPerSuccess),reason:null};
}
module.exports={gpu,compare};
