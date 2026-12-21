'use strict';
const assert = require('node:assert/strict');
const {readQuantity, rangeCents, packGrams, per100, comparePacks, packChoice} = require('../pricing.js');
const shrimp = {id:'bag', category:'krevetki',format:'0,5 кг',price:20,unit:'упак.',available:true};
const large = {...shrimp,id:'large',format:'1 кг',price:35};
const other = {...shrimp,id:'other',format:'450 г',price:14.30};
const unknown = {...large,price:null};
assert.equal(packGrams(shrimp),500);
assert.equal(packGrams(other),450);
assert.equal(per100(other).toFixed(2),'3.18');
assert.equal(per100({...large,format:'100 г'}),35);
for (const item of [unknown,{...large,format:'1–2 кг'},{...large,available:false},
                    {...large,details:'Масса брутто'},{...large,format:''},{...large,category:'podarochnye-nabory'}]) {
  assert.equal(per100(item),Infinity);
}
assert.equal(packChoice([shrimp,large]),large);
assert.equal(packChoice([shrimp,large],'bag'),shrimp);
assert.equal(packChoice([shrimp,{...large,available:false}],'large'),shrimp);
assert.deepEqual([shrimp,unknown,large].sort(comparePacks),[large,shrimp,unknown]);
const equal={...large,price:40};
assert.equal(comparePacks(equal,shrimp),0);
assert.equal(packChoice([equal,shrimp]),equal);
assert.equal(packChoice([shrimp,equal]),shrimp);
for(const s of ['2.5','2,5'])assert.equal(readQuantity(s,'кг'),2.5);
for(const s of ['2,','0,3','0','-1','1000'])assert.equal(readQuantity(s,'кг'),null);
assert.equal(rangeCents({price:142},2.5)[0],35500);
assert.equal(rangeCents({price:17.99},.5)[0],900);
console.log('Pack, rounding and quantity checks passed');
