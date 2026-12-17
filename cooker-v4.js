(() => {
 'use strict';
 const scene=document.querySelector('[data-cooker-v4]');
 if(!scene)return;
 const stage=scene.querySelector('.cooker-v4-stage');
 const pile=document.getElementById('cooker-v4-pile');
 const drop=document.getElementById('cooker-v4-drop');
 const falling=drop.querySelector('.cooker-v4-falling');
 const splash=document.getElementById('cooker-v4-splash');
 const label=document.getElementById('cooker-v4-guests');
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const root=new URL('.',document.currentScript.src);
 const mobileLayout=matchMedia('(max-width: 700px)');
 const cookingDetails=scene.querySelector('.cooker-v5-details');
 function syncDetails(){if(cookingDetails)cookingDetails.open=!mobileLayout.matches;}
 syncDetails();mobileLayout.addEventListener('change',syncDetails);
 let effects=[],lastCount=4,sequence=0,fallingActive=false,queuedCount=null;
 const positions=[
  [18,50,82],[42,48,94],[66,50,80],[83,52,99],
  [30,62,102],[54,62,86],[75,64,98],[45,30,89]
 ];
 function render(count){
  const nodes=positions.slice(0,Math.min(count,8)).map(([x,y,angle])=>{
   const image=document.createElement('img');
   image.src=new URL('assets/optimized/crayfish-single.webp',root).href;image.alt='';image.className='cooker-v4-piece';
   image.style.setProperty('--piece-x',x+'%');image.style.setProperty('--piece-y',y+'%');image.style.setProperty('--piece-angle',angle+'deg');
   return image;
  });
  pile.replaceChildren(...nodes);
 }
 function cancel(){sequence++;effects.forEach(effect=>effect.cancel());effects=[];drop.hidden=true;fallingActive=false;queuedCount=null;}
 function update(count,previous,valid){
  scene.classList.toggle('is-invalid',!valid);
  if(!valid){cancel();render(lastCount);return;}
  label.textContent='Гостей за столом: '+count;
  if(fallingActive&&count>previous&&!motion.matches){lastCount=count;queuedCount=count;return;}
  cancel();lastCount=count;
  if(count<=previous||motion.matches){render(count);return;}
  const token=sequence;drop.hidden=false;fallingActive=true;
  const target=positions[Math.min(count,8)-1];
  const stageBox=stage.getBoundingClientRect(),pileBox=pile.getBoundingClientRect();
  const targetX=pileBox.left-stageBox.left+pileBox.width*target[0]/100;
  const targetY=pileBox.top-stageBox.top+pileBox.height*target[1]/100;
  drop.style.left=(targetX/stageBox.width*100)+'%';
  splash.style.left=(targetX/stageBox.width*100)+'%';
  splash.style.top=(targetY/stageBox.height*100)+'%';
  const landing=targetY-drop.getBoundingClientRect().height/2;
  const finalScale=pileBox.height*1.3/drop.offsetHeight;
  const finalPose=`translate(-50%,${landing}px) rotate(${target[2]}deg) scale(${finalScale})`;
  const options={duration:1150,easing:'cubic-bezier(.25,.4,.35,1)',fill:'forwards'};
  const lift=stageBox.width<=260?Math.min(12,stageBox.height*.08):stageBox.height*.28;
  const move=drop.animate([
   {opacity:0,transform:`translate(-50%,${-lift}px) rotate(-18deg) scale(.72)`},
   {offset:.18,opacity:1,transform:`translate(-50%,${-.65*lift}px) rotate(4deg) scale(.84)`},
   {offset:.72,opacity:1,transform:`translate(-50%,${landing-3}px) rotate(${target[2]-7}deg) scale(${finalScale*1.07})`},
   {opacity:1,transform:finalPose}
  ],options);
  const colour=falling.animate([
   {filter:'hue-rotate(78deg) saturate(.56) brightness(.78)'},
   {offset:.65,filter:'hue-rotate(78deg) saturate(.56) brightness(.78)'},
   {offset:.92,filter:'hue-rotate(0deg) saturate(1) brightness(1)'},
   {filter:'hue-rotate(0deg) saturate(1) brightness(1)'}
  ],{duration:1150,easing:'ease-in-out',fill:'forwards'});
  effects.push(move,colour);
  const ripple=splash.animate([{offset:0,opacity:0,transform:'translate(-50%,-50%) scale(.5)'},{offset:.62,opacity:0,transform:'translate(-50%,-50%) scale(.5)'},{offset:.76,opacity:.85,transform:'translate(-50%,-50%) scale(2)'},{opacity:0,transform:'translate(-50%,-50%) scale(5)'}],{duration:1450,easing:'ease-out'});
  effects.push(ripple);
  move.onfinish=()=>{
   if(token!==sequence)return;
   const pending=queuedCount;queuedCount=null;
   render(count);drop.hidden=true;effects.forEach(effect=>effect.cancel());effects=[];fallingActive=false;
   if(pending!==null&&pending!==count)update(pending,count,true);
  };
 }
 const raw=document.getElementById('guests')?.value||'4';const initial=/^\d{1,3}$/.test(raw)&&Number(raw)>0?Number(raw):4;
 lastCount=initial;render(initial);label.textContent='Гостей за столом: '+initial;
 document.addEventListener('fishcity:guests',event=>{
  const data=event.detail||{};
  if(!data.valid){update(lastCount,lastCount,false);return;}
  if(!Number.isInteger(data.count)||data.count<1||data.count>999)return;
  update(data.count,Number.isInteger(data.previous)?data.previous:lastCount,true);
 });
 motion.addEventListener('change',()=>{cancel();render(lastCount);});
 for(const path of ['assets/optimized/crayfish-single.webp','assets/optimized/crayfish-live-v4.webp']){const image=new Image();image.src=new URL(path,root).href;}
})();
