const sharp=require('sharp'),fs=require('fs'),path=require('path')
const widths=new Map()
function add(file,w){widths.set(file,Math.max(w,widths.get(file)||0))}
for(let p of require('../catalog-data.json').products) if(p.image)add(p.image,360)
for(let item of Object.values(require('../scripts/gallery.json')).flat())add(item.file,220)
for(let f of ['dish','live'])add('assets/photos/'+f+'.webp',360)
add('assets/photos/p146-heart.jpg',220)
for(let f of fs.readdirSync('assets/optimized').filter(x=>x.endsWith('.webp'))){
 if(/^(crayfish-(cutout|single|live-v4)|fish-cutout|crab-cutout|shrimp-cutout-v4|roe-cutout-v4|dill-sprig)\./.test(f))add('assets/optimized/'+f,f==='crayfish-cutout.webp'?600:f==='crayfish-single.webp'?240:360)
}
;(async()=>{for(let [file,w] of widths){
 const to=file.replace('assets/','assets/small/').replace(/\.jpg$/,'.webp');fs.mkdirSync(path.dirname(to),{recursive:true})
 await sharp(file).resize({width:w,withoutEnlargement:true}).webp({quality:80,effort:5}).toFile(to)
}})()
