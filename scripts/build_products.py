"""Regenerate all static product pages from the Fish City catalogue. Python 3.10+."""
import structured_data as ld
import editorial as ed
import hashlib
import json
import re
from html import escape as e
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
def read(path):
    return (ROOT / path).read_text(encoding="utf-8")

def revision(path):
    return hashlib.sha256((ROOT / path).read_bytes()).hexdigest()[:12]

def guide_footer(prefix=""):
    links="".join(f'<a href="{prefix}{e(key)}.html">{e(data["label"])}</a>' for key,data in ed.GUIDES.items())
    return f'<div class="fc-materials"><h2 id="fc-materials-title">Полезные материалы</h2><nav aria-labelledby="fc-materials-title">{links}</nav></div>'

data = json.loads(read("catalog-data.json"))
products = {p["id"]: p for p in data["products"]}
categories = {c["id"]: c for c in data["categories"]}
template = read("scripts/product.html")
evidence = json.loads(read("scripts/product-facts.json"))
assert evidence["items"].keys() <= products.keys()
seo = json.loads(read("scripts/seo.json"))
# Keep storefront and carousel requests in sync with their generated data.
for script in ("shop.js",):
    current=read(script)
    updated=re.sub(r"(catalog-data|products)\.json\?v=[a-f0-9]+",
                   lambda m: m[1]+".json?v="+revision(m[1]+".json"), current)
    if updated!=current:
        (ROOT/script).write_text(updated, encoding="utf-8")
boxes = json.loads(read("scripts/boxes.json"))
gallery = json.loads(read("scripts/gallery.json"))
box_sources = json.loads(read("scripts/box-sources.json"))
pairings = {}
for rule in json.loads(read("scripts/pairings.json")):
    count = len(rule["items"])
    assert count <= 5 and (1 <= rule["first"] <= min(3, count) if count else rule["first"] == 0)
    for code in rule["for"]:
        assert code in products and code not in pairings and code not in rule["items"]
        assert all(other in products for other in rule["items"])
        pairings[code] = rule

whole_categories = {"zhivaya-ryba", "ohlazhdennaya-ryba", "zamorozhennaya-ryba"}
def whole(p):
    return p["category"] in whole_categories and p["unit"] == "кг"

routes = {"fish": ("ryba", "Рыба"), "seafood": ("moreprodukty", "Морепродукты"),
          "roe": ("ikra", "Икра"), "shrimp": ("krevetki", "Креветки"),
          "crayfish": ("raki", "Раки"), "gifts": ("podarochnye-nabory", "Наборы")}
revisions = {k:revision(v) for k,v in dict(css="product.css", theme="theme.css", header="header.css", menu="header.js", cart="checkout.css", ui="product.js", shop="shop.js").items()}
icons = read("assets/product-icons.svg").replace("<svg ", '<svg width="0" height="0" aria-hidden="true" style="position:absolute" ',1)
# Variants correspond to distinct SKUs, even when their prices are the same.
families = [
    [6,8,10,12,14], [7,9,11,13,15],
    [18,19,20], [21,22,23], [25,24,26], [29,30,31], [32,33,34], [35,36,37,38,39], [46,47],
    [74,75,77,76], [78,79,80], [81,82,83], [84,85,86], [87,88,89], [91,92,93], [94,95,96,97,98,99],
    [102,101,103,104,105], [120,118], [125,124,123], [148,149], [152,153], [158,159]
]
groups = {"p"+str(n): ["p"+str(i) for i in family if products["p"+str(i)]["available"]]
          for family in families for n in family}
box_names = {
    144:"Бокс с раками и икрой", 145:"Бокс с раками и двумя видами краба",
    146:"Раки в коробке «Сердце»",147:"Бокс с орехами и колбасками",
    148:"Деревянный бокс с раками",149:"Деревянный бокс с раками",
    150:"Бокс «Звезда» с крабом",151:"Бокс «Звезда» с раками",
    152:"Бокс с раками и крабом",153:"Бокс с раками и крабом",
    154:"Две банки икры и ложка",155:"Подарочный набор с раками и икрой",
    156:"Набор из трёх банок икры",157:"Подарочный бокс с орехами",
    158:"Варёные раки в коробке",159:"Варёные раки в коробке"
}
box_options = {148:"0,5 кг",149:"1 кг",152:"7 раков",153:"15 раков",158:"15 раков",159:"20 раков"}
upgrades = {"p158":["p153","p155"], "p159":["p144","p145"]}
flavours = {"p144":["keta","pink"],"p154":["keta","pink"],"p155":["keta","pink","sockeye"]}
roe = dict(keta="Кета",pink="Горбуша",sockeye="Нерка")

def num(x):
    return f"{x:g}".replace(".", ",")
def money(x):
    return (str(int(x)) if float(x).is_integer() else f"{x:.2f}".replace(".",","))+" BYN"
def tid(s):
    return re.sub(r"(?<=\d)(?=к?г\b)", " ", re.sub(r"(?<=\d)\.(?=\d)",",",s.replace("“","«").replace("”","»"))).replace("охлажд.","охлаждённая").replace("варено-морож.,","в/м,")
def icon(name):
    return f'<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><use href="#ic-{name}"/></svg>'
def img(p):
    return "../"+p["image"]
def facts(p):
    return {k.strip():v.strip() for k,_,v in (part.partition(":") for part in p["details"].split(";")) if v.strip() not in ["","-"]}
def choice(p):
    n=int(p["id"][1:])
    if n in box_options: return box_options[n]
    if p["category"]=="kraby":return facts(p).get("Размерный ряд","")
    if p["category"]=="krevetki":
        return re.search(r"\d+/\d+",p["title"])[0]+" · "+tid(p["format"])
    if p["category"]=="raki":
        return re.search(r"\d+(?:-\d+|\+)",p["title"])[0].replace("-","–")+" г"
    s=tid(p["format"]).replace("-","–")
    if re.fullmatch(r"\d{3,}(?:–\d+|\+) г",s):
        return re.sub(r"\d+", lambda m:num(int(m[0])/1000),s[:-2])+" кг"
    return s

def title(p,group):
    n=int(p["id"][1:])
    if not p["available"]: return tid(p["title"]).replace('Осетр','Осётр').replace('Осётр ленский охлаждённая','Осётр ленский охлаждённый').replace('Рукал (ленка) охлаждённая','Рукал (ленка) охлаждённый')
    if p["id"] in boxes: return box_names[n]
    if group=="crayfish":
        return p["format"]+" раки" if n!=16 else "Специи для варки раков"
    name=tid(p["title"])
    names={
        53:"Стейки марлина на коже без костей",54:"Стейки рыбы-меч на коже без кости",
        66:"Масляная рыба холодного копчения",113:"Гренландские креветки",114:"Креветки в панировке Torpedo Vici",
        115:"Северные креветки «Магаданская» 50/80",116:"Чёрные тигровые креветки 13/15",
        117:"Аргентинские креветки (лангустины)",119:"Креветки ваннамей 26/30",
        121:"Креветки ваннамей 31/40",122:"Креветки ваннамей 16/20",
        127:"Вонголе в раковине 31/40",128:"Мидии «Гигант Киви» 1/2",
        129:"Мидии в раковине 40–60",130:"Мидии в половинках раковин 30/40",
        132:"Патагонский кальмар лолиго",133:"Филе кальмара в трубках",134:"Кольца кальмара в панировке",
        138:"Молодые очищенные осьминоги",142:"Филе морского гребешка 10/20 Premium"
    }
    if n in names:return names[n]
    if n==42:return "Дорадо замороженная"
    if n==44:return "Сибас замороженный"
    if group=="roe":return re.sub(r",? \d+ г$","",name).replace("Черная","Чёрная")
    if 18<=n<=47:
        name=re.split(r" \d+(?:,\d+)?[-+]",name)[0].replace("Осетр","Осётр")
        if n in [29,30,31,32,33,34]:name=name.replace("охлаждённая","охлаждённый")
        return name
    if n in range(101,106):return "Конечности камчатского краба"
    if n in [120,118]:return "Креветки ваннамей в панцире"
    if n in [123,124,125]:return "Королевские креветки"
    if n in [67,68,69,70]:return name.split(",")[0]
    if n in [106,107,108,109,110,111]:return re.sub(r",? варено-морож.*|,? в/м.*","",name).replace(" (Опилио)","") + (" · лом" if n in [106,108] else " целый" if n==110 else "")
    return re.sub(r",? \d+(?:,\d+)? к?г$","",name) if p["format"] else name

def intro(p,group,variant):
    i=p["id"]
    if not p["available"]:return "Сейчас этот вариант недоступен. Ниже можно выбрать другой товар."
    if i in boxes:
        if i=="p156":return "Горбуша, кета и нерка · 3 банки по 100 г"
        if i=="p157":return "Орехи и банка в подарочной коробке"
        parts=[v for v in boxes[i] if v not in ("Зелень", "Зелень и лимон", "Лимон")]
        if variant:
            parts[0]=re.sub(r"^[\d,]+ (?:кг )?варёных раков ", "Варёные раки размера ", parts[0])
            parts=[v for v in parts if v!="Деревянный бокс"]
        return " · ".join(parts)
    if i=="p16":return "Готовая сухая смесь с укропом, чёрным перцем и сушёным апельсином."
    if group=="crayfish":
        return ("Варим с укропом, сушёным апельсином, лавровым листом и перцем." if p["format"]=="Варёные" else "Узкопалые раки для домашней варки.")
    f=facts(p)
    if group=="roe":
        return " · ".join(filter(None,["" if variant else tid(p["format"]),{"стекло":"Стеклянная банка","железная банка":"Металлическая банка","пластик":"Пластиковая упаковка"}.get(f.get("Упаковка"),f.get("Упаковка","").capitalize())]))
    if p["category"]=="kraby":
        if variant:return "Варёно-мороженый краб"
        return " · ".join(["Варёно-мороженый краб","Размер "+choice(p) if choice(p) else "Цена за килограмм"])
    if "Состав" in f: return f["Состав"].replace("/",", ").capitalize()+"."
    orig=f.get("Страна") or ("Беларусь" if f.get("Производитель")=="РБ" else "")
    split=f.get("Вид разделки","").replace("непотрошеный","без потрошения").replace("потрошеный","выпотрошенная рыба")
    if whole(p):
        return " · ".join(filter(None, [orig, split])) or "Целая рыба"
    if p["category"] in whole_categories and p["format"]:
        return " · ".join(filter(None,["Одна рыба "+(choice(p) or "400–600 г"),split,orig]))
    if group=="shrimp":
        if i=="p113":split="глазированные"
        prep="Варёно-мороженые" if "варено" in p["title"] else "Замороженные"
        return " · ".join(filter(None,[prep,split,"" if variant else tid(p["format"]),orig]))
    prep="Варёно-мороженые" if i in ["p127","p128","p129"] else "Замороженные" if i in ["p53","p54","p130","p134","p138"] else "Замороженный" if i in ["p132","p133","p66"] else ""
    if i=="p138":return "Замороженные · 400 г · "+orig
    if i=="p66":return "Замороженная · "+orig+" · На вес" if orig else "Замороженная · На вес"
    return " · ".join(filter(None,[prep,orig,split,tid(p["format"]), "На вес" if p["unit"]=="кг" else "За штуку" if p["unit"]=="шт." else "За упаковку"]))

def fish_rate_note(p):
    family = [products[key] for key in groups.get(p["id"], [])]
    if len({v["price"] for v in family}) < 2:
        return ""
    split = len({facts(v).get("Вид разделки") for v in family}) > 1
    return "Цена за кг зависит от размера и разделки." if split else "Цена за кг зависит от размера рыбы."

def variants(p,group):
    i=p["id"]
    family=groups.get(i,[])
    if whole(p) and p["available"]:
        weight = choice(p) or ("400–600 г" if i=="p45" else "")
        if not weight:
            return '<p class="fish-weight">Вес одной рыбы уточним при заказе</p>'
        label = "от "+weight.replace("+","") if "+" in weight else weight
        if len(family)<2:
            return f'<p class="fish-weight">Вес одной рыбы <b>{e(label)}</b></p>'
        options = []
        for key in family:
            other = products[key]
            cut = facts(other).get("Вид разделки","")
            cut = {"потрошеный":"потрошёная","непотрошеный":"без потрошения"}.get(cut,"")
            subtitle = f'<small>{cut}</small>' if cut else ''
            active = ' aria-current="page"' if key == i else ''
            options.append(f'<a data-variant="{key}" href="{key}.html"{active}><span>{e(choice(other))}{subtitle}</span><b>{money(other["price"])} / кг</b></a>')
        note = fish_rate_note(p)
        hint = f'<p class="fish-rate-note">{e(note)}</p>' if note else ""
        return (f'<details class="fish-choices"><summary><b>Вес одной рыбы</b><span>Изменить</span>{icon("down")}</summary>'
                f'<nav aria-label="Примерный вес одной рыбы">{"".join(options)}</nav></details>{hint}')
    if i in flavours:
        items="".join(f'<button class="chip" aria-pressed="false" data-roe="{v}">{roe[v]}</button>' for v in flavours[i])
        return f'<div class="label"><h2 id="roe-pick">Выберите икру</h2></div><div class="chips" role="group" aria-labelledby="roe-pick">{items}</div>'
    if len(family)<2:return ""
    if group=="crayfish":
        options=""
        for j,key in enumerate(family):
            label=choice(products[key])
            options+=f'<a class="size" href="{key}.html" data-id="{key}" data-title="{e(seo[key]["title"])}" data-meta="{e(seo[key]["description"])}" aria-current="{"page" if key==i else "false"}"><svg style="height:{28+4*j}px" viewBox="0 0 64 72" aria-hidden="true"><use href="#cray"/></svg><span>{label}</span></a>'
        return f'<div class="label"><h2>Вес одного рака</h2><button class="text" data-open="compare" aria-label="Сравнить размеры">{icon("ruler")}<span>Сравнить<span class="long-compare"> размеры</span></span></button></div><div id="scales" role="group" aria-label="Вес одного рака">{options}</div>'
    label={"fish":"Вес одной рыбы","roe":"Вес банки","gifts":"Раки в наборе","shrimp":"Калибр и вес упаковки"}.get(group,"Размер")
    options=""
    for key in family:
        text=e(choice(products[key]))
        active=' aria-current="page"' if key==i else ''
        options+=f'<a class="chip" data-variant="{key}" href="{key}.html"{active}>{text}</a>'
    return f'<div class="label"><h2>{label}</h2></div><nav class="chips" aria-label="{label}">{options}</nav>'

# Fish City's photos show the product across sizes. The second slide is
# the size-specific photo and must stay in sync with the selected SKU.
def serving(live):
    if live:
        return dict(image="assets/photos/fc-raki-board.webp",imageWidth=640,imageHeight=717,
                    imageFull="assets/photos/fc-raki-board-full.webp",fullWidth=1080,fullHeight=1210)
    return dict(image="assets/photos/fc-raki-pot.webp",imageWidth=640,imageHeight=427,
                imageFull="assets/photos/fc-raki-pot-full.webp",fullWidth=1280,fullHeight=853)

def channel_shot(name, width, height, alt):
    return dict(file=f"assets/photos/fc-raki-{name}-full.webp", width=width, height=height, alt=alt)

spice_shot=channel_shot("spices",959,1280,"Живой рак и пакет со специями для варки")
gallery.setdefault("p16",[]).append(spice_shot)
for sku, product in products.items():
    if product["category"]=="raki" and product["format"]=="Живые":
        gallery.setdefault(sku,[]).extend([
            channel_shot("ice",659,878,"Два живых рака на льду с розмарином"),
            channel_shot("detail",659,878,"Голова и клешни живого рака крупным планом"),
            channel_shot("slate",1080,1210,"Живые раки на тёмной тарелке"),
            channel_shot("linen",960,1280,"Живой рак на мешковине рядом с перцем и розмарином"),
            channel_shot("catch",960,1280,"Живые раки разной окраски в голубой миске"),
        ])

def gallery_asset(shot):
    return dict(image=shot["file"], imageFull=shot["file"], imageWidth=shot["width"], imageHeight=shot["height"])

def photo_sources(asset, sizes, prefix="../"):
    regular, large = asset["image"], asset["imageFull"]
    # Only the channel series has 360px previews suitable for the desktop
    # grid. Keep the 220px previews of older galleries out of the slides.
    if regular == large and not regular.startswith("assets/photos/fc-raki-"):
        return ""
    sources = {preview_path(regular):360, regular:asset["imageWidth"]}
    if regular != large:
        sources[large] = asset["fullWidth"]
    srcset = ", ".join(f"{prefix}{path} {width}w" for path,width in sources.items())
    return f'srcset="{srcset}" sizes="{sizes}"'

def photo_list(p,group,cray):
    label='<span class="serves">'+icon("people")+'<span id="serves">На 2–4 человек</span></span>' if cray else ""
    expand='<span class="expand">'+icon("expand")+'</span>'
    live=cray and p["format"]=="Живые"
    if cray:
        source=serving(live)
        alt="Три живых рака на деревянной доске" if live else "Раки варятся с лимоном и специями"
        last=gallery_asset(spice_shot) if live else products["p146"]
        badge="Специи для варки" if live else "Подарочный бокс"
        shots=[(source,alt,label+expand,""),(p,e(p["title"]+" · "+p["format"]),"",'id="grade-photo"'),
               (last,badge+" заказывается отдельно" if not live else spice_shot["alt"]+". Специи продаются отдельно",'<span class="gift-label">'+badge+'</span>',"")]
    else:
        shots=[(p,e(p["title"] if p["id"] not in boxes else title(p,group)+" · "+boxes[p["id"]][0]),expand,"")]
        if p["id"] == "p146":
            heart = "assets/photos/p146-heart.jpg"
            shots.append(({"image":heart,"imageFull":heart,"imageWidth":1280,"imageHeight":853},
                          "22 варёных рака S в деревянной коробке в форме сердца", "", 'loading="lazy"'))
    for shot in gallery.get(p["id"], []):
        asset=gallery_asset(shot)
        entry=(asset,e(shot["alt"]),"",'loading="lazy"')
        if cray:shots.insert(-1,entry)
        else:shots.append(entry)
    photo=""
    dots=""
    for n,(asset,alt,extra,attr) in enumerate(shots):
        cls="photo main-pic" if n==0 else "photo"
        url=img(asset)
        full="../"+asset["imageFull"]
        width,height=asset["imageWidth"],asset["imageHeight"]
        layout=""
        sizes="(max-width: 760px) 102vw, min(51vw, 650px)"
        if cray:
            sizes="(max-width: 760px) 100vw, "+("min(28vw, 330px)" if n else "min(62vw, 770px)")
            if live and 1<n<len(shots)-1:
                sizes="(max-width: 760px) 100vw, min(14vw, 170px)"
        if n==0:
            attr='fetchpriority="high"'
            if not cray:
                layout=f' style="--photo-ratio:{asset["fullWidth"]}/{asset["fullHeight"]}"'
        elif "loading=" not in attr:
            attr+=' loading="lazy"'
        attr=(attr.strip()+f' data-thumb="../{preview_path(asset["image"])}" '+photo_sources(asset,sizes)).strip()
        photo+=f'<button class="{cls}" data-large="{n}"{layout} aria-label="Увеличить фото · {alt}"><img src="{url}" data-full="{full}" width="{width}" height="{height}" alt="{alt}" {attr}>{extra}</button>'
        dots+=f'<button data-dot="{n}" aria-label="Фото {n+1}" aria-pressed="{str(not n).lower()}"></button>'
    return photo,('<div class="dots">'+dots+'</div>' if len(shots)>1 else "")

def portion_guide(p):
    # Estimates for one adult. The customer can change the portion before using it.
    i=p["id"]
    if p["category"] in whole_categories:
        return ("Целая рыба",400)
    if p["category"]=="krevetki":
        if i in ("p119","p121","p122","p124","p125"):return ("Очищенные креветки",200)
        if i=="p114":return ("Креветки в панировке",200)
        if i in ("p116","p118","p120"):return ("Креветки в панцире без головы",250)
        return ("Креветки с панцирем",350)
    if i=="p64" or p["category"]=="holodnoe-kopchenie":return ("Нарезка к другим блюдам",75)
    if p["category"]=="stejki-i-file":return ("Стейки",250) if "Стейк" in p["title"] else ("Филе",200)
    return None

def portion_panel(p, guide):
    product, grams=guide
    options="".join(f'<option value="{n}"'+(' selected' if grams==n else '')+f'>{n} г</option>'
                    for n in (50,75,100,150,200,250,300,350,400,450,500,600))
    hint = "Считаем по весу рыбы с костями." if p["category"] in whole_categories else (
        "Считаем по весу упаковки до разморозки." if p["category"]=="krevetki" else "Считаем по весу продукта до подачи.")
    return f'''<div class="food-plan" id="food-plan" hidden>
  <div class="food-rows"><div><b>Гостей</b><div class="guest-step"><button type="button" id="guest-down" aria-label="На одного гостя меньше">−</button><strong id="guest-count">2</strong><button type="button" id="guest-up" aria-label="На одного гостя больше">+</button></div></div>
  <label><b>На человека</b><select id="per-guest">{options}</select></label></div>
  <p class="food-hint">{product}. {hint} Размер порции можно изменить.</p>
  <div aria-live="polite" aria-atomic="true"><strong id="plan-weight"></strong><p id="plan-desc"></p></div>
  <button type="button" id="apply-plan"></button>
</div>'''

def purchase(p,cray):
    if not p["available"]:return '<a class="primary available-options" href="#similar">Посмотреть другие варианты</a>'
    label={"кг":"Вес заказа","шт.":"Количество","упак.":"Количество упаковок"}[p["unit"]]
    after = ""
    if whole(p):
        label = "Количество рыб"
        after = '<p class="weigh-note">Точную сумму согласуем после взвешивания.</p>'
    elif p["category"] in whole_categories:
        label = "Количество рыб"
    calc='<button class="text" data-open="calc">'+icon("calc")+'Сколько взять?</button>' if cray else ''
    guide=portion_guide(p)
    if guide:
        calc='<button type="button" class="text" id="plan-open" aria-controls="food-plan" aria-expanded="false">'+icon("calc")+'Сколько взять?</button>'
    extra=""
    if cray and p["format"]=="Живые" and products["p16"]["available"]:
        extra=f'<label class="spices"><input type="checkbox" id="spice-option"><img src="../{preview_path(spice_shot["file"])}" alt="" width="48" height="48" loading="lazy"><span>Добавить специи для варки</span><b>+{money(products["p16"]["price"])}</b></label><div class="spices" id="spice-added" hidden><span></span><button type="button" class="text">Изменить</button></div><p class="spice-hint" hidden></p>'
    return f'''<div class="label"><h2 id="quantity-label">{label}</h2>{calc}</div>{portion_panel(p,guide) if guide else ""}
<div class="portions"><div class="step" id="weight"><button data-by="-1" aria-label="Уменьшить количество">{icon("minus")}</button><strong><input id="quantity" aria-labelledby="quantity-label" maxlength="6" value="1" inputmode="numeric"><span id="unit"></span></strong><button data-by="1" aria-label="Увеличить количество">{icon("plus")}</button></div><div class="count" id="pieces"></div></div>
<p id="quantity-error" role="alert"></p>{extra}
<div class="buy" id="buy"><button class="primary" id="add" disabled>{icon("bag")}<span id="add-text">В корзину</span><span id="cost"></span></button><span id="quantity-status" aria-live="polite" aria-atomic="true"></span></div>{after}
<button type="button" class="delivery-glance" data-open="delivery">{icon("truck")}<span id="delivery-glance">Минск в пределах МКАД · от 15 BYN · до 2 часов с оформления</span>{icon("down")}</button>
<noscript><a class="text" href="tel:+375299737895">Позвонить для заказа</a></noscript>'''

def detail(sym,label,body,hint=''):
    return f'<details><summary>{icon(sym)}<b>{label}</b><span>{hint}</span>{icon("down")}</summary>{body}</details>'

def info(p,cray):
    record=evidence["items"].get(p["id"],{})
    specs_map=facts(p)
    if specs_map.get("Производитель")=="РБ":
        del specs_map["Производитель"]
        specs_map["Страна"]="Беларусь"
    if whole(p) and choice(p):
        specs_map.pop("Размерный ряд",None)
        specs_map={"Вес одной рыбы":choice(p),**specs_map}
    elif p["category"]=="ikra" and "Размерный ряд" in specs_map:
        specs_map={"Вес икры":specs_map.pop("Размерный ряд"),**specs_map}
    specs_map.update(record.get("attrs",{}))
    if "Страна" in specs_map:
        specs_map["Страна происхождения"]=specs_map.pop("Страна").replace("Республика Беларусь","Беларусь")
    notes=[]
    for key in ("Состав","Приправы"):
        if key in specs_map:notes.append((key,specs_map.pop(key).replace("/",", ")))
    if "storage" in record:
        notes.append(("Хранение",evidence["policies"][record["storage"]]))
    elif p["available"] and p["id"] in boxes:
        notes.append(("Хранение","У продуктов в наборе разные сроки. Проверьте маркировку каждого компонента. Если дарите набор позже, согласуйте время сборки и доставки."))
    elif p["available"] and p["id"]!="p16":
        notes.append(("Хранение","Температуру и срок годности проверьте на этикетке. Перед заказом можно уточнить дату изготовления по телефону."))
    extra_html="".join(f'<div class="fact-notes"><dt>{e(k)}</dt><dd>{e(v)}</dd></div>' for k,v in notes)
    facts_html="".join(f'<div><dt>{e(k)}</dt><dd>{e(tid(v))}</dd></div>' for k,v in specs_map.items())
    if not facts_html and p.get("unit"):
        facts_html=f'<div><dt>Единица продажи</dt><dd>{e(p["unit"])}</dd></div>'
    specs=detail("ruler","Характеристики","<dl>"+facts_html+extra_html+"</dl>") if facts_html else ""
    if cray:
        count=re.search(r"~(\d+)",p["details"])[1]
        specs=detail("ruler","Характеристики",f'<dl><div><dt>Вес одного рака</dt><dd id="size-fact">{choice(p)}</dd></div><div><dt>Количество</dt><dd id="count-fact">≈ {count} шт./кг</dd></div><div><dt>Вид раков</dt><dd>Узкопалые</dd></div>{extra_html}</dl>')
    copy="".join(f"<p>{e(line)}</p>" for line in p["description"].splitlines() if line.strip())
    if not copy:
        raise ValueError(f'Missing product description for {p["id"]}')
    if cray:
        body='<div id="cray-description">'+copy+'</div>'
        if p["format"]=="Живые":
            body+='<p><a class="text" href="p16.html">Состав смеси специй</a></p>'
        return detail("pot","О продукте",body)+specs
    if p["id"] in boxes:
        items=boxes[p["id"]]
        body=copy+'<p><b>Что в наборе</b></p><ul>'+''.join('<li>'+e(item)+'</li>' for item in items)+'</ul>'
        if any("напитка" in item for item in items):body+='<p>Название и объём напитка уточним при подтверждении.</p>'
        package = box_sources[p['id']].get("packaging")
        if package:body+=f'<p>{e(package)}</p>'
        return detail("bag","О продукте",body)+specs
    return detail("food","О продукте",copy)+specs

def recs(p,group):
    key=p['id']
    matches=[x["id"] for x in products.values() if x["available"] and x["category"]==p["category"] and x["id"]!=key and x["id"] not in groups.get(key,[]) and x["id"]!="p16"]
    term=p["title"].split(" ")[0:2]
    matches.sort(key=lambda k:-sum(s in products[k]["title"].split() for s in term))
    if not p["available"]:
        if key in ("u14","u15"):
            matches=["p148","p149","p146"] if key=="u14" else ["p149","p148","p146"]
        return cards("Похожие товары",matches[:3],"similar")
    result=""
    if key in upgrades:
        result=cards("Больше в одном боксе",upgrades[key],"upgrades",p["price"])
    if group=="crayfish" and p["format"]=="Живые":
        return ""  # Spice checkbox next to the quantity picker.
    if key in pairings:
        result+=paired(key)
        # Boiled crayfish sizes can change without a page load.
        if group=="crayfish" and p["format"]=="Варёные":
            for variant in groups[key]:
                if variant != key:
                    result+=f'<template data-pair-for="{variant}">{paired(variant)}</template>'
    if group!="crayfish" and matches:
        shown=pairings.get(key,{}).get("items",{})
        matches=[other for other in matches if other not in shown and other not in upgrades.get(key,[])]
        result+=cards("Ещё в разделе",matches[:3],"similar")
    return result

def paired(key):
    rule=pairings[key]
    return cards(rule["title"],rule["items"],first=rule["first"])

def cards(label,items,kind="extras",base=None,first=3):
    links=[]
    for i in items:
        p=products[i]
        if not p["available"]:continue
        g=categories[p["category"]]["group"]
        name=title(p,g)
        if g=="crayfish" and i!="p16":name+=" · "+choice(p)
        elif i in boxes:name+=" · "+boxes[i][0]
        elif p["category"]=="kraby" and choice(p):name+=" · "+choice(p)
        elif re.fullmatch(r"0[.,]\d+\s*кг",p["format"]):
            name+=" · "+str(round(float(p["format"].replace(",",".").split("кг")[0])*1000))+" г"
        elif p["format"]:name+=" · "+tid(p["format"])
        elif i=="p138":name+=" · 400 г"
        extra=""
        if base is not None:extra='<span class="bonus">+'+money(p["price"]-base)+' за набор</span>'
        price=money(p['price'])
        hint=""
        if kind=="extras":
            hint=f'<p class="pair-hint">{e(items[i])}</p>'
        if i in flavours or kind!="extras" or whole(p):
            action=f'<a href="{i}.html" class="text">{"Выбрать икру" if i in flavours else "Выбрать"}</a>'
        elif p["unit"]=="кг":
            action=(f'<button class="extra weight-extra" data-extra="{i}" aria-haspopup="dialog" '
                    f'aria-label="Выбрать вес · {e(name)}">Выбрать вес</button>')
        else:
            action=f'<button class="circle extra" data-extra="{i}" aria-label="Добавить · {e(name)}">{icon("plus")}</button>'
        # Account for the horizontal crop of landscape shots on mobile.
        sizes="(max-width: 760px) min(94vw, 450px), (max-width: 960px) 48vw, min(34vw, 420px)"
        picture=f'<img src="{img(p)}" {photo_sources(p,sizes)} alt="" loading="lazy">'
        links.append(f'<article><a href="{i}.html">{picture}{extra}<h3>{e(name)}</h3>{hint}</a><div><b>{price} <small>/ {p["unit"]}</small></b>{action}</div></article>')
    if not links:return ""
    head=f'<h2>{e(label)}</h2>'
    if kind=="extras":
        first=min(len(links),first)
        controls=""
        if len(links)>1:
            controls=(f'<div class="pair-controls" hidden><button class="circle" data-dir="-1" aria-label="Предыдущее дополнение" aria-controls="pair-list">{icon("prev")}</button>'
                      f'<button class="circle" data-dir="1" aria-label="Следующее дополнение" aria-controls="pair-list">{icon("next")}</button></div>')
        return (f'<section class="also extras" id="extras" data-visible="{first}" aria-labelledby="pair-title">'
                f'<div class="pair-head"><h2 id="pair-title">{e(label)}</h2>{controls}</div>'
                f'<div class="recs" id="pair-list">{"".join(links)}</div></section>')
    return f'<section class="also {kind}" id="{kind}">{head}<div class="recs">{"".join(links)}</div></section>'

def with_checkout_scripts(page,prefix=""):
    page=re.sub(r'<script src="(?:\.\./)?(?:pricing|phone)\.js[^"]*" defer></script>',"",page)
    target='<script src="'+prefix+'shop.js'
    dependencies="".join(f'<script src="{prefix}{name}?v={revision(name)}" defer></script>' for name in ("pricing.js","phone.js"))
    return page.replace(target, dependencies+target)

# Share the service pages' header (including both search forms) and footer.
shell=read("dostavka.html").replace(' aria-current="page"','')
def product_fragment(tag):
    start=shell.index("<"+tag+" ")
    end=shell.index("</"+tag+">",start)+len(tag)+3
    return re.sub(r'((?:href|action|src)=")(?=[a-z-]+\.html|assets/)', r'\1../', shell[start:end])

store_header=product_fragment("header").replace('placeholder="Поиск продуктов"', 'placeholder="Поиск"')
store_footer=product_fragment("footer")
# The materials block is refreshed during each build, including the first run.
store_footer=re.sub(r'(?:<div class="fc-materials">.*?</nav></div>)?</footer>',guide_footer("../")+"</footer>",store_footer)

def build(p):
    i=p["id"]
    group=categories[p["category"]]["group"]
    route,category=routes[group]
    cray=group=="crayfish" and i!="p16"
    card=listing(p)
    structured=ld.product(p,card,categories[p["category"]]["title"],groups.get(i,[]),boxes.get(i),gallery.get(i,[]))
    if cray:
        structured["image"].insert(1,ld.BASE+serving(p["format"]=="Живые")["imageFull"])
    variant=structured["size"] if "isVariantOf" in structured else ""
    name=structured["name"] if variant else title(p,group)
    heading=e(name)
    if variant:
        heading=e(card["name"])+f' · <span style="white-space:nowrap">{e(variant)}</span>'
    lead=intro(p,group,variant)
    page_type=("cray " + ("live" if p["format"]=="Живые" else "boiled")) if cray else "single"
    if len(name)>25:page_type+=" long"
    if not cray and (i in gallery or i=="p146"):page_type+=" album"
    crumbs=f'<a href="../{route}.html">{category}</a><span>{e(name)}</span>'
    price='<div class="unit unavailable">Временно нет в продаже</div>'
    if p["available"]:
        unit = f'<span>/ {p["unit"]}</span>'
        if group == "roe":
            grams = int(p["format"].removesuffix(" г"))
            unit = f'<span>за банку</span><span>{money(p["price"]*100/grams)} за 100 г</span>'
        price=f'<div class="unit"><strong id="rate">{money(p["price"])}</strong>{unit}</div>'
        if cray:
            price=f'<div class="unit cray-unit"><strong id="weight-total"></strong><span id="rate">{money(p["price"])}/кг</span></div>'
    photos,dots=photo_list(p,group,cray)
    pickup='<p><b>Самовывоз</b> — Минск, ул. Киевская, 12, пн–сб с 9:00 до 19:30. Заранее согласуйте время и уточните, можно ли забрать варёных раков или заказ со специями.</p>' if cray else ""
    shipping=detail("truck","Доставка и самовывоз" if cray else "Доставка",'<p id="delivery-note">В пределах МКАД — до 2 часов с оформления заказа. Точное время согласуем по телефону. Оплата при получении наличными или картой.</p>'+pickup+'<p><button class="text" data-open="delivery">Выбрать город доставки</button></p>','<span id="shipping-price">от 15 BYN</span>')
    upsell=""
    if cray and p["format"]=="Живые":
        upsell=f'<div class="cook"><img src="../{preview_path(serving(False)["image"])}" alt="" loading="lazy"><div><b>Можем сварить и привезти</b><a class="text" id="cooked" href="p{int(i[1:])+1}.html">Выбрать варёных того же размера</a></div></div>'
    fields=dict(revisions,storeheader=store_header,storefooter=store_footer,icons=icons,id=i,cards=revision("catalog-cards.js"),title=e(seo[i]["title"]),
        meta=e(seo[i]["description"]),heading=heading,lead=e(lead),photos=photos,dots=dots,shipping=shipping,price=price,
        variants=variants(p,group),purchase=purchase(p,cray),crumbs=crumbs,upsell=upsell,pickup=pickup,
        facts=info(p,cray),recommendations=recs(p,group),
        calc=read("scripts/calculator.html") if cray else "")
    fields["class"]=page_type
    page=re.sub(r"@([a-z]+)@",lambda m:fields[m[1]],template)
    page=with_checkout_scripts(page,"../")
    page=page.replace(f'<a href="../{route}.html">{category}</a>',f'<a href="../{route}.html" aria-current="location">{category}</a>')
    trail=[("index","Главная"),("catalog","Каталог"),(route,category),(i,name)]
    page=ld.inject(page,i,seo[i],"ItemPage",trail,structured)
    (ROOT/"products"/(i+".html")).write_text(page,encoding="utf-8")

# Keep the catalogue's grouping, labels and deep links synchronized with product pages.
def listing(p):
    key=p["id"]
    group=categories[p["category"]]["group"]
    family=groups.get(key,[])
    label=choice(p) if key in family else ""
    name=title(p,group)
    if p["available"] and whole(p):
        label=label or choice(p) or ("400–600 г" if key=="p45" else "")
    if p["available"] and group=="roe":
        label=tid(p["format"])
    if key in ["p27","p40"]:label=tid(p["format"]).replace("-","–")
    if key in ["p51","p52"]:name="Стейк форели "+("замороженный" if key=="p51" else "охлаждённый")
    if key=="p51":label="от 150 г"
    if key in ["p119","p121","p122"]:name=name.replace("ваннамей","ваннамей очищенные")
    if key=="p116":name+=" без головы"
    if key=="p135":name="Кольца кальмара замороженные"
    if key=="p16":name="Специи для варки раков"
    if key=="p137":name="Осьминог целый замороженный"
    if key in ["p38","p39"]:label+=" · потрошёная"
    hint=fish_rate_note(p) if whole(p) and p["available"] else ""
    if key in boxes:
        hint=" · ".join(boxes[key][:2])
    if key in ("p67","p68","p69","p70"):hint=facts(p).get("Состав","").replace("/",", ").capitalize()
    return dict(name=name,variant=label,family=family[0] if family else key,hint=hint)

def product_directory(cards, group="", prep="", selection=None):
    """Expose every available size in its section, independently of JS filters."""
    buckets = {}
    for key,p in (products if selection is None else selection).items():
        item_group = categories[p["category"]]["group"]
        if not p["available"] or (group and item_group != group):
            continue
        if prep and p["format"] != {"boiled":"Варёные", "live":"Живые"}[prep]:
            continue
        heading = routes[item_group][1]
        if group in ("fish","seafood"):
            heading = categories[p["category"]]["title"]
        elif group == "crayfish":
            heading = {"Варёные":"Варёные раки","Живые":"Живые раки"}.get(p["format"],"Специи")
        elif group == "roe":
            heading = "Чёрная икра" if "admiral" in p["title"].lower() else "Красная икра"
        card = cards[key]
        label = card["name"]
        if card["variant"] and card["variant"] not in label:
            label += " · " + card["variant"]
        buckets.setdefault(heading,[]).append(f'<li><a href="products/{key}.html">{e(label)}</a></li>')
    sections = "".join(f'<details><summary>{e(name)} ({len(links)})</summary><ul>{"".join(links)}</ul></details>' for name,links in buckets.items())
    heading = "Все товары по разделам" if not group else "Все товары раздела"
    return f'<section class="product-directory market-wrap" aria-label="Быстрый переход к товару"><h2>{heading}</h2>{sections}</section>'

def preview(items, cards, group):
    """Stable, linked first row before the interactive list replaces it."""
    out=[]
    for n,item in enumerate(items["itemListElement"][:2 if group=="crayfish" else 4]):
        key=item["url"].rsplit("/",1)[1].split(".")[0]
        p=products[key]
        cray=p["category"]=="raki" and key!="p16"
        photo=serving(p["format"]=="Живые") if cray else p
        small=preview_path(photo["image"])
        sizes="(max-width: 760px) 94vw, min(47vw, 640px)" if cray else "(max-width: 760px) 56vw, (max-width: 1150px) 35vw, min(27vw, 374px)"
        priority='fetchpriority="high"' if n==0 else 'loading="lazy"'
        label=e(cards[key]["name"])
        out.append(f'<a class="preview-card" href="products/{key}.html"><div class="product-media"><img class="product-image" src="{small}" {photo_sources(photo,sizes,"")} {priority} alt=""></div><h3 class="product-title">{label}</h3></a>')
    return "".join(out)

def preview_path(source):
    small=source.replace("assets/photos/", "assets/small/photos/").replace(".jpg",".webp")
    if source.startswith("assets/photos/fc-raki-"):
        small=small.replace("-full.webp",".webp")
    return small if (ROOT/small).is_file() else source

def home_products():
    # Keep the calculator anchor stable while the carousel fetches its data.
    cards=[]
    for key,category in (("p7","Варёные раки"), ("p35","Охлаждённая рыба"), ("p122","Креветки"), ("p78","Икра")):
        item=products.get(key)
        if not item or not item["available"]:
            continue
        title=e(item["title"])
        price=f'{item["price"]:.2f}'.replace(".",",")
        cards.append(
            f'<a class="product" href="products/{key}.html"><div class="product-photo">'
            # The square crop displays the short side of a landscape photo.
            f'<img src="{e(item["image"])}" srcset="{e(item["image"])} {item["imageWidth"]}w, '
            f'{e(item["imageFull"])} {item["fullWidth"]}w" sizes="(max-width: 820px) 75vw, min(37.5vw, 471px)" '
            f'alt="{title}" width="{item["imageWidth"]}" height="{item["imageHeight"]}" loading="lazy" decoding="async"></div>'
            f'<span class="product-category">{category}</span><h3>{title}</h3>'
            f'<p class="product-price">{price} BYN <small>/ {e(item["unit"])}</small></p>'
            '<span class="text-link">Выбрать продукт</span></a>')
    return "\n".join(cards)

def build_catalog():
    tabs=json.loads(read("scripts/catalog-tabs.json"))
    cards={key:listing(p) for key,p in products.items()}
    order=json.dumps({"first":ld.FIRST,"size":ld.WINDOW},ensure_ascii=False)
    (ROOT/"catalog-cards.js").write_text("// Generated by scripts/build_products.py\nwindow.fishCityTabs = "+json.dumps(tabs,ensure_ascii=False)+";\nwindow.fishCityOrder = "+order+";\nwindow.fishCityCards = "+json.dumps(cards,ensure_ascii=False,indent=2)+";\n",encoding="utf-8")
    pages={
        "catalog":("Каталог", "", "", ["crayfish-single","shrimp-cutout-v4","crab-cutout"]),
        "raki":("Раки", "crayfish", "", ["crayfish-single","crayfish-single"]),
        "varenye-raki":("Варёные раки", "crayfish", "boiled", ["crayfish-single","crayfish-single"]),
        "zhivye-raki":("Живые раки", "crayfish", "live", ["crayfish-live-v4","crayfish-live-v4"]),
        "ryba":("Рыба", "fish", "", ["fish-cutout"]),
        "krevetki":("Креветки", "shrimp", "", ["shrimp-cutout-v4","shrimp-cutout-v4"]),
        "moreprodukty":("Морепродукты", "seafood", "", ["crab-cutout","shrimp-cutout-v4"]),
        "ikra":("Икра", "roe", "", ["roe-cutout-v4"]),
        "podarochnye-nabory":("Подарочные наборы", "gifts", "", ["crayfish-single","crab-cutout"])
    }
    copy=json.loads(read("scripts/catalog-copy.json"))
    for key,data in ed.COLLECTIONS.items():
        pages[key]=(data["label"],pages[data["parent"]][1],"",[])
        copy[key]={"guide":ed.selection_guide(key,products)}
    template=read("scripts/catalog.html")
    styles="\n".join(f'<link rel="stylesheet" href="{css}.css?v={revision(css+".css")}">' for css in ["style","header","shop","theme","checkout","market"])
    extra_style=f'<link rel="stylesheet" href="editorial.css?v={revision("editorial.css")}">'
    editorial_script=f'<script src="editorial.js?v={revision("editorial.js")}" defer></script>'
    navitems=["catalog","raki","ryba","krevetki","moreprodukty","ikra","podarochnye-nabory"]
    for key,(name,group,prep,art) in pages.items():
        data=ed.COLLECTIONS.get(key)
        parent=data['parent'] if data else 'raki' if prep else None
        selected=ed.members(key,products) if data else products
        assert selected, key
        nav=""
        for link in navitems:
            here=' aria-current="page"' if link==key else ' aria-current="location"' if link==parent else ''
            label="Наборы" if link=="podarochnye-nabory" else pages[link][0]
            nav+=f'<a href="{link}.html"{here}>{label}</a>'
        crumbs='<a href="catalog.html">Каталог</a>' if group else ""
        if parent:crumbs+=ed.anchor(parent,pages[parent][0])
        crumbs+=f'<span aria-current="page">{name}</span>'
        calc=read("scripts/portions.html") if key=="raki" else ""
        images=""
        for n,food in enumerate(art):
            img=f'<img class="food-{n}" src="assets/optimized/{food}.webp" alt="">'
            if key=="catalog" and n>0:
                img='<picture><source media="(max-width:760px)" srcset="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=">'+img+'</picture>'
            images+=img
        images+='<img class="market-dill" src="assets/optimized/dill-sprig.webp" alt="">'
        fields=dict(title=name,nav=nav,crumbs=crumbs,group=group,prep=prep,styles=styles,icons=icons,shop=revisions["shop"],
                    cards=revision("catalog-cards.js"),finder=revision("catalog-search.js"),calculator=calc,art=images,artclass="art-"+(group or "all"),
                    bag=icon("basket"),plus=icon("plus"),minus=icon("minus"),close=icon("close"),
                    search=icon("search"),placeholder="Поиск в разделе" if group else "Поиск по каталогу",**copy[key])
        fields.update(explore=ed.related(key,products),scope="",lead="",modifier="")
        fields["explore"]+=ed.related(key,products,articles=True)
        if fields["explore"] or data:
            fields["styles"]+=extra_style
        if data:
            fields["styles"]+=editorial_script
            fields["styles"]+=f'<link rel="stylesheet" href="consult.css?v={revision("consult.css")}">'
            fields["styles"]+=f'<script src="consult.js?v={revision("consult.js")}" defer></script>'
        items=ld.listing(key,group,prep,selected,categories,cards)
        fields["tabs"]="".join(f'<span class="market-tab">{e(label)}</span>' for _,label in tabs[group])
        fields["preview"]=preview(items,cards,group)
        fields["layout"]=("comparison" if prep else "crayfish") if group=="crayfish" else "standard"
        fields["directory"]=product_directory(cards, group, prep, selected)
        cover=None
        if data:
            fields['feature'],cover=ed.feature(key,products,crumbs)
            fields.update(scope=f' data-collection="{key}" data-members="{" ".join(selected)}"',
                          tabs=ed.anchor(parent,{"roe":"Вся икра","seafood":"Все морепродукты","fish":"Вся рыба"}[group],"market-tab"))
            for field in ("preview","directory"):
                fields[field]=fields[field].replace('.html">',f'.html?section={key}">')
        if group=="crayfish":
            fields["directory"]='<nav class="cray-links market-wrap" aria-label="Другие разделы раков"><a href="raki.html">Все раки</a><a href="varenye-raki.html">Варёные раки</a><a href="zhivye-raki.html">Живые раки</a></nav>'+fields["directory"]
        if key=="raki":
            fields["styles"]+='\n<link rel="stylesheet" href="portions.css?v='+revision("portions.css")+'">'
        fields["seotitle"]=e(seo[key]["title"])
        fields["meta"]=e(seo[key]["description"])
        fields["sorticon"]='<svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><path d="M7 20V4m-4 4 4-4 4 4m6-4v16m-4-4 4 4 4-4"/></svg>'
        layout=template
        if data:
            layout=layout[:layout.index('<div class="market-mast')]+'@feature@'+layout[layout.index('  <section class="market-wrap market-list"'):]
        html=re.sub(r"@([a-z]+)@",lambda m:fields[m[1]],layout)
        trail=[("index","Главная")]
        if group:trail.append(("catalog","Каталог"))
        if parent:trail.append((parent,pages[parent][0]))
        trail.append((key,name))
        (ROOT/(key+".html")).write_text(ld.inject(html,key,seo[key],"CollectionPage",trail,items,cover),encoding="utf-8")

    # Reuse the store's service navigation, mobile search and cart on editorial pages.
    header=shell.split('</head>')[1].split('<main id="main">')[0]
    footer=shell.split('</main>')[1]
    for key,data in ed.GUIDES.items():
        story,trail,entity=ed.reading(key,products,seo,pages)
        head=template.split('<script src="catalog-cards.js')[0]
        head=head.replace('@styles@',styles+extra_style+(editorial_script if 'read-tool' in story else '')).replace('@seotitle@',e(seo[key]["title"])).replace('@meta@',e(seo[key]["description"]))
        head+=f'<script src="shop.js?v={revisions["shop"]}" defer></script></head>'
        html=head+header+'<main id="main">'+story+ed.related(key,products)+'</main>'+footer
        page=ld.inject(html,key,seo[key],"WebPage",trail,entity,ed.full_image(products['p'+str(data['cover'])]))
        (ROOT/(key+".html")).write_text(page,encoding="utf-8")

build_catalog()

for p in products.values():
    build(p)
for path in ROOT.glob("*.html"):
    if path.name=="404.html":continue
    original=read(path)
    page=with_checkout_scripts(original)
    page,count=re.subn(r'(?:<div class="fc-materials">.*?</nav></div>)?</footer>',
                       lambda _:guide_footer()+"</footer>",page)
    if count!=1:
        raise ValueError(f"Expected one footer in {path}")
    if path.stem=="index":
        page,count=re.subn(r'(<div class="product-grid" id="product-grid">).*?</div>(?=\s*<noscript>)',
                           lambda m:m[1]+"\n"+home_products()+"\n</div>",page,flags=re.S)
        if count!=1:
            raise ValueError("Expected a single featured product grid on the home page")
        rates=[p["price"] for p in products.values() if p["available"] and p["category"]=="raki" and p["format"]=="Варёные"]
        caption=("От "+money(min(rates))+"/кг. " if rates else "")+"Варим с укропом и сушёным апельсином."
        page=re.sub(r'(<p data-hero-caption="0"[^>]*>).*?</p>',lambda m:m[1]+caption+"</p>",page)
    updated=re.sub(r'shop\.js\?v=[a-f0-9]+','shop.js?v='+revisions["shop"],page)
    for file in ("theme.css","checkout.css","shop.css","script.js","market.css","cooker-v4.js","header.css","style.css","cooker-v4.css","portions.css"):
        updated=re.sub(r'(?<=")'+re.escape(file)+r'(?:\?v=[a-f0-9]+)?(?=")',file+"?v="+revision(file),updated)
    updated=re.sub(r'header\.js(?:\?v=[a-f0-9]+)?','header.js?v='+revision("header.js"),updated)
    if path.stem in seo:
        entry=seo[path.stem]
        updated=re.sub(r'<title>.*?</title>',lambda _: '<title>'+e(entry['title'])+'</title>',updated)
        updated=re.sub(r'<meta name="description" content="[^"]*">',lambda _: '<meta name="description" content="'+e(entry['description'])+'">',updated)
        if path.stem=="index" or path.stem in ld.SERVICE:
            updated=ld.inject(updated,path.stem,entry)
    if updated!=original:path.write_text(updated,encoding="utf-8")
ld.write_sitemap(ROOT,[k for k in seo if k not in products or products[k]["available"]])
(ROOT/"404.html").write_text(read("scripts/404.html").replace("@base@",e(ld.BASE)),encoding="utf-8")
print("Built",len(products),"product pages")
