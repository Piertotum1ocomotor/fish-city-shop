// Run from the repository root with node scripts/test_search.cjs after building the pages.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const search=require('../catalog-search.js');
const data=require('../catalog-data.json');
const cards=JSON.parse(fs.readFileSync('catalog-cards.js','utf8').split('window.fishCityCards = ')[1].trim().slice(0,-1));
const groups=new Map(data.categories.map(c=>[c.id,c.group]));
const items=data.products.map(p=>{
  const item={...p,fish:['zhivaya-ryba','ohlazhdennaya-ryba','zamorozhennaya-ryba'].includes(p.category)?[null,null]:null,preparation:p.format==='Варёные'?'boiled':p.format==='Живые'?'live':''};
  item.searchIndex=search.index(item,cards[p.id],groups.get(p.category));
  return item;
});
const find=search.compile(items);
function ids(q){
  const {scores}=find(q);
  return items.filter(p=>p.available&&scores.has(p.id)).map(p=>p.id).sort();
}
let queries=0;
function exact(q,...expect){
  assert.deepEqual(ids(q),expect.sort(),q);queries++;
}
function same(q,ref){
  assert.ok(ids(q).length>0,q);
  assert.deepEqual(ids(q),ids(ref),q);queries++;
}
for(const p of items){
  for(const q of [p.title,cards[p.id].name,cards[p.id].name+' '+cards[p.id].variant]){
    assert.ok(find(q).scores.has(p.id),p.id+' '+q);queries++;
  }
}
for(const q of ['кревтеки','кревтки','КрЕвЕтОк','креветка','shrimps'])same(q,'креветки');
for(const q of ['рак','hfrb','raki','купить раков в Минске'])same(q,'раки');
for(const q of ['форлеь','форели','ФОРЕЛЬ','forel'])same(q,'форель');
for(const q of ['','  ','???','🥄','абракадабра','рыбалка','икра камча','икра кеты 131 г','карп','филе палтуса','креветки 513 г'])exact(q);
exact('морские гребешки','p142');
exact('стейк форели 1 кг','p51','p52');
exact('мидии','p128','p129','p130');
exact('креветки в панцире','p118','p120');
exact('кальмары','p132','p133','p134','p135');
exact('стейк из форели','p51','p52');
exact('филе лосося','p49');
exact('свежие устрицы','p140');
exact('форель 1–2 кг','p24','p36','p46');
exact('вареные раки средние','p9');
exact('икра кеты 130 гр','p84');
exact('икра кеты 130','p84');
exact('креветки 500 грамм','p118','p119','p120','p125');
same('креветки 0,5 кг','креветки 500г');
same('креветки 0.5kg','креветки 500г');
same('мидий','vblbb');
same('осётр','осетр');
same('раки варёные','вареные раки');
same('ОСЕТР ЖИВОЙ','живого осетра');
same('икру красную','красная икра');
assert.ok(find('камча').scores.has('u7'));
assert.ok(find('палтус').onlyIngredients);
assert.ok(ids('морепродукты').length>0);
assert.ok(ids('красная рыба').includes('p35'));
assert.ok(ids('раки 2 кг').includes('p7'));
assert.ok(!ids('подарок').includes('p16'));
for (const [q,guests,weight] of [
  ['живые раки 3 кг',0,3], ['раки 40–60 г',0,null], ['раки 40-60 г 3 кг',0,3],
  ['раки на 4 человека',4,null], ['варёные раки для 6 гостей',6,null],
  ['раки 1,5кг',0,1.5], ['раки на 1 чел.',1,null], ['живые раки 500г',0,0.5],
  ['раки 3,2 кг',0,null], ['раки 2–3 кг',0,null], ['форель 1-2кг',0,null]
]){
  const result=find(q);
  assert.deepEqual([result.guests,result.weight],[guests,weight],q);
  if(guests)assert.ok(ids(q).length>0&&ids(q).every(id=>items.find(item=>item.id===id).preparation),q);
  queries++;
}
console.log('Search checks passed:',queries+6);
