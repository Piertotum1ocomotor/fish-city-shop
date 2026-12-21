const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
process.chdir(path.resolve(__dirname,'..'));
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_BIN||undefined});
const live=false,root='https://local.test/fish-city-shop/';


const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function page(width,height,opts={}){
 const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:opts.reduce?'reduce':'no-preference',isMobile:width<=760,hasTouch:width<=760,locale:'ru-BY',ignoreHTTPSErrors:false,...opts.context});
 const errors=[];p.on('pageerror',e=>{console.log('PAGEERROR',e.message);errors.push(e.message)});p.errors=errors;p.setDefaultTimeout(live?20000:4700);
 await p.route('**/*',async route=>{
   const url=route.request().url();
   if(opts.route&&await opts.route(route,url))return;
   if(!url.startsWith(root)||route.request().method()!=='GET')return route.abort();
   const u=new URL(url);
   // All fixtures are served locally. No network fallback or real orders.
   const file=path.resolve('.'+u.pathname.replace('/fish-city-shop/','/'));
   if(!file.startsWith(process.cwd()+'/')||!fs.existsSync(file))return route.fulfill({status:404,body:''});
   return route.fulfill({path:file});
 });
 p.go=async slug=>{await p.goto(root+slug,{waitUntil:'domcontentloaded'});await p.locator('.fc-floating-cart').waitFor({state:'attached'});await p.evaluate(()=>document.fonts.ready)};
 p.finish=async()=>{assert.deepEqual(errors,[]);await p.close()};
 return p;
}
try{
const click=(p,sel)=>p.locator(sel).first().click(),val=(p,sel)=>p.locator(sel).first().inputValue();
const txt=async(p,sel)=>(await p.locator(sel).first().innerText()).replace(/\s+/g,' ').trim();
const see=(p,sel)=>p.locator(sel).first().waitFor({state:'visible'});
const eq=(v,w)=>assert.equal(v,w);
const noOverflow=async p=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),p.url()+' overflow');
const next='.fc-cart-footer .fc-primary-action',modal='#order-dialog',ready='#catalog-grid .product-card';
const submit=async p=>click(p,next);
const step=async(p,id)=>{await see(p,['.fc-lines','#co-phone','.fc-review'][id]);await sleep(65)};
const closeModal=async p=>{await click(p,'#order-dialog .dialog-close button');await p.waitForFunction(()=>!history.state?.fcCart);await sleep(80)};
const shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,n+'.png'),scale:'css'})};
const records=[];
async function run(name,test){
 try{await test();console.log('PASS',name);records.push([name,'passed'])}
 catch(e){console.log('FAIL',name,e.stack.slice(0,620));records.push([name,'failed']);process.exitCode=1}
}
const fakeOrders=(responses,traffic,extra={})=>async(route,url)=>{
 if(url.includes('/header.js')){
  const ui=fs.readFileSync('header.js','utf8').replace("checkoutPath:''","checkoutPath:'/orders-test'").replace('previousOrders:false','previousOrders:'+Boolean(extra.history));
  await route.fulfill({contentType:'application/javascript',body:ui});return true;
 }
 if(url.includes('/orders-test')){
  const request=route.request();const input=request.postDataJSON();
  const attemptId=input?.attemptId||url.split('/').at(-1);
  traffic.push({attemptId,input,method:request.method()});
  const answer=responses.shift();await sleep(220);
  if(answer==='lost')await route.abort();
  else await route.fulfill({status:answer?.status==='corrections'?422:200,json:{attemptId,...answer}});
  return true
 }
 return false
};
const checkout=async(p,phone='291111111')=>{
 await submit(p);await step(p,1);
 await p.fill('#co-phone',phone);
 await p.fill('#co-address','Тестовый адрес 1');
 await submit(p);await step(p,2)
};
const cart=async p=>{await p.go('products/p9.html?weight=2.5');await see(p,'#add:enabled');await click(p,'#add');await step(p,0)};

await run('T01 checkout without endpoint T05 shipping',async()=>{
 const writes=[];
 const p=await page(390,844,{route:async(route,url)=>{
  if(route.request().method()==='GET')return false;
  writes.push(url);await route.abort();return true;
 }});
 const verifyStep=async(i)=>{
  await step(p,i);
  eq(await p.locator('.fc-progress li').count(),3);
  eq(await p.locator('.fc-progress li[aria-current=step] span').innerText(),String(i+1));
  assert.doesNotMatch(await txt(p,modal),/демоверси|демонстрацион|отправка заказа на сайте|заказы через сайт пока/i);
  eq(await txt(p,next),['Оформить заказ','Проверить заказ','Отправить заказ'][i]);
  eq(await p.locator(next).isDisabled(),i===2);
 };
 await cart(p);await verifyStep(0);
 assert.match(await txt(p,'#order-estimate'),/370/);
 await p.selectOption('#order-zone','belarus');assert.match(await txt(p,'#order-estimate'),/375/);
 await p.selectOption('#order-zone','pickup');assert.match(await txt(p,'#order-estimate'),/355/);
 await click(p,'.fc-progress li:nth-child(2) button');await verifyStep(1);
 eq(await p.locator('#co-address').count(),0);
 await p.fill('#co-phone','291111111');
 await submit(p);await verifyStep(2);
 await p.goBack();await verifyStep(1);
 eq(await val(p,'#co-phone'),'291111111');
 await p.goForward();await verifyStep(2);
 await click(p,'.fc-progress li:first-child button');await verifyStep(0);
 await click(p,'.fc-continue');await p.waitForFunction(()=>!history.state?.fcCart);
 await p.go('products/p78.html');await click(p,'#add:enabled');await step(p,0);
 assert.ok(await p.locator('#order-zone option[value=pickup]').isDisabled());
 await p.selectOption('#order-zone','minsk');
 await submit(p);await verifyStep(1);
 await click(p,'.fc-progress li:last-child button');await see(p,'#error-phone:not(:empty)');
 await p.fill('#co-phone','291111111');await p.fill('#co-address','Тестовый адрес 1');
 await click(p,'.fc-progress li:last-child button');await verifyStep(2);
 assert.match(await txt(p,'.fc-review'),/Тестовый адрес 1/);
 await p.locator(next).evaluate(el=>el.click());
 await verifyStep(2);
 assert.deepEqual(writes,[]);
 assert.ok(await p.evaluate(()=>![JSON.stringify(history.state),location.href,JSON.stringify(localStorage),JSON.stringify(sessionStorage)].join('').includes('Тестовый адрес')));
 await p.finish()
});
if(!live){
await run('T01 working T03 history',async()=>{
 const calls=[];const p=await page(390,844,{route:fakeOrders([{status:'accepted',orderId:'DEMO-1'}],calls)});
 await p.go('index.html');await click(p,'.fc-section-strip a[href="ikra.html"]');await see(p,ready);
 await click(p,'.product-order button.product-add');await click(p,'.fc-header .order-open');await step(p,0);
 await submit(p);await step(p,1);await submit(p);eq(await p.evaluate(()=>document.activeElement.id),'co-phone');
 await p.fill('#co-phone','291111111');await p.fill('#co-address','Учебная улица, дом 1');await submit(p);await step(p,2);
 assert.ok(await p.evaluate(()=>![JSON.stringify(history.state),location.href,JSON.stringify(localStorage),JSON.stringify(sessionStorage)].join('').includes('Учебная')));
 await p.goBack();await step(p,1);eq(await val(p,'#co-address'),'Учебная улица, дом 1');
 await click(p,'.fc-back');await step(p,0);await p.goForward();await step(p,1);
 await p.goForward();await step(p,2);await closeModal(p);
 await p.goForward();await step(p,0);await p.goForward();await step(p,1);await p.goForward();await step(p,2);
 await click(p,'.fc-review-info button');await step(p,1);eq(await val(p,'#co-address'),'Учебная улица, дом 1');
 await submit(p);await step(p,2);await p.evaluate(()=>{const b=document.querySelector('.fc-cart-footer button');b.click();b.click()});
 await p.waitForSelector('.fc-empty strong');eq(calls.length,1);eq((await txt(p,'#order-title')).toLowerCase(),'заказ принят');
 await closeModal(p);await p.goBack();await p.waitForURL(/index.html/);eq(calls.length,1);await p.finish()
});
await run('T02 lost + status',async()=>{
 const calls=[];const p=await page(375,670,{route:fakeOrders(['lost',{status:'processing'},{status:'accepted',orderId:'DEMO-2'}],calls)});
 await cart(p);await checkout(p);await submit(p);
 await see(p,'#cart-error:not(:empty)');assert.match(await txt(p,'#cart-error'),/подтвердить/);
 await closeModal(p);await click(p,'.fc-header .order-open');await submit(p);await see(p,'#cart-error:not(:empty)');await submit(p);
 await see(p,'.fc-empty strong');assert.deepEqual(calls.map(c=>c.method),['POST','GET','GET']);eq(new Set(calls.map(c=>c.attemptId)).size,1);await p.finish()
});
await run('T02 corrections and new price',async()=>{
 const calls=[];const p=await page(320,568,{route:fakeOrders([{status:'corrections',fields:{address:'Уточните дом'}},{status:'corrections',prices:[{productId:'p9',price:150}]},{status:'accepted',orderId:'DEMO-3'}],calls)});
 await cart(p);await checkout(p);await submit(p);await see(p,'#error-address:not(:empty)');eq(await val(p,'#co-address'),'Тестовый адрес 1');
 await p.fill('#co-address','Новый дом 2');await submit(p);await step(p,2);await submit(p);
 await see(p,'.fc-lines');assert.match(await txt(p,'#cart-error'),/142.*150/);assert.match(await txt(p,'#order-estimate'),/390/);
 await submit(p);await step(p,1);eq(await val(p,'#co-address'),'Новый дом 2');await submit(p);await step(p,2);await submit(p);
 await see(p,'.fc-empty strong');eq(new Set(calls.map(c=>c.attemptId)).size,3);await p.finish()
});
}

await run('T04 portions and T05 product',async()=>{
 const p=await page(390,844);await p.go('index.html');
 await p.fill('#guests','0');assert.ok(await p.locator('#guest-error').isVisible());
 await p.fill('#guests','5');await click(p,'[data-kind=live]');await click(p,'#side-choice');await see(p,'#add:enabled');
 assert.ok(p.url().includes('p6.html?weight=2.5&guests=5&meal=side'));
 await p.goBack();await see(p,'#guests');eq(await val(p,'#guests'),'5');
 await p.reload({waitUntil:'domcontentloaded'});await see(p,'.fc-section-strip');
 eq(await val(p,'#guests'),'5');assert.ok((await p.locator('#main-choice').getAttribute('href')).includes('p6.html?weight=5'));
 await p.go('index.html');eq(await val(p,'#guests'),'4');
 await p.go('products/p7.html?weight=2&guests=2&meal=main');await see(p,'#add:enabled');
 const check=async(price,count)=>{
   assert.match(await txt(p,'#weight-total'),new RegExp(price+' BYN'));assert.match(await txt(p,'#cost'),new RegExp(price+' BYN'));assert.ok((await txt(p,'#pieces')).includes(count))
 };
 await check(218,70);await click(p,'.size[data-id=p15]');await check(558,18);
 assert.ok(p.url().includes('meal=main'));await click(p,'[data-open=calc]');
 eq(await txt(p,'#visitors strong'),'2');await p.keyboard.press('Escape');
 await click(p,'.size[data-id=p7]');await p.fill('#quantity','2,');eq(await val(p,'#quantity'),'2,');
 eq(await txt(p,'#weight-total'),'');assert.ok(await p.locator('#add').isDisabled());
 await p.fill('#quantity','2.5');await click(p,'[data-open=compare]');
 const amount=await txt(p,'#comparison');assert.ok(amount.includes('272,50')&&amount.includes('355'));
 await p.goBack();await p.waitForSelector('#compare',{state:'hidden'});assert.ok(!p.url().includes('guests'));
 await click(p,'[data-open=compare]');await p.locator('#comparison button').nth(1).click();
 await p.waitForURL(/p9.html/);await check(355,50);await click(p,'[data-open=calc]');eq(await txt(p,'#visitors strong'),'5');await p.keyboard.press('Escape');
 await p.fill('#quantity','0,3');await p.locator('#quantity').blur();assert.match(await txt(p,'#quantity-error'),/Введите от 0,5/);
 await p.fill('#quantity','1,5');await check(213,30);
 await p.fill('#quantity','2,5');await click(p,'#add');await step(p,0);
 assert.match(await txt(p,'.fc-lines'),/40–60/);assert.match(await txt(p,'#order-estimate'),/370/);await closeModal(p);
 await p.go('products/p6.html?weight=2');await see(p,'#add:enabled');const sum=await txt(p,'#weight-total');await p.check('#spice-option');
 eq(await txt(p,'#weight-total'),sum);assert.match(await txt(p,'#cost'),/специями/);
 await click(p,'#add');await step(p,0);eq(await p.locator('[data-order-id=p16]').count(),1);
 await closeModal(p);assert.ok(!(await txt(p,'#cost')).includes('специями'));await p.finish()
});
await run('T06 search',async()=>{
 const p=await page(390,844);await p.go('index.html');await click(p,'.fc-find');
 await see(p,'.fc-examples button');await p.keyboard.press('Tab');await p.keyboard.press('Tab');
 eq(await p.evaluate(()=>document.activeElement.closest('.fc-examples')!=null),true);await p.keyboard.press('Escape');eq(await p.locator('#menu').isVisible(),true);eq(await p.locator('.fc-examples').isVisible(),false);
 await p.keyboard.press('Escape');await click(p,'.fc-find');
 await p.locator('.fc-examples button').first().tap();await see(p,'.advice-pick');eq(await p.locator('.advice-pick').count(),4);
 assert.match(await txt(p,'#search-advice'),/2,5 кг.*5 кг/s);
 await p.fill('#catalog-search','');eq(await p.locator('.advice-pick').count(),4);
 await see(p,'.market-tools .fc-examples');await p.locator('.market-tools .fc-examples button').last().press('Enter');
 await see(p,ready);assert.match(await txt(p,'#catalog-status'),/16\/20/);
 await p.fill('#catalog-search','кревтки');await p.press('#catalog-search','Enter');assert.ok(await p.locator(ready).count()>=2);
 await p.fill('#catalog-search','алдййййф');eq(await p.locator('#product-request').isVisible(),false);await p.press('#catalog-search','Enter');await see(p,'#product-request');await click(p,'#catalog-reset');await see(p,ready);
 await p.press('#catalog-search','Enter');await see(p,'#product-request');await click(p,'#catalog-reset');await p.fill('#catalog-search','икра');await p.press('#catalog-search','Enter');await p.selectOption('#catalog-sort','price-asc');
 await click(p,'.product-link');await see(p,'#name');await p.goBack();await see(p,ready);eq(await val(p,'#catalog-search'),'икра');eq(await val(p,'#catalog-sort'),'price-asc');
 await p.finish()
});
await run('T07 units',async()=>{
 const p=await page(375,670);await p.go('krevetki.html');await see(p,ready);
 await p.selectOption('#catalog-sort','unit-asc');assert.ok(p.url().includes('sort=unit-asc'));
 const selected='[data-product-id="p123"]';await see(p,selected);
 assert.match(await txt(p,selected),/3,18/);
 const sel=p.locator(selected+' select');
 const top=async selector=>p.locator(selector).evaluate(el=>el.getBoundingClientRect().top);
 await sel.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));await sleep(200);
 const t=await top(selected);
 await sel.selectOption('p124');const changed='[data-product-id="p124"]';
 assert.ok(Math.abs(await top(changed)-t)<4,'restored top');
 assert.ok(await p.locator(changed+' select').evaluate(el=>el===document.activeElement));
 const ids=await p.locator(ready).evaluateAll(els=>els.map(el=>el.dataset.productId));
 const data=JSON.parse(fs.readFileSync('catalog-data.json','utf8')).products;
 const {per100}=require('../pricing.js');const values=ids.map(id=>per100(data.find(x=>x.id===id)));
 assert.deepEqual(values,values.slice().sort((a,b)=>a-b));const height=await p.locator(changed).evaluate(el=>el.offsetHeight);
 await click(p,changed+' .product-add');await see(p,changed+' .product-stepper');
 eq(await p.locator(changed).evaluate(el=>el.offsetHeight),height);
 assert.ok(await p.locator(changed+' .product-stepper-button:last-child').evaluate(el=>el===document.activeElement));
 await click(p,changed+' .product-link');await see(p,'#name');await p.goBack();await see(p,changed);await sleep(240);
 eq(await val(p,'#catalog-sort'),'unit-asc');assert.ok(Math.abs(await top(changed)-t)<10,'restored catalog');
 await click(p,'.fc-header .order-open');await step(p,0);eq(await p.locator('[data-order-id="p124"]').count(),1);await p.finish()
});

if(!live)await run('T08 confirmed purchases',async()=>{
 const p=await page(390,844,{route:fakeOrders([],[],{history:true})});await p.go('index.html');
 eq(await p.locator('.fc-repeat-tabs').isVisible(),false);
 async function set(items){
  await p.evaluate(rows=>{window.fishCityCustomer=rows&&{confirmedItems:()=>Promise.resolve(rows)};
    window.dispatchEvent(new Event('fishcity:customerchange'))},items)
 }
 const row={status:'confirmed',productId:'p9',quantity:2.5,price:5};
 await set([row,row,{...row,quantity:1},{...row,productId:'u7'},{...row,productId:'p144',roe:'missing'},{...row,productId:'p8',status:'draft'}]);
 await click(p,'.fc-repeat-tabs button:last-child');eq(await p.locator('.fc-repeat article').count(),3);
 eq(await val(p,'.fc-repeat input'),'2,5');assert.match(await txt(p,'.fc-repeat .product-price'),/355/);
 eq(await p.locator('.fc-repeat button').count(),1);
 assert.ok((await txt(p,'.fc-repeat')).includes('Выбрать другой вариант'));
 await click(p,'.fc-repeat button');await click(p,'.fc-repeat button');await step(p,0);eq(await val(p,'.order-quantity-input'),'2,5');
 await closeModal(p);
 await set([{...row,productId:'p78',quantity:1}]);await click(p,'.fc-repeat-tabs button:last-child');
 eq(await p.locator('.fc-repeat article').count(),1);assert.ok(!await p.locator('.fc-repeat a[href*="p9."]').count());
 await set(null);eq(await p.locator('.fc-repeat article').count(),0);
 await set([]);eq(await p.locator('.fc-repeat-tabs').isVisible(),false);
 await set([row]);await p.context().setOffline(true);await sleep(100);eq(await p.locator('.fc-repeat-tabs').isVisible(),false);
 await p.finish()
});
async function swipe(p,dx,dy=0,x=dx<0?265:85){
 const {y,height}=await p.locator('.hero-stage').boundingBox();
 const client=await p.context().newCDPSession(p);
 const send=(type,t)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:t===null?[]:[{x:x+t*dx,y:y+height*.6+t*dy}]});
 await send('touchStart',0);for(let i=1;i<=8;i++){await send('touchMove',i/8);await sleep(12)}
 await send('touchEnd',null);await client.detach();await sleep(320);
}
await run('T09 mobile gestures',async()=>{
 const p=await page(390,844);await p.go('index.html');await sleep(150);
 const scene=async(i)=>{await p.waitForFunction(k=>document.querySelector('.hero-scene.is-active').dataset.heroScene===String(k),i);
 assert.ok((await p.locator('#hero-cta').getAttribute('href')).endsWith(['products/p7.html','ryba.html','krevetki.html'][i]));
 eq(await txt(p,'#hero-position'),'0'+(i+1)+' / 03')};
 await swipe(p,-113);await scene(1);await swipe(p,129);await scene(0);await swipe(p,120);await scene(2);
 await swipe(p,-15);await scene(2);await swipe(p,66,0,5);await scene(2);
 await swipe(p,-120);await scene(0);
 await swipe(p,2,-156);await scene(0);assert.ok(await p.evaluate(()=>scrollY>50));
 await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
 await p.locator('.hero-next').dblclick({delay:38});await scene(2);
 eq(await p.locator('.hero-next').evaluate(el=>document.activeElement===el),true);
 await click(p,'[data-orbit="4"]');await click(p,'[data-orbit="2"]');await sleep(350);
 assert.match(await p.locator('#orbit-image').getAttribute('src'),/crab/);
 await p.keyboard.press('ArrowRight');eq(await txt(p,'#orbit-title').then(x=>x.toLowerCase()),'креветки');
 await p.evaluate(()=>{for(let i=0;i<3;i++)document.querySelector('#more').click()});
 eq(await val(p,'#guests'),'7');assert.match(await txt(p,'#side-choice'),/3,5/);assert.match(await txt(p,'#main-choice'),/7/);
 await sleep(490);eq(await p.locator('.cooker-v4-piece').count(),7);assert.ok(await p.locator('#cooker-v4-drop').isHidden());
 await click(p,'#more');await p.emulateMedia({reducedMotion:'reduce'});await sleep(40);assert.ok(await p.locator('#cooker-v4-drop').isHidden());
 await click(p,'[data-kind=live]');await click(p,'#more');assert.ok(await p.locator('#cooker-v4-drop').isHidden());await noOverflow(p);
 await p.finish()
});
if(!live)await run('T09 late decode & failure',async()=>{
 let failures=0;
 const p=await page(390,844,{route:async(r,url)=>{
 if(url.endsWith('/assets/optimized/fish-cutout.webp')){
  const index=failures++;await sleep(750);if(index<2)await r.abort();else await r.fulfill({path:'assets/optimized/fish-cutout.webp'});return true
 }
 return false}});
 await p.go('index.html');await click(p,'.hero-next');eq(await p.locator('#hero-cta').getAttribute('href'),'products/p7.html');
 await click(p,'.hero-next');await p.waitForSelector('.hero-scene.is-active[data-hero-scene="2"]');await sleep(820);
 eq(await txt(p,'#hero-position'),'03 / 03');
 await click(p,'.hero-prev');await p.waitForFunction(()=>document.querySelector('#hero-status').textContent.includes('загрузилось'));
 eq(await txt(p,'#hero-position'),'03 / 03');await click(p,'.hero-prev');await p.waitForSelector('.hero-scene.is-active[data-hero-scene="1"]');
 await p.finish()
});

for(const [w,h] of [[320,568],[375,670],[390,844],[430,932],[844,390],[768,1024],[1000,800],[1001,800],[1440,900]])await run('T10 '+w+'x'+h,async()=>{
 const p=await page(w,h);
 await p.go('index.html');await noOverflow(p);await sleep(70);
 if(w<500){
  const ys=await p.locator('#product-grid .product-price').evaluateAll(els=>els.map(e=>e.offsetTop));eq(ys[0],ys[1]);eq(ys[2],ys[3]);
 }
 await p.go('products/p7.html?weight=2.5');await see(p,'#add:enabled');await noOverflow(p);
 await p.fill('#quantity','999');await noOverflow(p);await p.fill('#quantity','2,5');
 if(w<500){
  await click(p,'[data-dot="1"]');await sleep(400);await click(p,'.size[data-id=p15]');await sleep(180);
  assert.ok(await p.locator('#grade-photo').evaluate(el=>el.getBoundingClientRect().left>=0&&el.getBoundingClientRect().right<=innerWidth&&el.complete));
  await shot(p,w+'-grade');
 }
 await click(p,'[data-open=compare]');await see(p,'#compare');
 eq(await p.locator('#compare').evaluate(x=>x.scrollWidth<=x.clientWidth+1),true);
 for(const key of ['Tab','Shift+Tab']){await p.keyboard.press(key);assert.ok(await p.evaluate(()=>document.getElementById('compare').contains(document.activeElement)))}
 await p.keyboard.press('Escape');await p.waitForFunction(()=>!history.state?.fcCompare);await sleep(80);
 eq(await p.evaluate(()=>document.activeElement.dataset.open),'compare');
 await click(p,'#add');await step(p,0);await noOverflow(p);
 assert.ok(await p.locator('#order-dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
 await closeModal(p);
 await p.go('krevetki.html');await see(p,ready);await noOverflow(p);await p.selectOption('#catalog-sort','unit-asc');
 const first=p.locator(ready).first();const height=await first.evaluate(el=>el.offsetHeight);
 await first.locator('button.product-add').click();await noOverflow(p);eq(await first.evaluate(el=>el.offsetHeight),height);
 await p.finish()
});
// One long name must not push the controls below those in its neighbour.
async function checkCardRows(p) {
 const offsets=await p.locator(ready).evaluateAll(cards=>{
  const issues=[];
  for(let i=1;i<cards.length;i+=2){
   const left=cards[i-1],right=cards[i];
   for(const selector of ['.market-cover','.product-title','.fish-size-label','.market-variant','.fish-estimate',
     '.market-spec>.market-meta:not(:only-child)','.rate','.product-order','.product-add:not([hidden]),.product-stepper:not([hidden])']){
    const a=left.querySelector(selector),b=right.querySelector(selector);
    if(a&&b&&Math.abs(a.getBoundingClientRect().top-b.getBoundingClientRect().top)>1)
     issues.push([left.dataset.productId,right.dataset.productId,selector]);
   }
  }
  return issues;
 });
 assert.deepEqual(offsets,[]);
 await noOverflow(p);
}
await run('T10 mobile card rows',async()=>{
 const p=await page(375,812);
 for(const name of ['zhivaya-ryba','krevetki','ikra','catalog']){
  await p.go(name+'.html');await see(p,ready);
  while(await p.locator('#catalog-more').isVisible())await click(p,'#catalog-more');
  for(const width of [320,375,390,430]){
   await p.setViewportSize({width,height:812});await checkCardRows(p);
  }
  if(name==='zhivaya-ryba'){
   const card=p.locator(ready).first();
   await card.locator('select').selectOption({index:1});await checkCardRows(p);
   await card.locator('summary').click();await checkCardRows(p);
   await card.locator('.product-add').click();await checkCardRows(p);
  }
 }
 await p.finish();
});
await run('T10 text resize and rotation',async()=>{
 const p=await page(390,844,{route:fakeOrders([],[])});
 for(const slug of ['index','krevetki','products/p9']){
  await p.go(slug+'.html');
  if(slug==='krevetki'){
   await p.focus('#catalog-search');await p.locator('#catalog-search').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
   await shot(p,'390-search-examples')
  }
  await p.addStyleTag({content:'html:root{font-size:200%!important}'});
  await sleep(100);
  const bad=await p.evaluate(()=>Array.from(document.querySelectorAll('body *')).filter(el=>{const r=el.getBoundingClientRect();return r.right>innerWidth+2&&r.width&& !el.closest('.fc-section-strip,.shots,.recs,.hero,.fc-materials,.orbit-wheel')}).map(e=>e.tagName+'.'+e.className).slice(0,12));
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),slug+' scroll overflow '+bad);
  if(slug.includes('/')){
    await p.fill('#quantity','2,5');await click(p,'#add');await step(p,0);
    await submit(p);await step(p,1);
    await p.fill('#co-address','Тестовый адрес 1');
    await p.setViewportSize({width:844,height:390});await sleep(220);eq(await val(p,'#co-address'),'Тестовый адрес 1');
    await p.fill('#co-note','Проверка');await submit(p);eq(await p.evaluate(()=>document.activeElement.id),'co-phone');
    await p.fill('#co-phone','291111111');await submit(p);await step(p,2);
    await p.setViewportSize({width:390,height:844});await sleep(180);await shot(p,'390-zoom-cart')
  }
 }
 await p.finish()
});
await run('T10 layout and effect costs',async()=>{
 const p=await page(390,844);await p.go('index.html');
 const client=await p.context().newCDPSession(p);await client.send('Performance.enable');
 const metrics=async()=>Object.fromEntries((await client.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
 await click(p,'.hero-next');await p.waitForSelector('.hero-scene.is-active[data-hero-scene="1"]');await sleep(32);
 const a=await metrics();await sleep(190);const b=await metrics();
 console.log('banner layout passes while animating',b.LayoutCount-a.LayoutCount);
 await p.go('krevetki.html');await see(p,ready);
 await p.evaluate(()=>{const cards=document.querySelectorAll('#catalog-grid .product-card');window.mutations=0;new MutationObserver(m=>window.mutations+=m.length).observe(document.querySelector('#catalog-grid'),{childList:true});cards[0].querySelector('.product-add').click()});
 await sleep(30);const c=await metrics();await sleep(120);const d=await metrics();
 console.log('counter layout passes after commit',d.LayoutCount-c.LayoutCount);
 eq(await p.evaluate(()=>window.mutations),0);await client.detach();await p.finish()
})
await run('T04 offline storage & T05 large input',async()=>{
 const p=await page(320,568);
 await p.addInitScript(()=>{Object.defineProperty(window,'sessionStorage',{get(){throw Error('No session storage')}})});
 await p.go('index.html?guests=7&kind=live');eq(await val(p,'#guests'),'7');
 assert.match(await p.locator('#side-choice').getAttribute('href'),/p6.html/);await click(p,'#more');
 await p.reload();await see(p,'#guests');eq(await val(p,'#guests'),'8');
 await p.go('products/p15.html?weight=999');await see(p,'#add:enabled');
 assert.ok(await p.evaluate(()=>document.documentElement.clientWidth>=document.documentElement.scrollWidth));
 await p.go('products/p6.html');await see(p,'#add:enabled');await p.fill('#quantity','0,5');await p.check('#spice-option');
 await noOverflow(p);await p.finish()
});
await run('T03 focus and filters on close',async()=>{
 const p=await page(390,844);
 await p.go('catalog.html');await see(p,ready);
 if(await p.locator('#catalog-more').isVisible())await click(p,'#catalog-more');
 const count=await p.locator(ready).count();
 await p.evaluate(()=>window.scrollTo({top:1650,behavior:'instant'}));await sleep(170);
 const top=await p.evaluate(()=>scrollY);
 await p.evaluate(()=>document.querySelector('.fc-header .order-open').click());await see(p,'#order-title');
 await p.keyboard.press('Escape');await p.waitForFunction(()=>!history.state?.fcCart);
 await sleep(120);eq(await p.locator(ready).count(),count);
 assert.ok(Math.abs(top-await p.evaluate(()=>scrollY))<3);
 await p.finish()
});}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
