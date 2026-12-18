"""Build customer-facing guides and scoped product selections from approved copy."""
import json
from html import escape as e
from pathlib import Path
from decimal import Decimal as D
import structured_data as ld

PAGES = json.loads(Path(__file__).with_suffix('.json').read_text(encoding="utf-8"))
GUIDES = {k:v for k,v in PAGES.items() if v.get('article')}
COLLECTIONS = {k:v for k,v in PAGES.items() if not v.get('article')}

def members(key, products):
    def includes(p):
        if key == 'forel':
            return p["category"] in ('zhivaya-ryba','ohlazhdennaya-ryba','zamorozhennaya-ryba','stejki-i-file') and 'форел' in p['title'].lower()
        if key in ('krasnaya-ikra','chernaya-ikra'):
            return p['category']=='ikra' and (('admiral' in p['title'].lower()) == (key=='chernaya-ikra'))
        return p['category']==key
    return {k:p for k,p in products.items() if p["available"] and includes(p)}

def examples(products):
    def price(key):
        return D(str(products[key]["price"]))
    def fmt(x):
        return f'{x:.2f}'.replace('.',',')
    small,large,trout,shrimp=map(price,['p74','p75','p35','p120'])
    diff=2*small-large
    savings=(f'Если нужны ровно 200 г, большая банка обойдётся на {fmt(diff)} BYN дешевле двух маленьких.' if diff>0 else '')
    return dict(small=fmt(small),large=fmt(large),half=fmt(large/2),difference=savings,
                trout=fmt(trout),trout_low=fmt(trout*D('0.8')),trout_high=fmt(trout*D('1.2')),
                shrimp=fmt(shrimp),shrimp_kg=fmt(2*shrimp))

def anchor(key,label,style=""):
    return f'<a href="{key}.html" class="{style}">{e(label)}</a>'

def related(key):
    parent=PAGES.get(key,{}).get('parent',key)
    keys=[k for k,v in PAGES.items() if k!=key and not (key=="chernaya-ikra" and k in GUIDES) and (parent=='catalog' or
          v['parent']==parent or (key in ('varenye-raki','zhivye-raki') and v['parent']=='raki'))]
    if not keys:
        return ''
    links=''.join(anchor(k,PAGES[k]['label'],'fc-guide-link' if k in GUIDES else 'fc-range-link') for k in keys)
    return f'<nav aria-label="Подборки и советы" class="fc-explore market-wrap">{links}</nav>'

def selection_guide(key,products):
    data=COLLECTIONS[key]
    paragraphs=''.join(f'<article><h3>{e(h)}</h3><p>{e(body.format(**examples(products)))}</p></article>'
                       for h,body in data['paragraphs'])
    return (f'<section class="landing-guide"><div class="wrap"><h2>Что учесть при выборе</h2>'
            f'<div class="landing-guide-grid">{paragraphs}</div>'
            '<p class="fc-delivery-ref"><a href="dostavka.html">Доставка по Минску и Беларуси</a></p></div></section>')

def reading(key,products,seo,pages):
    data=GUIDES[key]
    parent=data['parent']
    photo=products[data['items'][0]]['image']
    fragments=[]
    for i,(heading,body) in enumerate(data['paragraphs']):
        fragments.append(f'<h2>{e(heading)}</h2><p>{e(body.format(**examples(products)))}</p>')
        if parent=='raki' and i==1:
            rows=''.join(f'<tr><th scope="row">{weight} г</th><td>≈ {n} шт.</td></tr>' for weight,n in
                         zip(['20–40','40–60','60–80','80–100','100+'],[35,20,15,12,9]))
            fragments.append('<table><thead><tr><th scope="col">Вес одного рака</th><th scope="col">В 1 кг</th></tr></thead>'
                             f'<tbody>{rows}</tbody></table>')
    items=[]
    for sku in data["items"]:
        p=products[sku]
        if not p['available']:
            continue
        label=seo[sku]['title'].split(' |')[0].split(' с доставкой')[0].split(' в Минске')[0]
        items.append(f'<a href="products/{sku}.html"><img src="{e(p["image"])}" width="88" height="70" loading="lazy" alt=""><span>{e(label)}</span></a>')
    cta={'ikra':('krasnaya-ikra.html','Выбрать красную икру'),'krevetki':('krevetki.html','Выбрать креветки'),
         'raki':('index.html#calculator','Рассчитать на компанию')}[parent]
    title=e(data['heading'])
    html=f"""<article class="fc-story">
      <div class="market-mast"><div class="market-wrap story-head">
        <div><nav class="market-crumbs" aria-label="Хлебные крошки"><a href="index.html">Главная</a>
          <a href="{parent}.html">{pages[parent][0]}</a><span aria-current="page">Советы</span></nav>
          <h1>{title}</h1><p>{e(data['lead'])}</p></div>
        <img src="{e(photo)}" width="640" height="427" fetchpriority="high" alt="">
      </div></div>
      <div class="market-wrap story-layout">
        <div class="story-body">{''.join(fragments)}
          <a class="market-primary" href="{cta[0]}">{cta[1]}</a>
        </div>
        <aside aria-label="Товары из статьи"><h2>Товары из статьи</h2>{''.join(items)}</aside>
      </div>
    </article>"""
    crumbs=[('index','Главная'),(parent,pages[parent][0]),(key,data['label'])]
    main={'@type':'Article','@id':ld.url(key)+'#article','url':ld.url(key),'headline':data['heading'],
          'description':data['lead'],'image':[ld.BASE+photo],'inLanguage':'ru-BY','mainEntityOfPage':{'@id':ld.url(key)+'#page'},
          'author':{'@id':ld.SHOP},'publisher':{'@id':ld.SHOP}}
    return html,crumbs,main
