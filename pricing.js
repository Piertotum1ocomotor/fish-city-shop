// Weight, quantity and per-line pricing. No DOM or storage dependencies.
(() => {
  'use strict';
  const maxQuantity = 999;
  function fishRange(product) {
    if (!['zhivaya-ryba','ohlazhdennaya-ryba','zamorozhennaya-ryba'].includes(product.category) || product.unit !== 'кг') return null;
    const match = (product.format || product.title).match(/(\d+(?:[.,]\d+)?)\s*(?:[-–]\s*(\d+(?:[.,]\d+)?)|\+)\s*(кг|г)/i);
    // Whole fish are ordered by piece even when the supplier gives no weight range.
    if (!match) return [null,null];
    const kg = raw => Number(raw.replace(',', '.')) / (match[3] === 'г' ? 1000 : 1);
    return [kg(match[1]), match[2] ? kg(match[2]) : null];
  }
  function countUnit(product) { return product.fish ? 'шт.' : product.unit || 'шт.'; }
  function stepFor(product) { return countUnit(product) === 'кг' ? 0.5 : 1; }
  function readQuantity(value, unit) {
    const raw = String(value).trim();
    const pattern = unit === 'кг' ? /^\d+(?:[.,]\d{1,3})?$/ : /^\d+$/;
    if (!pattern.test(raw)) return null;
    const quantity = Number(raw.replace(',', '.'));
    const step = unit === 'кг' ? 0.5 : 1;
    return quantity >= step && quantity <= maxQuantity && Number.isInteger(quantity / step) ? quantity : null;
  }
  // Money is rounded per line, in kopecks. An open weight range has no upper bound.
  function rangeCents(product, quantity) {
    if (product.price === null || product.fish?.[0] === null) return null;
    const rate = Math.round(product.price * 100);
    return (product.fish || [1,1]).map(weight => weight === null ? null : Math.round(rate * quantity * weight));
  }

  // Use an explicit single pack weight. Never parse a calibre, range or gross weight.
  function packGrams(p) {
    if(!p.available||!Number.isFinite(p.price)||p.price<=0||
       !['ikra','krevetki'].includes(p.category)||!['шт.','упак.'].includes(p.unit)||
       /брутто|набор|gross/i.test([p.title,p.details,p.format].join(' ')))return null;
    const match=String(p.format||'').trim().match(/^(?:нетто\s*)?(\d+(?:[.,]\d+)?)\s*(кг|г)$/i);
    return match&&Number(match[1].replace(',','.'))*(match[2].toLowerCase()==='кг'?1000:1)||null;
  }
  function per100(p){
    const grams=packGrams(p);
    return grams?Math.round(p.price*100)/grams:Infinity;
  }
  function comparePacks(a,b){
    const x=per100(a),y=per100(b);
    return x===y?0:x<y?-1:1;
  }
  function packChoice(family,chosen){
    return family.find(p=>p.id===chosen&&p.available)||
      family.reduce((best,p)=>comparePacks(p,best)<0?p:best);
  }
  const pricing = Object.freeze({packGrams,per100,comparePacks,packChoice,maxQuantity, fishRange, countUnit, stepFor, readQuantity, rangeCents});
  if (typeof module === 'object' && module.exports) module.exports = pricing;
  else window.fishCityPricing = pricing;
})();
