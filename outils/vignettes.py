#!/usr/bin/env python3
"""Petites vignettes de l'accueil (assets/styles/mini/), tirées de assets/styles/ : à relancer quand une image de ce dossier change.
Depuis la racine du dépôt : python3 outils/vignettes.py   (demande Pillow)"""
import glob, os
from PIL import Image
os.makedirs("assets/styles/mini", exist_ok=True)
for f in sorted(glob.glob("assets/styles/*.jpg")):
    im = Image.open(f).convert("RGB")
    im.resize((132, round(132 * im.height / im.width)), Image.LANCZOS).save(f"assets/styles/mini/{os.path.basename(f)}", quality=82, optimize=True)
