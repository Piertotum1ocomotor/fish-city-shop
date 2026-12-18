"""JSON-LD for the static storefront. Generated during the normal site build."""
import json
import os
from html import escape
import re
from urllib.parse import urlsplit

BASE = os.environ.get("FISH_CITY_URL", "https://piertotum1ocomotor.github.io/fish-city-shop/").rstrip("/") + "/"
assert urlsplit(BASE).scheme in ("http", "https") and urlsplit(BASE).netloc
SHOP = BASE + "#shop"
SITE = BASE + "#website"
PHONE = "+375299737895"
SERVICE = {"dostavka": "Доставка", "oplata": "Оплата", "kontakty": "Контакты"}
UNITS = {"кг": ("KGM", "кг"), "шт.": ("H87", "шт."), "упак.": ("XPK", "упак.")}
# Also exported to catalog-cards.js so the initial visible list uses the same order.
WINDOW = 16
FIRST = {
    "all": ["p7","p35","p122","p78","p101","p129","p52","p142"],
    "fish": ["p35","p52","p18","p68","p42","p49","p72","p25"],
    "seafood": ["p129","p107","p142","p137","p111","p128","p135","p140"],
    "roe": ["p78","p81","p87","p91"],
    "shrimp": ["p122","p115","p120","p114"],
    "gifts": ["p146","p148","p154","p145"]
}


def url(key):
    if key == "index":
        return BASE
    return BASE + ("products/" if re.fullmatch(r"[pu]\d+", key) else "") + key + ".html"


def entity(identifier):
    return {"@id": identifier}


def store(detailed=False):
    result = {"@type":"OnlineStore", "@id":SHOP, "url":BASE, "name":"Fish City",
              "logo":BASE+"assets/logo.svg", "telephone":PHONE, "areaServed":"BY"}
    if detailed:
        result.update(
            sameAs=["https://www.instagram.com/fishcity.by/","https://t.me/Fish_City_By"],
            contactPoint={"@type":"ContactPoint", "telephone":PHONE, "contactType":"Заказы и консультации",
                          "areaServed":"BY","availableLanguage":"ru",
                          "hoursAvailable":{"@type":"OpeningHoursSpecification","opens":"09:00","closes":"19:30",
                                            "dayOfWeek":["https://schema.org/"+d for d in
                                                         ("Monday","Tuesday","Wednesday","Thursday","Friday","Saturday")]}})
    return result


def website():
    return {"@type":"WebSite","@id":SITE,"name":"Fish City","url":BASE,"inLanguage":"ru-BY","publisher":entity(SHOP)}


def trail(crumbs):
    entries = [{"@type":"ListItem","position":i,"name":name,"item":url(key)}
               for i,(key,name) in enumerate(crumbs,1)]
    return {"@type":"BreadcrumbList", "@id":url(crumbs[-1][0])+"#breadcrumbs","itemListElement":entries}


def product(p, card, category, family, box, gallery=()):
    key = p["id"]
    size = card["variant"].removesuffix(" · потрошёная") or (p["format"].replace(".",",") if p["available"] else "")
    if key == "p138":
        size = "400 г"
    name = card["name"]
    if size and size not in name:
        name += " · " + size
    images = [BASE + (p.get("imageFull") or p["image"])]
    if key == "p146":
        images.append(BASE+"assets/photos/p146-heart.jpg")
    images.extend(BASE+shot["file"] for shot in gallery)
    result = {"@type":"Product","@id":url(key)+"#product","name":name,"url":url(key),
              "description":p["description"].replace("\n"," "),"image":images,"category":category,"sku":key}
    if size:
        result["size"] = size
    if len(family)>1 and key in family and card["variant"]:
        group_id="fc-" + card["family"]
        result["inProductGroupWithID"] = group_id
        result["isVariantOf"]={
            "@type":"ProductGroup","@id":BASE+"#"+group_id,
            "name":card["name"],"productGroupID":group_id,
            "variesBy":["https://schema.org/size"],
            # Reference the full Product on this page and link to sibling pages by URL.
            "hasVariant":[{"@id":result["@id"],"url":url(k)} if k==key else {"url":url(k)} for k in family]
        }
    for brand in ("Охотоморье","Admiral Husso","Vici","Камча"):
        if brand in p["title"]:
            result["brand"] = {"@type":"Brand","name":brand}
            break
    if box:
        result["additionalProperty"]=[{"@type":"PropertyValue","name":"Что в наборе","value":", ".join(box)}]
    if p["available"]:
        code, unit = UNITS[p["unit"]]
        price = p["price"]
        assert isinstance(price,(int,float)) and price>0, key
        spec = {"@type":"UnitPriceSpecification","price":price,"priceCurrency":"BYN",
                "referenceQuantity":{"@type":"QuantitativeValue","value":1,"unitCode":code,"unitText":unit}}
        result["offers"]={"@type":"Offer","url":url(key),"seller":entity(SHOP),
                          "priceCurrency":"BYN","price":price,"priceSpecification":spec,
                          "availability":"https://schema.org/InStock"}
    else:
        # No price is displayed for these products. Do not create a zero-price offer.
        result["additionalProperty"]=[{"@type":"PropertyValue","name":"Наличие","value":"Временно нет в продаже"}]
    return result


def listing(key, group, prep, products, categories, cards):
    included = {k:p for k,p in products.items() if p["available"]
                and (not group or categories[p["category"]]["group"]==group)
                and (not prep or p["format"]=={"boiled":"Варёные","live":"Живые"}[prep])}
    ordered = list(dict.fromkeys([k for k in FIRST.get(group or "all",[]) if k in included]+list(included)))
    if group == "crayfish":
        ordered.sort(key=lambda k: included[k]["format"]!="Варёные")
    families = {}
    for k in ordered:
        families.setdefault(cards[k]["family"],[]).append(k)
    entries = []
    for variants in list(families.values())[:WINDOW]:
        # Match the Russian numeric order in the variant selector (Л1 precedes M).
        def sort_key(k):
            label = cards[k]["variant"]
            return (0 if label.startswith("Л") else 1,
                    [int(n) for n in re.findall(r"\d+",label)], label)
        chosen = min(variants,key=sort_key)
        entries.append({"@type":"ListItem","position":len(entries)+1,
                        "url":url(chosen),"name":cards[chosen]["name"]})
    return {"@type":"ItemList","@id":url(key)+"#items","numberOfItems":len(entries),"itemListElement":entries}


def inject(html, key, meta, kind="WebPage", crumbs=None, main=None, cover=None):
    page = {"@type":kind,"@id":url(key)+"#page","url":url(key),"name":meta["title"],
            "description":meta["description"],"inLanguage":"ru-BY","isPartOf":entity(SITE)}
    shop=store(key in ("index","kontakty"))
    graph=[page,website(),shop]
    if key in SERVICE:
        crumbs=[("index","Главная"),(key,SERVICE[key])]
    if crumbs:
        nav=trail(crumbs)
        page["breadcrumb"]=entity(nav["@id"])
        graph.append(nav)
    if key=="index":
        page["about"]=entity(SHOP)
    if key=="kontakty":
        shop.update(legalName="Крестьянское (фермерское) хозяйство «БелАкваРост»",taxID="693340865")
        page.update({"@type":"ContactPage","mainEntity":entity(SHOP),
                     "mentions":{"@type":"Place","name":"Самовывоз раков",
                                 "address":{"@type":"PostalAddress","streetAddress":"ул. Киевская, 12",
                                            "addressLocality":"Минск","addressCountry":"BY"}}})
    elif key=="dostavka":
        main={"@type":"Service","@id":url(key)+"#delivery","name":"Доставка рыбы, раков и морепродуктов",
              "areaServed":{"@type":"Country","name":"Беларусь"},"provider":entity(SHOP)}
    elif key=="oplata":
        page["about"]=entity(SHOP)
    if main:
        graph.append(main)
        page["mainEntity"]=entity(main["@id"])
    data=json.dumps({"@context":"https://schema.org","@graph":graph},ensure_ascii=False,
                    allow_nan=False,separators=(",",":")).replace("<",r"\u003c")
    tag='<script type="application/ld+json" id="fc-schema">'+data+'</script>'
    html=re.sub(r'<script type="application/ld\+json" id="fc-schema">.*?</script>',"",html,flags=re.S)
    assert html.count("</head>")==1
    # Replace, never accumulate metadata when rebuilding the handwritten pages.
    html=re.sub(r'<link rel="canonical"[^>]*>|<meta (?:property="og:[^"]+"|name="twitter:card")[^>]*>', "", html)
    image_key={"ryba":"p35","krevetki":"p122","ikra":"p81","moreprodukty":"p129",
               "podarochnye-nabory":"p146","zhivye-raki":"p6"}.get(key,"p7")
    image=main["image"][0] if kind=="ItemPage" else BASE+"assets/photos/"+image_key+".webp"
    article = main and main.get("@type")=="Article"
    if cover:
        image=BASE+cover
    fields={"url":url(key),"title":meta["title"],"description":meta["description"],"image":image,
            "site_name":"Fish City","locale":"ru_BY","type":"product" if kind=="ItemPage" else "article" if article else "website"}
    social="".join(f'<meta property="og:{k}" content="{escape(v)}">' for k,v in fields.items())
    tags=f'<link rel="canonical" href="{escape(url(key))}">'+social+'<meta name="twitter:card" content="summary_large_image">'
    robots="noindex,nofollow"
    if os.environ.get("FISH_CITY_INDEXABLE")=="1":
        if not os.environ.get("FISH_CITY_URL") or urlsplit(BASE).hostname.endswith("github.io"):
            raise ValueError("Set a production FISH_CITY_URL before enabling indexing")
        robots="noindex,follow" if kind=="ItemPage" and "offers" not in main else "index,follow"
    html=re.sub(r'<meta name="robots" content="[^"]+">',f'<meta name="robots" content="{robots}">',html)
    return html.replace("</head>",tags+tag+"</head>")


def write_sitemap(root,seo):
    from xml.etree import ElementTree as ET
    entries=ET.Element("urlset",xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    for key in sorted(seo):
        ET.SubElement(ET.SubElement(entries,"url"),"loc").text=url(key)
    ET.indent(entries)
    ET.ElementTree(entries).write(root/"sitemap.xml",encoding="utf-8",xml_declaration=True)
