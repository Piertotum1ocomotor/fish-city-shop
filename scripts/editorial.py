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
    small,large,trout=map(price,['p74','p75','p35'])
    diff=2*small-large
    savings=(f'Если нужны ровно 200 г, большая банка обойдётся на {fmt(diff)} BYN дешевле двух маленьких.' if diff>0 else '')
    return dict(difference=savings,
                trout=fmt(trout),trout_low=fmt(trout*D('0.8')),trout_high=fmt(trout*D('1.2')))

def anchor(key,label,style=""):
    return f'<a href="{key}.html" class="{style}">{e(label)}</a>'

def money(value):
    return format(D(str(value)).quantize(D('.01'), rounding='ROUND_HALF_UP'), 'f').replace('.',',')

def full_image(p):
    return p.get('imageFull') or p['image']

def feature(key, products, crumbs):
    d=COLLECTIONS[key]
    choices=[]
    for i,row in enumerate(d['skus']):
        for j,number in enumerate(row):
            sku='p'+str(number)
            p=products[sku]
            assert sku in members(key,products),sku
            price=D(str(p['price']))
            qty=D('0.5') if number in (49,59) else D(1)
            amount=money(price*qty)
            name=d['names'][i]
            note=d['notes'][i] if isinstance(d['notes'],list) else d['notes']
            if d['sizes']:
                name+=' · '+d['sizes'][j]
            grams=int(d['sizes'][j].split()[0]) if key.endswith('ikra') else 1
            note=note.format(n=grams//10,price=money(price),rate=money(price*10/grams))
            if number in (35,24,26,18,19):
                low,high=('0.8','1.2') if number==35 else (j+1,j+2)
                amount='–'.join(money(price*D(x)) for x in (low,high))
            choices.append(dict(sku=sku,qty=str(qty),amount=amount+' BYN',name=name,note=note,
                                src=p['image'],large=full_image(p),link=f'products/{sku}.html?section={key}&qty={qty}'))
    def buttons(title,opts):
        if not opts:
            return ''
        group=''.join(f'<button type="button" aria-pressed="{str(i==0).lower()}">{e(o)}</button>' for i,o in enumerate(opts))
        return f'<div class="catch-group" role="group" aria-label="{title}">{group}</div>'
    item=choices[0]
    variants=e(json.dumps(choices,ensure_ascii=False,separators=(',',':')))
    html=f"""<section class="catch {key}" data-picks="{variants}" aria-labelledby="catalog-title">
      <div class="market-wrap catch-grid">
        <nav class="market-crumbs" aria-label="Хлебные крошки"><a href="index.html">Главная</a>{crumbs}</nav>
        <div class="catch-pitch"><h1 id="catalog-title">{e(d['heading'])}</h1><p>{e(d['lead'])}</p></div>
        <div class="catch-image"><img src="{item['src']}" srcset="{item['src']} 640w, {item['large']} 1280w" sizes="(max-width:740px) 100vw, 50vw" alt="{item['name']}" fetchpriority="high"></div>
        <div class="catch-shop">
          <div class="catch-switch" hidden>{buttons(d['topic'],d['choices'])}{buttons(d['measure'],d['sizes'])}</div>
          <div class="catch-result" aria-live="polite" aria-atomic="true">
            <a href="{e(item['link'])}">{item['name']}</a><span>{item['note']}</span><strong>{item['amount']}</strong>
          </div>
          <div class="catch-actions"><button hidden type="button" data-fast-buy="{item['sku']}" data-count="{item['qty']}">В корзину</button>
          <a href="#catalog">Все варианты ↓</a></div>
        </div>
      </div>
    </section>"""
    return html,item['large']

def related(key,products):
    if key=='catalog':
        keys=['forel','kraby','krasnaya-ikra','stejki-i-file','chernaya-ikra','zhivaya-ryba']
    elif key in GUIDES:
        keys={'ikra':['krasnaya-ikra','chernaya-ikra'],'krevetki':[],'raki':[]}[GUIDES[key]['parent']]
    else:
        parent=PAGES[key]['parent'] if key in PAGES else ('raki' if key.endswith('-raki') else key)
        keys=[k for k,v in PAGES.items() if v['parent']==parent and k!=key and not (key=='chernaya-ikra' and k in GUIDES)]
    if not keys:
        return ''
    links=[]
    for k in keys:
        d=PAGES[k]
        article=k in GUIDES
        sku='p'+str(d['cover'] if article else d['skus'][0][0])
        img=products[sku]['image']
        title=d['heading'] if article else d['label']
        hint='Читать статью' if article else d['prompt']
        css='fc-guide-link' if article else 'fc-range-link'
        links.append(f'<a href="{k}.html" class="{css}"><img src="{img}" loading="lazy" width="110" height="80" alt=""><span><b>{e(title)}</b>{e(hint)}</span></a>')
    return f'<nav aria-label="Подборки и советы" class="fc-explore market-wrap" data-total="{len(keys)}">{"".join(links)}</nav>'

def selection_guide(key,products):
    d=COLLECTIONS[key]
    text=''.join(f'<div><h3>{e(h)}</h3><p>{e(body.format(**examples(products)))}</p></div>' for h,body in d['paragraphs'])
    special={
      'krasnaya-ikra':('p156','Три вида в одной коробке','Три банки по 100 г для дегустации за общим столом.'),
      'chernaya-ikra':('p94','Начните с 30 г','Небольшая банка Premium на три порции по 10 г.'),
      'forel':('p38','На большой стол','Охлаждённая потрошёная форель весом 4–5 кг.'),
      'zhivaya-ryba':('p25','Для небольшой духовки','У радужной форели есть и меньший размер, от 800 г до 1,2 кг.'),
      'kraby':('p107','Попробуйте краба-стригуна','Конечности опилио для тех, кто любит разбирать краба за столом.'),
      'stejki-i-file':('p54','А если рыбу-меч?','Другая идея для гриля — стейки на коже без кости, 400 г в упаковке.')
    }
    sku,title,body=special[key]
    p=products[sku]
    section=key if sku in members(key,products) else p['category']
    assert p['available']
    return f"""<section class="market-wrap catch-more"><a href="products/{sku}.html?section={section}">
       <img src="{p['image']}" alt="" loading="lazy"><div><h2>{title}</h2><p>{body}</p>
       <b>{money(p['price'])} BYN / {p['unit']} →</b></div></a>
       <div class="catch-tips">{text}<a href="dostavka.html">Доставка по Минску и Беларуси →</a></div></section>"""

def reading(key,products,seo,pages):
    data=GUIDES[key]
    parent=data['parent']
    photo=full_image(products['p'+str(data['cover'])])
    def price(n, factor=1):
        return money(D(str(products['p'+str(n)]['price']))*D(str(factor)))
    def link(n,label):
        return f'<a href="products/p{n}.html">{label}</a>'
    def table(titles, rows):
        heads=''.join(f'<th scope="col">{col}</th>' for col in titles)
        cells=''.join(f'<tr><th scope="row">{row[0]}</th><td>{row[1]}</td><td>{row[2]}</td></tr>' for row in rows)
        return f'<table><thead><tr>{heads}</tr></thead><tbody>{cells}</tbody></table>'
    def tip(n,label,text):
        return f'<a class="read-tip" href="products/p{n}.html"><img src="{products["p"+str(n)]["image"]}" width="166" height="128" alt="" loading="lazy"><span><b>{label}</b>{text}<strong>{price(n)} BYN / {products["p"+str(n)]["unit"]} →</strong></span></a>'
    if parent=='ikra':
        # The same serving example is used in the red roe selector.
        sizes=table(('Горбуша','Банка, BYN','За 100 г, BYN'),[(link(n,f'{g} г'),price(n),price(n,D(100)/g)) for n,g in [(74,100),(75,200),(77,250),(76,500)]])
        sections=[
            ('На сколько хватит одной банки?',f"""<p>Представьте десять тарталеток на блюде. С тонким слоем икры по 10 г вы как раз израсходуете стограммовую банку. Для щедрой подачи по 15 г потребуется 150 г. Из банки 200 г останется ещё 50 г — хватит на пять небольших бутербродов.</p>
            <blockquote>Число закусок × граммы икры на одну закуску = вес покупки.</blockquote>
            <p>Можно сначала наполнить одну тарталетку, взвесить порцию и умножить результат на количество гостей. Тогда размер самой тарталетки уже учтён.</p>"""),
            ('Одна большая или две поменьше?',f"""<p>Сравним четыре фасовки икры горбуши. В последнем столбце цена банки разделена на её вес в граммах и умножена на 100.</p>{sizes}
            <p>{e(examples(products)['difference'])} Две маленькие удобны, если планируете накрывать стол дважды и хотите открыть вторую банку позже.</p>
            <p>Обратите внимание на тару. Здесь 100, 200 и 250 г продаются в стекле, а 500 г — в пластике. Если достаточно 100 г, стоимость всей покупки важнее низкой цены за грамм.</p>"""),
            ('Как устроить дегустацию',f"""<p>Возьмите одинаковые банки по 100 г. В каталоге есть {link(74,'горбуша')}, {link(81,'кета')} и {link(87,'нерка')}. Разложите три вида на одинаковых кусочках хлеба и подпишите тарелки. По 10 г на кусочек — и у десяти гостей будет по три разных закуски.</p>{tip(156,'Для подарка','Три банки по 100 г в коробке')}""")]
        cta=('krasnaya-ikra.html','Сравнить банки икры')
    elif parent=='krevetki':
        sizes=table(('Ваннамей','Вес пачки','За 1 кг, BYN'),[(link(n,a),b,price(n,c)) for n,a,b,c in [(118,'21/25 в панцире','500 г',2),(120,'16/20 в панцире','500 г',2),(122,'16/20 очищенные','1 кг',1)]])
        sections=[
            ('Для салата, пасты или гриля?',tip(119,'В салат','Очищенные 26/30, 500 г. Удобно смешать с нарезанными овощами.')+
            tip(122,'В пасту','Ваннамей 16/20, 1 кг. Хвост и панцирь уже сняты, за столом не придётся откладывать вилку.')+
            tip(120,'На гриль','Ваннамей 16/20, 500 г. Без головы, в панцире. Крупные креветки удобно переворачивать по одной.')),
            ('Как читать цифры 16/20',f"""<p>Дробь на упаковке обозначает калибр. У ваннамей одного вида и одинаковой разделки в пачке с маркировкой 16/20 креветки крупнее, чем 21/25. Для сравнения возьмите две пачки по 500 г без головы, в панцире.</p><blockquote>Сначала сверьте вид и разделку. Затем сравните калибр.</blockquote>
            <p>Надпись «очищенные» тоже стоит уточнить. У {link(124,'королевских 31/40')} оставлен хвост. Такую креветку удобно взять рукой с общей тарелки. В пасте удобнее вариант без хвоста.</p>"""),
            ('Сколько стоит килограмм мяса?',f"""<p>Две пачки по 500 г ваннамей 16/20 в панцире обойдутся в {price(120,2)} BYN. Посмотрите, что меняется при другой разделке.</p>{sizes}
            <p>У первой и второй позиции в оплаченный вес входит панцирь. Сколько останется после очистки, по одному калибру узнать нельзя. Если для рецепта нужны 500 г очищенных креветок, в пачке такого же веса в панцире мяса будет меньше.</p>""")]
        cta=('krevetki.html','Выбрать креветки')
    else:
        sizes=table(('Вес рака','В 1 кг','В 2 кг'),[(link(n,w+' г'),f'≈ {count} шт.',f'≈ {count*2} шт.') for n,w,count in
                         zip([7,9,11,13,15],['20–40','40–60','60–80','80–100','100+'],[35,20,15,12,9])])
        sections=[
            ('Пять размеров в одной таблице',f"""<p>На ценнике «40–60 г» указан вес одного рака. В килограмме таких раков примерно двадцать. Если выбрать отборных по 80–100 г, на тот же вес придётся около двенадцати штук.</p>{sizes}<p>Это ориентиры. В одной партии раки немного различаются по весу, поэтому количество в заказе может отличаться.</p>"""),
            ('На четверых за общим столом',f"""<p>Если будут и другие блюда, начните с 500 г на человека. Для четырёх гостей получится 2 кг. Если весь ужин — раки, в калькуляторе Fish City на человека заложен 1 кг.</p><blockquote>Два килограмма на четверых — примерно по 10 средних или по 6 отборных каждому.</blockquote>
            <p>Если гостям нравится долго разбирать раков за разговором, выбирайте средних. Для подачи по нескольку крупных штук на тарелке подойдут отборные.</p>"""),
            ('Сколько заложить на ужин?',f"""<p>Для примера возьмём варёных раков по 40–60 г. Два килограмма к другим закускам стоят {price(9,2)} BYN. Четыре килограмма для отдельного ужина — {price(9,4)} BYN. Доставка считается отдельно.</p>{tip(9,'Варёные средние','40–60 г, около 20 штук в килограмме')}{tip(8,'Для своего рецепта','Живые раки того же размера')}""")]
        cta=('index.html#calculator','Рассчитать на компанию')
    if parent in ('ikra','raki'):
        roe=parent=='ikra'
        caption='Сколько будет тарталеток?' if roe else 'Сколько человек за столом?'
        start,limit=(10,30) if roe else (4,20)
        factor='<option value="10">По 10 г</option><option value="15">По 15 г</option>' if roe else '<option value="0.5">Закуска · 500 г</option><option value="1">Ужин · 1 кг</option>'
        tool=f"""<div class="read-tool" data-portion="{parent}" hidden>
         <label for="pieces">{caption}</label>
         <div><input type="range" id="pieces" min="1" max="{limit}" value="{start}"><b>{start}</b>
         <select aria-label="Размер порции">{factor}</select></div>
         <output for="pieces"></output><a></a></div>"""
        title,body=sections[0]
        sections[0]=(title,body+tool)
    toc=''.join(f'<a href="#part-{i}"><b>0{i}</b>{h}</a>' for i,(h,_) in enumerate(sections,1))
    body=''.join(f'<section id="part-{i}"><h2>{h}</h2>{content}</section>' for i,(h,content) in enumerate(sections,1))
    html=f"""<article class="fc-story">
      <header class="read-head {parent}"><div class="market-wrap">
        <nav class="market-crumbs" aria-label="Хлебные крошки"><a href="index.html">Главная</a>
          <a href="{parent}.html">{pages[parent][0]}</a><span aria-current="page">{e(data["label"])}</span></nav>
        <div class="read-intro"><span>Fish City &nbsp; / &nbsp; Советы по выбору</span>
          <h1>{e(data['heading'])}</h1><p>{e(data['lead'])}</p></div>
        <img src="{photo}" width="640" height="427" fetchpriority="high" alt="">
      </div></header>
      <div class="market-wrap read-layout">
        <nav aria-label="Содержание статьи"><strong>В статье</strong>{toc}</nav>
        <div class="read-body">{body}<a class="read-cta" href="{cta[0]}">{cta[1]} →</a></div>
      </div>
    </article>"""
    crumbs=[('index','Главная'),(parent,pages[parent][0]),(key,data['label'])]
    main={'@type':'Article','@id':ld.url(key)+'#article','url':ld.url(key),'headline':data['heading'],
          'description':data['lead'],'image':[ld.BASE+photo],'inLanguage':'ru-BY','mainEntityOfPage':{'@id':ld.url(key)+'#page'},
          'author':{'@id':ld.SHOP},'publisher':{'@id':ld.SHOP}}
    return html,crumbs,main
