"""Pictos des pages de contenu (cadeaux, souvenirs, traces GPX), écrits dans la page en SVG : rien à télécharger.
Même famille que les pictos des affiches (js/pictos.js) : disque encre, dessin blanc plein, un seul détail en vert.
Grille : carré de 120, disque de rayon 60, dessin dans le carré 26-94. Traits de 4, bouts ronds. Aucune autre couleur.
Utilisés par outils/pages_chemins.py. Planche : python3 outils/dessins.py > /tmp/dessins.html"""
import math
ENCRE, BLANC, PAPIER, PIERRE, VERT, VERT_CLAIR, TEINTE = "#1a1c19", "#ffffff", "#f6f5f1", "#d8d6cf", "#2a9d55", "#3dbb6e", "#e2f3e7"   # charte (css/app.css) ; VERT_CLAIR : le vert du logo sur fond sombre
def b(d, t=""): return f'<path d="{d}" fill="{BLANC}"{t}/>'                                   # plein blanc
def v(d, t=""): return f'<path d="{d}" fill="{VERT_CLAIR}"{t}/>'                              # plein vert
def _t(d, c): return f'<path d="{d}" fill="none" stroke="{c}"/>'
def n(d): return _t(d, ENCRE)          # trait creusé dans le blanc
def tb(d): return _t(d, BLANC)         # trait blanc
def tv(d): return _t(d, VERT_CLAIR)    # trait vert
def rond(x, y, r): return f"M{x-r} {y}a{r} {r} 0 1 0 {2*r} 0a{r} {r} 0 1 0 {-2*r} 0z"
def rect(x, y, w, h, r=3): return f"M{x+r} {y}h{w-2*r}a{r} {r} 0 0 1 {r} {r}v{h-2*r}a{r} {r} 0 0 1 {-r} {r}h{-(w-2*r)}a{r} {r} 0 0 1 {-r} {-r}v{-(h-2*r)}a{r} {r} 0 0 1 {r} {-r}z"
def tourne(a, s, x=60, y=60): return f'<g transform="rotate({a} {x} {y})">{s}</g>'
def detoure(d, plein=b): return f'<path d="{d}" fill="{ENCRE}" stroke="{ENCRE}" stroke-width="8"/>' + plein(d)   # posé devant une autre forme, avec un jour autour
_CH = "M46 30h20v28c0 5 2 8 6 10l9 6c8 5 5 17-6 17H64c-5 0-8-1-11-4l-4-4c-2-2-3-5-3-8z"
def _coquille():
    p = lambda a, r: (60 + math.sin(math.radians(a)) * r, 91 - math.cos(math.radians(a)) * r)
    s = "M60 91" + "".join("L%.1f %.1f" % p(d, 50) for d in range(-50, 51, 5)) + "z"; s = b(s)
    for i in range(5):
        x0, y0 = p(-50 + 20 * i, 50); x1, y1 = p(-30 + 20 * i, 50); s += b(rond(round((x0 + x1) / 2, 1), round((y0 + y1) / 2, 1), round(math.hypot(x1 - x0, y1 - y0) / 2, 1)))
    return s
DESSINS = {
 "chaussettes": f'<g transform="translate(11 -3)">{b(_CH)}</g><g transform="translate(-11 3)">{detoure(_CH)}{v("M46 30h20v9H46z")}{n("M46 41h20")}</g>',
 "carte": b("M28 40l21-8 22 8 21-8v48l-21 8-22-8-21 8z") + n("M49 32v48M71 40v48") + detoure("M71 65c-8-10-11-14-11-20a11 11 0 0 1 22 0c0 6-3 10-11 20z", v) + b(rond(71, 45, 4)),
 "carnet": tourne(-8, b(rect(36, 28, 44, 62, 5)) + n("M46 28v62M56 42h14M56 52h14")) + tourne(34, detoure("M82 38h9v36l-4.500 9-4.500-9z", v), 86, 60),
 "drap": b(rect(26, 40, 7, 46, 3) + rect(26, 66, 68, 13, 3) + rect(87, 66, 7, 20, 3)) + b(rect(37, 53, 16, 10, 4)) + b("M56 63v-5a6 6 0 0 1 6-6h24a8 8 0 0 1 8 8v3z") + v("M76 26a12 12 0 1 0 10 18 10 10 0 0 1-10-18z"),
 "pique-nique": b(rect(26, 80, 68, 8, 4)) + b("M28 58l32-20a22 22 0 0 1 8 20zM28 62h40v14H28z") + n("M40 69h.1M54 68h.1M56 51h.1") + v("M82 56c-7-4-12 1-12 8 0 7 5 12 9 12 1 0 2-1 3-1s2 1 3 1c4 0 9-5 9-12 0-7-5-12-12-8z") + tv("M82 53c0-4 2-7 5-8"),
 "refuge": b("M60 28l34 28H84v32H36V56H26z") + n("M50 88V70h20v18") + v(rect(53, 73, 14, 15, 1)) + b("M76 30h8v14l-8-7z"),
 "livre": b("M58 40c-9-7-20-8-32-5v46c12-3 23-2 32 5zM62 40c9-7 20-8 32-5v46c-12-3-23-2-32 5z") + n("M34 48c6-1 11 0 16 2M34 59c6-1 11 0 16 2") + v("M68 70l9-16 6 9 3-4 5 10c-8-1-16-1-23 1z"),
 "secours": _t("M50 42v-5a5 5 0 0 1 5-5h10a5 5 0 0 1 5 5v5", BLANC) + b(rect(28, 42, 64, 46, 7)) + v("M55 52h10v8h8v10h-8v8H55v-8h-8V60h8z"),
 "journee": b(rect(30, 34, 54, 52, 6)) + n("M30 49h54") + tb("M43 28v10M71 28v10") + n("M42 60h.1M54 60h.1M42 72h.1") + detoure("M75 92c-12-9-17-14-17-21a9 9 0 0 1 17-4 9 9 0 0 1 17 4c0 7-5 12-17 21z", v),
 "gels": tourne(-8, b("M38 32h26v8l3 6-3 38H38l-3-38 3-6z") + n("M38 41h26") + v("M54 50L43 65h8l-3 12 11-15h-8z"), 50, 60) + b(rect(74, 62, 14, 26, 4) + "M72 54h18l-4 6H76z"),
 "flasque": b(rect(52, 26, 16, 9, 3)) + b("M46 39h28c-1 6 5 10 5 17v29c0 4-3 7-7 7H48c-4 0-7-3-7-7V56c0-7 6-11 5-17z") + v("M46 66c5-4 9 3 14 0s9-3 14 0v18c0 2-1 3-3 3H49c-2 0-3-1-3-3z"),
 "frontale": tb("M50 50c-14 0-22 4-22 11s8 11 22 11") + b(rect(46, 44, 20, 34, 6)) + n(rond(58, 61, 5)) + v("M71 54l22-14v42L71 68z"),
 "dossard": b(rect(27, 36, 66, 48, 5)) + v("M27 48v-7a5 5 0 0 1 5-5h56a5 5 0 0 1 5 5v7z") + n("M40 58l5-3v20M56 58c1-5 11-4 10 2-1 5-7 8-10 15h11M76 55h8c0 0 1 8-5 9 7 0 7 11-1 11-3 0-4-1-5-3"),
 "cloche": tourne(14, tb("M53 36c0-9 14-9 14 0") + b("M46 36h28l8 38H38z") + b(rect(33, 77, 54, 7, 3.500)) + v(rond(60, 90, 5)) + n("M44 48h32")) + tv("M26 50c-3 6-3 12 0 18M95 44c3 6 3 13 1 19"),
 "reconnaissance": b("M24 86l24-36 11 15 17-26 20 47z") + n("M68 52l4 5 5-5 4 5") + tb("M76 40V22") + v("M76 22l16 6-16 6z") + n("M42 86c4-9 15-4 18-12"),
 "massage": b(rect(28, 60, 64, 24, 12)) + n(rond(40, 72, 5)) + n("M58 60v24M68 60v24M78 60v24") + v(rond(74, 41, 12)) + n("M70 38h.1M78 38h.1M74 45h.1"),
 "medailles": b(rect(26, 30, 68, 8, 4)) + b("M34 42h10l-3 14h-4zM76 42h10l-3 14h-4z" + rond(39, 65, 8) + rond(81, 65, 8)) + v("M54 42h12l-3 22h-6z" + rond(60, 76, 11)) + n(rond(60, 76, 3)),
 "album": tourne(-10, b(rect(28, 32, 38, 46, 3)) + n("M34 64h26"), 47, 55) + tourne(8, detoure(rect(52, 40, 38, 46, 3)) + v("M57 71V45h28v26z") + b("M57 71l9-13 7 8 4-4 8 9z"), 71, 63),
 "credencial": b("M26 38l17-5 17 5 17-5 17 5v44l-17-5-17 5-17-5-17 5z") + n("M43 33v44M60 38v44M77 33v44") + v(rond(34.5, 50, 5) + rond(68.5, 64, 5) + "M46 48h11v11H46zM80 62h11v11H80z"),
 "coquille": _coquille(),
 "fichier": b("M40 26h27l17 17v46a5 5 0 0 1-5 5H41a5 5 0 0 1-5-5V31a5 5 0 0 1 4-5z") + n("M66 26v18h18") + tv("M46 80c4-16 12 2 16-10s7-6 12-12"),
 "etapes": tb("M34 84c0-18 24-8 26-24s16-6 20-18") + b(rond(34, 84, 8) + rond(59, 62, 8)) + n("M34 84h.1M59 62h.1") + detoure("M82 54c-8-10-11-14-11-19a11 11 0 0 1 22 0c0 5-3 9-11 19z", v) + b(rond(82, 35, 4)),
 "reglages": b(rect(30, 28, 44, 62, 3)) + n("M40 78h24M40 68h12") + v(rond(45, 43, 6)) + n(rond(61, 43, 4)) + detoure(rect(70, 50, 22, 40, 3)) + v("M75 55h12v12H75z") + n("M76 76h10"),
}
def dessin(nom):
    return f'<svg class="ch-dessin" viewBox="0 0 120 120" aria-hidden="true" focusable="false"><circle cx="60" cy="60" r="60" fill="{ENCRE}"/><g stroke-width="4" stroke-linecap="round" stroke-linejoin="round">{DESSINS[nom]}</g></svg>'.replace(".500", ".5")
def canal():
    """À vélo le long d'un canal bordé d'arbres (dessin large, page GPX), avec les seules couleurs de la charte."""
    arbres = "".join(f'<path d="M{x} 148V84" stroke="{ENCRE}" stroke-width="5"/><ellipse cx="{x}" cy="{y}" rx="33" ry="42" fill="{c}"/>' for x, y, c in ((44, 72, VERT), (140, 62, "#1f8443"), (236, 72, VERT), (440, 62, "#1f8443"), (532, 72, VERT), (618, 62, "#1f8443")))
    def velo(x, corps): return f'<g transform="translate({x} 0)" fill="none" stroke="{ENCRE}" stroke-width="4"><circle cy="146" r="17"/><circle cx="50" cy="146" r="17"/><path d="M0 146l14-26h26l10 26M14 120l10 26 16-26M24 146H0M40 120l-2-10h9"/><path d="M13 113l15 13-4 20" stroke-width="7"/><path d="M10 111c2-18 9-25 19-26l12 23" stroke="{corps}" stroke-width="11"/><circle cx="34" cy="70" r="9" fill="{ENCRE}" stroke="none"/><rect x="-14" y="115" width="17" height="15" rx="3" fill="{ENCRE}" stroke="none"/></g>'
    return f'<svg class="ch-large" viewBox="0 0 640 220" role="img" aria-label="Dessin de deux cyclistes avec des sacoches, le long d\'un canal bordé d\'arbres"><rect width="640" height="220" fill="{TEINTE}"/><circle cx="340" cy="42" r="19" fill="{BLANC}"/><g stroke-linecap="round" stroke-linejoin="round">{arbres}<path d="M0 163h640v57H0z" fill="{ENCRE}"/><path d="M0 146h640v18H0z" fill="{PIERRE}"/><path d="M424 192h112l-10 15h-90z" fill="{BLANC}"/><path d="M448 176h54v13h-54z" fill="{VERT_CLAIR}"/><path d="M40 190h36M120 204h50M250 188h40M330 204h30M580 198h34" fill="none" stroke="{VERT_CLAIR}" stroke-width="4"/>{velo(286, BLANC)}{velo(372, VERT_CLAIR)}</g></svg>'
if __name__ == "__main__":
    print(f'<meta charset="utf-8"><body style="margin:32px;background:{PAPIER};color:{ENCRE};display:grid;grid-template-columns:repeat(8,120px);gap:22px 26px;font:13px Inter,sans-serif;text-align:center">' + "".join(f"<div>{dessin(x)}{x}</div>" for x in DESSINS) + f'<div style="grid-column:1/9">{canal()}</div>')
