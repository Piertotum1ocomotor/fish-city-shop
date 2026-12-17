"""Offline checks for the published HTML, without contacting the order service."""
from html import unescape
import json, re
from pathlib import Path
from structured_data import BASE, url

root = Path(__file__).resolve().parents[1]
pages = sorted(root.glob("*.html")) + sorted((root / "products").glob("*.html"))
catalog = json.loads((root / "catalog-data.json").read_text())["products"]
seo = json.loads((root / "scripts/seo.json").read_text())
assert {p.stem for p in pages} == set(seo)
assert {p.stem for p in pages if p.parent.name == "products"} == {item["id"] for item in catalog}
for key in ("title", "description"):
    assert len({entry[key] for entry in seo.values()}) == len(pages), key
by_id = {p["id"]: p for p in catalog}
assert len({p["description"] for p in catalog}) == len(catalog)
for path in pages:
    html = path.read_text()
    assert len(re.findall(r"<title>(.*?)</title>", html)) == 1, path
    assert unescape(re.search(r"<title>(.*?)</title>", html)[1]) == seo[path.stem]["title"], path
    descriptions = re.findall(r'<meta name="description" content="([^"]+)"', html)
    assert [unescape(value) for value in descriptions] == [seo[path.stem]["description"]], path
    # Beside the text wordmark only the standalone fish symbol should appear.
    logos = re.findall(r'<a class="(?:fc-brand|logo)"[^>]*>(.*?)</a>',html)
    assert len(logos) == (2 if path.stem in by_id else 1), path
    assert all('assets/fish-mark.svg"' in logo and logo.count('Fish City') == 1 for logo in logos), path
    if path.stem == "index":
        for title, key in (("Варёные раки","p7"),("Живые раки","p6")):
            assert f'href="products/{key}.html">{title}</a>' in html, title
        assert not re.search(r'href="(?:varenye|zhivye)-raki\.html', html)
        assert 'href="raki.html"' in html
    key = path.stem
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
        assert product["sku"] == key and product["url"] == url(key), path
        assert product["description"] == p["description"].replace("\n"," "), path
        assert all(src.startswith(BASE) and (root/src[len(BASE):]).is_file() for src in product["image"]), path
        if p["available"]:
            offer = product["offers"]
            spec = offer["priceSpecification"]
            qty = spec["referenceQuantity"]
            assert offer["url"] == url(key) and offer["availability"] == "https://schema.org/InStock", path
            assert offer["price"] == spec["price"] == p["price"] > 0, path
            assert offer["priceCurrency"] == spec["priceCurrency"] == "BYN", path
            assert qty["value"] == 1 and qty["unitText"] == p["unit"], path
        else:
            assert "offers" not in product, path
    elif key not in {"index","dostavka","oplata","kontakty"}:
        assert page["@type"] == "CollectionPage", path
        entries = graph["ItemList"]["itemListElement"]
        valid = {url(p["id"]) for p in catalog if p["available"]}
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
