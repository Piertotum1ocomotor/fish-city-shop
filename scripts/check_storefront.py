"""Offline checks for the published HTML, without contacting the order service."""
from html import unescape
import json, re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
pages = sorted(root.glob("*.html")) + sorted((root / "products").glob("*.html"))
catalog = json.loads((root / "catalog-data.json").read_text())["products"]
seo = json.loads((root / "scripts/seo.json").read_text())
assert {p.stem for p in pages} == set(seo)
assert {p.stem for p in pages if p.parent.name == "products"} == {item["id"] for item in catalog}
for key in ("title", "description"):
    assert len({entry[key] for entry in seo.values()}) == len(pages), key
for path in pages:
    html = path.read_text()
    assert len(re.findall(r"<title>(.*?)</title>", html)) == 1, path
    assert unescape(re.search(r"<title>(.*?)</title>", html)[1]) == seo[path.stem]["title"], path
    descriptions = re.findall(r'<meta name="description" content="([^"]+)"', html)
    assert [unescape(value) for value in descriptions] == [seo[path.stem]["description"]], path
    for ref in re.findall(r'(?:src|href)="([^"#?]+)', html):
        if ":" not in ref:
            assert (path.parent / ref).exists(), (path, ref)
    if path.parent.name == "products":
        info = html.split('<div class="info">')[1].split("</section>")[0]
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
