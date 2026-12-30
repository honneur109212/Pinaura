import os, json, random, urllib.request, urllib.parse

PIXABAY_KEY = os.environ["PIXABAY_API_KEY"]
SUPA_URL = os.environ["SUPABASE_URL"]
SUPA_KEY = os.environ["SUPABASE_KEY"]

THEMES = ["dessin croquis", "illustration", "architecture", "design", "nature", "art", "voiture", "voyage", "mode"]
new_pins = []

p_base = "https://pixabay.com" + "/api/"
for theme in random.sample(THEMES, 5):
    q = urllib.parse.quote(theme)
    url = f"{p_base}?key={PIXABAY_KEY}&q={q}&image_type=all&lang=fr&per_page=20&page={random.randint(1, 5)}"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req) as res:
            for p in json.loads(res.read().decode()).get("hits", []):
                tag = (p.get("tags", theme).split(",")[0]).strip().capitalize()
                new_pins.append({"title": tag, "tag": theme.split()[0], "image_url": p["webformatURL"], "source": "pixabay"})
    except Exception as e:
        print("Erreur Pixabay", theme, e)

print(f"Pixabay: {len(new_pins)} images")

wiki_terms = ["Painting", "Drawing", "Architecture", "Sculpture", "Landscape"]
wq = urllib.parse.quote(random.choice(wiki_terms))
w_base = "https://wikimedia.org" + "/w/api.php"
wiki_url = f"{w_base}?action=query&generator=search&gsrsearch=filetype:bitmap+{wq}&gsrnamespace=6&gsrlimit=15&prop=imageinfo&iiprop=url&iiurlwidth=600&format=json"
try:
    req = urllib.request.Request(wiki_url, headers={"User-Agent": "PinAuraBot/1.0"})
    with urllib.request.urlopen(req) as res:
        pages = json.loads(res.read().decode()).get("query", {}).get("pages", {})
        for _, val in pages.items():
            info = val.get("imageinfo", [{}])[0]
            if info.get("thumburl"):
                clean_title = val.get("title", "Art").replace("File:", "").rsplit(".", 1)[0][:40]
                new_pins.append({"title": clean_title, "tag": "art-wiki", "image_url": info["thumburl"], "source": "wikimedia"})
except Exception as e:
    print("Erreur Wikimedia", e)

new_pins = list({p["image_url"]: p for p in new_pins}.values())
print(f"Total: {len(new_pins)} images")

headers = {
    "apikey": SUPA_KEY,
    "Authorization": f"Bearer {SUPA_KEY}",
    "Content-Type": "application/json",
    "Prefer": "resolution=ignore-duplicates"
}
req = urllib.request.Request(f"{SUPA_URL}/rest/v1/public_pins", data=json.dumps(new_pins).encode(), headers=headers, method="POST")
urllib.request.urlopen(req)
print("Envoye a Supabase")
