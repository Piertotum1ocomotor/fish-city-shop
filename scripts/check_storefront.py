"""Offline checks for the published HTML, without contacting the order service."""
from html import unescape
import json, re
from pathlib import Path
from structured_data import BASE, url
from xml.etree import ElementTree as ET
import os
from editorial import COLLECTIONS, GUIDES, members

root = Path(__file__).resolve().parents[1]
pages = sorted(set(root.glob("*.html"))-{root/"404.html"}) + sorted((root / "products").glob("*.html"))
catalog = json.loads((root / "catalog-data.json").read_text())["products"]
seo = json.loads((root / "scripts/seo.json").read_text())
assert {p.stem for p in pages} == set(seo)
assert {p.stem for p in pages if p.parent.name == "products"} == {item["id"] for item in catalog}
for key in ("title", "description"):
    assert len({entry[key] for entry in seo.values()}) == len(pages), key
by_id = {p["id"]: p for p in catalog}
pack = by_id["p123"]
assert pack["format"] == "450 г" and pack["title"].endswith(pack["format"])
assert pack["format"] in pack["details"] and pack["format"] in seo["p123"]["title"]
assert len({p["description"] for p in catalog}) == len(catalog)
locations=ET.parse(root/"sitemap.xml").findall(".//{*}loc")
assert sorted(v.text for v in locations) == sorted(url(k) for k in seo if k not in by_id or by_id[k]["available"])
missing=(root/"404.html").read_text()
assert 'content="noindex,nofollow"' in missing and f'href="{BASE}catalog.html"' in missing
headings=set()
groups={c["id"]:c["group"] for c in json.loads((root/"catalog-data.json").read_text())["categories"]}
catalog_links=set(re.findall(r'href="products/([pu]\d+)\.html"',(root/"catalog.html").read_text()))
assert {p["id"] for p in catalog if p["available"]} <= catalog_links
facts=json.loads((root/"scripts/product-facts.json").read_text())
gallery = json.loads((root/"scripts/gallery.json").read_text())
assert set(gallery) <= set(by_id)
for path in pages:
    html = path.read_text()
    h1=re.findall(r'<h1[^>]*>(.*?)</h1>',html,re.S)
    assert len(h1)==1,path
    heading=unescape(re.sub("<[^>]+>","",h1[0])).strip()
    assert heading and heading not in headings,(path,heading)
    headings.add(heading)
    assert len(re.findall(r"<title>(.*?)</title>", html)) == 1, path
    assert unescape(re.search(r"<title>(.*?)</title>", html)[1]) == seo[path.stem]["title"], path
    descriptions = re.findall(r'<meta name="description" content="([^"]+)"', html)
    assert [unescape(value) for value in descriptions] == [seo[path.stem]["description"]], path
    footer=html.split('class="fc-materials"')
    assert len(footer)==2 and all(f'{slug}.html"' in footer[1].split('</footer>')[0] for slug in GUIDES),path
    assert ('editorial.js?v=' in html) == ('data-picks=' in html or 'class="read-tool"' in html),path
    assert 'заявк' not in html.lower(),path
    assert html.count('id="order-count"') == html.count('id="order-dialog"') == 1, path
    assert 'class="order-open"' in html and 'checkout.css?v=' in html, path
    if path.stem == "index":
        photos = re.findall(r'<a class="product" href="products/(\w+)\.html"><div class="product-photo">(<img [^>]+>)',html)
        assert photos, path
        for sku, tag in photos:
            item = by_id[sku]
            assert f'src="{item["image"]}"' in tag and 'srcset=' in tag and 'sizes=' in tag, sku
            assert f'{item["imageFull"]} {item["fullWidth"]}w' in tag, sku
    for dependency in ("pricing.js?v=", "phone.js?v="):
        assert html.count(dependency)==1 and html.index(dependency)<html.index("shop.js?v="),path
    if path.parent.name=="products":
        assert 'id="purchase-options" disabled' in html
    elif path.stem in GUIDES:
        assert '<article class="fc-story">' in html,path
    elif path.stem not in ("index","dostavka","oplata","kontakty"):
        assert 'class="preview-card" href="products/' in html and 'id="request-phone"' not in html
        # Related collections and reading links always follow the full catalogue.
        main=html.split('</main>',1)[0]
        if 'class="fc-explore ' in main:
            before,after=main.split('class="fc-explore ',1)
            assert 'id="catalog-grid"' in before and 'id="recent-products"' in before,path
            assert '<section' not in after and after.rstrip().endswith('</nav>'),path
        for slug in {"moreprodukty":("kraby",),"ikra":("krasnaya-ikra","chernaya-ikra","kak-vybrat-krasnuyu-ikru")}.get(path.stem,()):
            assert f'href="{slug}.html" class="fc-' in main.split('id="recent-products"',1)[1],path
    # Beside the text wordmark only the standalone fish symbol should appear.
    logos = re.findall(r'<a class="(?:fc-brand|logo)"[^>]*>(.*?)</a>',html)
    assert len(logos) == 1 and html.count('class="fc-header"') == 1, path
    assert html.count('class="fc-menu-toggle"') == html.count('class="fc-find"') == 1, path
    assert not re.search(r'[\u2190-\u2193]', unescape(html)), path
    main_footer = html.split('<footer class="shop-footer">')[1].split('<div class="fc-materials">')[0]
    assert re.findall(r'href="(?:\.\./)?([a-z]+)\.html"', main_footer) == ["index","catalog","dostavka","oplata","kontakty"], path
    if path.stem in by_id:
        assert 'data-product-catalog' in html and 'id="place"' in html, path
        assert html.count('action="../catalog.html#catalog"') == 2, path
        assert html.count('placeholder="Поиск"') >= 2, path
    if 'id="catalog-search"' in html:
        assert re.search(r'id="catalog-search"[^>]*placeholder="Поиск"',html), path
    assert all('assets/fish-mark.svg"' in logo and logo.count('Fish City') == 1 for logo in logos), path
    if path.stem == "index":
        for title, key in (("Варёные раки","p7"),("Живые раки","p6")):
            assert f'href="products/{key}.html">{title}</a>' in html, title
        assert not re.search(r'href="(?:varenye|zhivye)-raki\.html', html)
        assert 'href="raki.html"' in html
    key = path.stem
    robots="index,follow" if os.environ.get("FISH_CITY_INDEXABLE")=="1" else "noindex,nofollow"
    if robots=="index,follow" and key in by_id and not by_id[key]["available"]:
        robots="noindex,follow"
    assert html.count(f'<meta name="robots" content="{robots}">')==1,path
    assert re.findall(r'<link rel="canonical" href="([^"]+)"',html)==[url(key)],path
    for prop,expected in [("title",seo[key]["title"]),("description",seo[key]["description"]),("url",url(key))]:
        assert [unescape(t) for t in re.findall(f'<meta property="og:{prop}" content="([^"]+)"',html)]==[expected],path
    preview=re.findall(r'<meta property="og:image" content="([^"]+)"',html)
    assert len(preview)==1 and preview[0].startswith(BASE) and (root/preview[0][len(BASE):]).is_file(),path
    if key in by_id:
        assert "Производитель</dt><dd>РБ" not in html,path
        policy=facts["items"].get(key,{}).get("storage")
        if policy:assert facts["policies"][policy] in unescape(html),path
    blocks = re.findall(r'<script type="application/ld\+json" id="fc-schema">(.*?)</script>', html, re.S)
    assert len(blocks) == 1, path
    data = json.loads(blocks[0])
    assert data["@context"] == "https://schema.org", path
    page = data["@graph"][0]
    graph = {entry["@type"]: entry for entry in data["@graph"]}
    assert page["url"] == url(key) and page["name"] == seo[key]["title"], path
    assert page["description"] == seo[key]["description"], path
    assert graph["WebSite"]["url"] == graph["OnlineStore"]["url"] == BASE, path
    assert all(ref["@id"].startswith(BASE) for ref in data["@graph"]), path
    if key != "index":
        crumbs = graph["BreadcrumbList"]["itemListElement"]
        assert crumbs[0]["item"] == BASE and crumbs[-1]["item"] == page["url"], path
        assert [c["position"] for c in crumbs] == list(range(1,len(crumbs)+1)), path
        assert all(c["item"] in {url(k) for k in seo} for c in crumbs), path
    if key in by_id:
        p = by_id[key]
        product = graph["Product"]
        assert page["@type"] == "ItemPage" and page["mainEntity"]["@id"] == product["@id"], path
        assert ("isVariantOf" in product)==("inProductGroupWithID" in product),path
        if "isVariantOf" in product:
            assert heading==product["name"],(path,heading,product["name"])
            parent=product["isVariantOf"]
            assert parent["productGroupID"]==product["inProductGroupWithID"]
            assert url(key) in [v["url"] for v in parent["hasVariant"]]
        assert product["sku"] == key and product["url"] == url(key), path
        assert product["description"] == p["description"].replace("\n"," "), path
        assert all(src.startswith(BASE) and (root/src[len(BASE):]).is_file() for src in product["image"]), path
        shots = re.findall(r'<img [^>]*data-full="[^"]+"[^>]*>',html)
        assert shots, path
        if p["category"] == "raki" and key != "p16":
            cover = "board" if p["format"] == "Живые" else "pot"
            assert f'data-full="../assets/photos/fc-raki-{cover}-full.webp"' in shots[0], path
            assert 'id="grade-photo"' in shots[1] and p["imageFull"] in shots[1], path
            assert all("dish.webp" not in shot for shot in shots), path
            assert all(BASE+src in product["image"] for src in
                       re.findall(r'data-full="\.\./(assets/photos/fc-raki-(?!spices)[^"]+)"',html)), path
        for tag in shots:
            photo = dict(re.findall(r'([\w-]+)="([^"]*)"', tag))
            for field in ("src","data-thumb","data-full"):
                assert (path.parent/photo[field]).is_file(), (path,field,photo[field])
            assert "/small/" not in photo["src"], (path,photo["src"])
            if photo["src"] != photo["data-full"]:
                assert photo["data-full"]+" " in photo["srcset"] and photo["sizes"], path
        for pic in re.findall(r'<article><a href="\w+\.html">(<img [^>]*>)',html):
            assert "srcset=" in pic and "sizes=" in pic and "-full.webp " in pic, (path,pic)
        for shot in gallery.get(key, []):
            src = shot["file"]
            assert shot["source"].startswith("https://fish-city.by/wp-content/uploads/"), path
            assert BASE+src in product["image"] and f'data-full="../{src}"' in html, path
            assert shot["alt"] and shot["width"] > 0 and shot["height"] > 0, path
        assert html.count('id="recent-products"') == 1, path
        if p["available"]:
            offer = product["offers"]
            spec = offer["priceSpecification"]
            qty = spec["referenceQuantity"]
            assert offer["url"] == url(key) and offer["availability"] == "https://schema.org/InStock", path
            assert offer["price"] == spec["price"] == p["price"] > 0, path
            assert offer["priceCurrency"] == spec["priceCurrency"] == "BYN", path
            assert qty["value"] == 1 and qty["unitText"] == p["unit"], path
            is_fish = p["category"] in {"zhivaya-ryba","ohlazhdennaya-ryba","zamorozhennaya-ryba"}
            has_guide = is_fish or p["category"] in {"krevetki","stejki-i-file","holodnoe-kopchenie"}
            assert ('id="food-plan"' in html) == ('id="plan-open"' in html) == has_guide, path
            weighed = is_fish and p["unit"] == "кг"
            assert ('class="weigh-note"' in html) == weighed, path
            if weighed:
                choice = html.split('<div class="choice">')[1].split('<div class="info">')[0]
                assert 'Вес одной рыбы' in choice and 'Количество рыб' in choice, path
                variants = re.findall(r'data-variant="(\w+)"', choice)
                rates = {by_id[item]["price"] for item in variants}
                assert ('class="fish-rate-note"' in choice) == (len(rates) > 1), path
        else:
            assert "offers" not in product, path
    elif key in GUIDES:
        assert 'href="dostavka.html" aria-current="page"' not in html,path
        article = graph["Article"]
        assert article["headline"]==heading and article["url"]==url(key),path
        assert article["@id"]==page["mainEntity"]["@id"],path
        assert all(f'href="products/{sku}.html"' in html for sku in GUIDES[key]["items"] if by_id[sku]["available"]),path
    elif key not in {"index","dostavka","oplata","kontakty"}:
        assert page["@type"] == "CollectionPage", path
        section = {"raki":"crayfish","varenye-raki":"crayfish","zhivye-raki":"crayfish","ryba":"fish",
                   "ikra":"roe","moreprodukty":"seafood","podarochnye-nabory":"gifts","krevetki":"shrimp","catalog":""}[COLLECTIONS[key]["parent"] if key in COLLECTIONS else key]
        prep={"varenye-raki":"Варёные","zhivye-raki":"Живые"}.get(key)
        targets={p["id"] for p in catalog if p["available"] and (not section or groups[p["category"]]==section)
                 and (not prep or p["format"]==prep)}
        if key in COLLECTIONS:
            assert all(f'id="{part}"' in html for part in ('picker','delivery-help','category-faq','consult-checkout')),path
            assert 'Оформить заказ</button>' in html,path
            if key.endswith('-ikra'):
                assert 'тарталет' not in html.lower() and html.count('class="catch-group"')==1,path
            targets=set(members(key,by_id))
            assert targets and set(re.search(r'data-members="([^"]+)"',html)[1].split())==targets,path
            assert f'data-collection="{key}"' in html,path
            picks=json.loads(unescape(re.search(r'data-picks="([^"]+)"',html)[1]))
            assert [item['sku'] for item in picks] == ['p'+str(n) for row in COLLECTIONS[key]['skus'] for n in row],path
            assert all(item['sku'] in targets and item['link'].startswith('products/'+item['sku']+'.html?section='+key+'&') for item in picks),path
        directory=html.split('class="product-directory market-wrap"')[1].split("</section>")[0]
        assert sorted(targets)==sorted(re.findall(r'href="products/([pu]\d+)\.html(?:\?section=[a-z-]+)?"',directory)),path
        entries = graph["ItemList"]["itemListElement"]
        valid = {url(k) for k in targets}
        assert graph["ItemList"]["numberOfItems"] == len(entries) > 0, path
        assert len(set(e["url"] for e in entries)) == len(entries), path
        assert all(e["url"] in valid and e["position"] == i for i,e in enumerate(entries,1)), path
    for ref in re.findall(r'(?:src|href)="([^"#?]+)', html):
        if ":" not in ref:
            assert (path.parent / ref).exists(), (path, ref)
    if path.parent.name == "products":
        info = html.split('<div class="info">')[1].split("</section>")[0]
        about = unescape(info.split("</details>")[0])
        assert all(line in about for line in by_id[key]["description"].splitlines()), path
        labels = re.findall(r"<summary>.*?<b>(.*?)</b>", info)
        expect = ["О продукте", "Характеристики", "Доставка", "Оплата"]
        if path.stem.startswith("u"):
            expect.remove("Характеристики")
        assert [s.replace(" и самовывоз", "") for s in labels] == expect, (path, labels)
        assert 'class="help-order"' in html and 'href="tel:+375299737895"' in html.split('class="help-order"')[1].split("</section>")[0]
    if path.stem in {"raki","zhivye-raki","varenye-raki"}:
        assert 'class="to-calc"' not in html
        assert ('id="portions"' in html) == (path.stem == "raki")
print(f"Checked {len(pages)} pages and {len(catalog)} products")
