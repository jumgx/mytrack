#!/usr/bin/env python3
"""Nouveau numéro de version, à lancer avant chaque envoi qui touche js/, css/ ou une image : sans lui, les navigateurs gardent 30 jours l'ancien fichier (.htaccess).
Depuis la racine du dépôt : python3 outils/version.py
Change « ?v= » dans toutes les pages, récrit les deux listes de modules d'index.html, puis relance pages_chemins.py. Vérifie aussi qu'aucun module n'est demandé sans version."""
import glob, os, re, subprocess, sys
lire = lambda f: open(f, encoding="utf-8").read()
def ecrire(f, t): open(f, "w", encoding="utf-8").write(t)

def modules(entree):
    """Modules demandés dès l'ouverture par js/<entree>, dans l'ordre où le navigateur les découvre."""
    vus, file = [], [entree]
    while file:
        for m in re.findall(r'^(?:import|\}) .*?"\./([\w-]+\.js)"', lire("js/" + file.pop(0)), re.M):
            if m not in vus: vus.append(m); file.append(m)
    return vus

page = lire("index.html")
v = int(re.search(r"css/app\.css\?v=(\d+)", page).group(1)) + 1
tous = sorted(os.path.basename(f) for f in glob.glob("js/*.js") if not f.endswith("/app.js"))
liste = ('<script type="importmap">\n{ "imports": {\n' + ",\n".join(f'  "./js/{m}": "./js/{m}?v={v}"' for m in tous) + "\n} }\n</script>")
page, n = re.subn(r'<script type="importmap">.*?</script>', lambda m: liste, page, flags=re.S)
page, k = re.subn(r'(const MODULES = ")[^"]*', lambda m: m[1] + " ".join(m[:-3] for m in modules("app.js")), page)
assert n == k == 1, "liste des modules absente d'index.html"
ecrire("index.html", page)
for f in glob.glob("*.html"): ecrire(f, re.sub(r"\?v=\d+", f"?v={v}", lire(f)))
subprocess.run([sys.executable, "outils/pages_chemins.py"], check=True)

for f in glob.glob("*.html"):
    t = lire(f)
    for entree in re.findall(r'<script type="module" src="js/([\w-]+\.js)', t):
        for m in modules(entree): assert f'"./js/{m}": "./js/{m}?v={v}"' in t, f"{f} : js/{m} manque dans la liste des modules (importmap)"
print("version", v)
