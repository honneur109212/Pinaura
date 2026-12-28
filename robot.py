import os, json, random, urllib.request, urllib.parse

API_KEY = os.environ["PIXABAY_API_KEY"]
THEMES = ["architecture", "design", "nature", "mode", "voyage", "art", "decoration", "voiture"]
theme = random.choice(THEMES)

query = urllib.parse.quote(theme)
base = "https://pixabay.com" + "/api/"
url = f"{base}?key={API_KEY}&q={query}&image_type=photo&lang=fr&per_page=15&page={random.randint(1, 15)}"
req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})

with urllib.request.urlopen(req) as res:
    data = json.loads(res.read().decode())

with open("pins.json", "r", encoding="utf-8") as f:
    pins = json.load(f)

existing_urls = {p["url"] for p in pins}
for photo in data.get("hits", []):
    img_url = photo["webformatURL"]
    if img_url not in existing_urls:
        tags = [t.strip() for t in photo.get("tags", theme).split(",")]
        pins.insert(0, {
            "title": tags[0].capitalize() if tags else theme.capitalize(),
            "tag": theme,
            "url": img_url
        })

with open("pins.json", "w", encoding="utf-8") as f:
    json.dump(pins[:300], f, ensure_ascii=False, indent=2)
