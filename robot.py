import os, json, random, time, urllib.request, urllib.parse

API_KEY = os.environ["PIXABAY_API_KEY"]
THEMES = [
    "dessin croquis", "illustration art", "manga anime", "portrait dessin",
    "architecture", "design interieur", "nature paysage", "mode style",
    "voyage", "art abstrait", "decoration", "voiture sport",
    "cuisine", "technologie", "animaux"
]

pins = []
existing_urls = set()
base = "https://pixabay.com" + "/api/"

for theme in THEMES:
    query = urllib.parse.quote(theme)
    url = f"{base}?key={API_KEY}&q={query}&image_type=all&lang=fr&per_page=30&page={random.randint(1, 5)}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req) as res:
            data = json.loads(res.read().decode())
        for photo in data.get("hits", []):
            img_url = photo["webformatURL"]
            if img_url not in existing_urls:
                existing_urls.add(img_url)
                tags = [t.strip() for t in photo.get("tags", theme).split(",")]
                pins.append({
                    "title": tags[0].capitalize() if tags else theme.capitalize(),
                    "tag": theme.split()[0],
                    "url": img_url
                })
        time.sleep(0.7)
    except Exception:
        pass

random.shuffle(pins)

with open("pins.json", "w", encoding="utf-8") as f:
    json.dump(pins[:600], f, ensure_ascii=False, indent=2)
