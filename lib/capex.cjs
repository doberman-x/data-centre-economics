const {number,basis,finite,choice,string}=require('./common.cjs');
function capex(input) {
  const context=basis(input);
  const cost=number(input.capex,'capex');
  const priceYear=input.priceYear===null?null:number(input.priceYear,'priceYear',1900,2200);
  if(priceYear!==null&&!Number.isInteger(priceYear)) throw Error('priceYear must be integer');
  const denominator=choice(input.denominator,['IT','facility-design','grid-requested','grid-permitted','grid-contracted','grid-energized'],'denominator');
  const unit=choice(input.capacityUnit,['MW','kW'],'capacityUnit');
  const capacity=number(input.capacity,'capacity',Number.MIN_VALUE);
  const mw=capacity/(unit==='kW'?1000:1);
  if(mw<=0) throw Error('normalized capacity must be positive');
  const itSubtype=denominator==='IT'?string(input.itSubtype,'itSubtype'):null;
  const phase=string(input.phase,'phase');
  const ownership=string(input.ownership,'ownership');
  const ownershipShare=number(input.ownershipShare,'ownershipShare',0,100);
  const constructionType=choice(input.constructionType,['new-build','expansion','retrofit','unknown'],'constructionType');
  const maturity=choice(input.maturity,['design','construction','complete','unknown'],'maturity');
  const technicalStandard=string(input.technicalStandard,'technicalStandard');
  const fxBasis=choice(input.fxBasis,['native','unverified'],'fxBasis');
  const estimateStatus=choice(input.estimateStatus,['budget','contract','actual','announcement'],'estimateStatus');
  const known=value=>!/(?:^|\b)(?:unknown|unspecified|unverified|other|tbd|not known|n\/a)(?:\b|$)/i.test(value.trim());
  const definedIT=itSubtype===null||['rated','rated it','installed','installed it','design-critical'].includes(itSubtype.trim().toLowerCase());
  const comparable=definedIT&&fxBasis==='native'&&estimateStatus!=='announcement'&&priceYear!==null&&ownershipShare>0&&constructionType!=='unknown'&&maturity!=='unknown'&&
    [phase,ownership,technicalStandard].every(known);
  return {basis:{...context,denominator,itSubtype,phase,ownership,ownershipShare,constructionType,maturity,technicalStandard,fxBasis,priceYear,estimateStatus},source:string(input.source,'source'),capex:cost,capacity,capacityUnit:unit,mw,costPerMW:finite(cost/mw),comparable};
}
module.exports=capex;
