#!/usr/bin/env python3
"""Petites vignettes de l'accueil (assets/styles/mini/<chemin>-<style>.jpg), tirées des affiches d'exemple : à relancer quand l'une d'elles change.
Depuis la racine du dépôt : python3 outils/vignettes.py   (demande Pillow)"""
import glob, os
from PIL import Image, ImageOps
os.makedirs("assets/styles/mini", exist_ok=True)
for f in glob.glob("assets/styles/mini/*.jpg"): os.remove(f)
for t in ["gr70-stevenson", "gr65-compostelle", "tmb-mont-blanc", "gr20-corse", "gr71c-templiers"]:
    for f in [f"exemples/{t}.jpg", *sorted(glob.glob(f"exemples/styles/{t}-*.jpg"))]:
        s = "carte" if f == f"exemples/{t}.jpg" else f[len(f"exemples/styles/{t}-"):-4]
        # la clé du chemin est celle de TRAILS dans js/app.js
        ImageOps.fit(Image.open(f).convert("RGB"), (132, 187), Image.LANCZOS).save(f"assets/styles/mini/{t.split('-')[0].removesuffix('c')}-{s}.jpg", quality=82, optimize=True)
