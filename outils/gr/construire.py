"""Prépare les tracés des GR servis par le site (donnees/gr/), à partir d'OpenStreetMap et de Copernicus.

  python3 construire.py extrait.osm.pbf            compte les GR et mesure leur poids, n'écrit rien
  python3 construire.py extrait.osm.pbf --ecrire   écrit aussi donnees/gr/

`extrait.osm.pbf` : les itinéraires pédestres et tout ce qu'ils contiennent (voir .github/workflows/gr.yml).
Un GR dont le tracé a de grands trous est laissé de côté : le site le demande alors au service en ligne.
"""
import gzip, json, math, os, re, sys
from collections import Counter

ROLES = {"", "main", "forward", "route", "link"}     # le reste (alternative, excursion, approach, backward…) est ignoré
TROU_MAX = 500      # m : au-delà, le tracé n'est pas continu
TOLERANCE = 3       # m : écart maximal du tracé simplifié (invisible une fois imprimé)
PAS_MAX = 100       # m : au moins un point tous les 100 m, pour le profil


def dist(a, b):
    """Distance en mètres entre deux points (lat, lon)."""
    c = math.cos(math.radians((a[0] + b[0]) / 2))
    return 111195 * math.hypot(a[0] - b[0], (a[1] - b[1]) * c)


# ------------------------------------------------------------------ assemblage
def ajoute(segs, w):
    """Ajoute le chemin w (liste de (id de nœud, (lat, lon))) au bout du dernier segment s'il le touche."""
    w = list(w)
    if not segs:
        segs.append(w); return
    s = segs[-1]
    if w[0][0] == w[-1][0] and len(w) > 2:            # rond-point ou boucle : on entre au nœud commun
        k = next((i for i, n in enumerate(w) if n[0] == s[-1][0]), None)
        if k is None:
            k = next((i for i, n in enumerate(w) if n[0] == s[0][0]), None)
            if k is not None and len(segs) == 1: s.reverse()
            else: k = None
        if k is not None:
            s.extend((w[k:-1] + w[:k + 1])[1:]); return
    fin, deb = s[-1][0], s[0][0]
    if w[0][0] == fin: s.extend(w[1:])
    elif w[-1][0] == fin: s.extend(w[::-1][1:])
    elif len(s) and len(segs) == 1 and w[0][0] == deb: s.reverse(); s.extend(w[1:])
    elif len(segs) == 1 and w[-1][0] == deb: s.reverse(); s.extend(w[::-1][1:])
    else:
        # le segment précédent finit par une boucle parcourue en trop (sortie de rond-point) : on la coupe
        for bout in (w[0], w[-1]):
            k = next((i for i in range(len(s) - 1, max(-1, len(s) - 60), -1) if s[i][0] == bout[0]), None)
            if k is not None and sum(dist(s[i][1], s[i + 1][1]) for i in range(k, len(s) - 1)) < 400:
                del s[k + 1:]
                s.extend((w if bout is w[0] else w[::-1])[1:]); return
        segs.append(w)


def recolle(segs):
    """Met bout à bout les segments, le plus proche d'abord. Rend (tracé, trous en mètres)."""
    segs = [s for s in segs if len(s) > 1]
    if not segs: return [], []
    i = max(range(len(segs)), key=lambda k: len(segs[k]))
    t, trous = segs.pop(i), []
    while segs:
        best = None
        for k, s in enumerate(segs):
            for cote, bout in ((1, t[-1]), (0, t[0])):
                for inv, b in ((0, s[0]), (1, s[-1])):
                    d = dist(bout[1], b[1])
                    if best is None or d < best[0]: best = (d, k, cote, inv)
        d, k, cote, inv = best
        s = segs.pop(k)
        if inv: s = s[::-1]
        t = t + s if cote else s[::-1] + t
        if d > 1: trous.append(d)
    return t, trous


def segments(rid, rels, ways, vus=()):
    """Segments continus d'une relation, sous-relations comprises. Compte aussi les chemins absents de l'extrait."""
    r, segs, absents = rels.get(rid), [], 0
    if r is None or rid in vus: return [], 1
    for typ, ref, role in r["members"]:
        if role not in ROLES or typ == "n": continue
        if typ == "w":
            w = ways.get(ref)
            if w and len(w) > 1: ajoute(segs, w)
            else: absents += 1
        else:
            sous, a = segments(ref, rels, ways, vus + (rid,))
            absents += a
            for s in sous: ajoute(segs, s)
    return segs, absents


def assemble(rid, rels, ways):
    segs, absents = segments(rid, rels, ways)
    t, trous = recolle(segs)
    return [p for _, p in t], trous, absents


# ------------------------------------------------------------------ simplification et altitudes
def simplifie(P):
    garde = {0, len(P) - 1}
    pile = [(0, len(P) - 1)]
    while pile:
        a, b = pile.pop()
        if b - a < 2: continue
        c = math.cos(math.radians(P[a][0]))
        dy, dx = P[b][0] - P[a][0], (P[b][1] - P[a][1]) * c
        L = dx * dx + dy * dy or 1e-18
        m, k = 0, -1
        for i in range(a + 1, b):
            py, px = P[i][0] - P[a][0], (P[i][1] - P[a][1]) * c
            t = max(0, min(1, (px * dx + py * dy) / L))
            e = math.hypot(px - t * dx, py - t * dy) * 111195
            if e > m: m, k = e, i
        if m > TOLERANCE:
            garde.add(k); pile += [(a, k), (k, b)]
    out = []
    for i in sorted(garde):
        if out:
            n = int(dist(out[-1], P[i]) // PAS_MAX)
            # points intermédiaires sur la ligne droite, seulement là où il faut une altitude de plus
            q = out[-1]
            if dist(q, P[i]) < 5000:
                for j in range(1, n + 1):
                    f = j / (n + 1)
                    out.append((q[0] + (P[i][0] - q[0]) * f, q[1] + (P[i][1] - q[1]) * f))
        out.append(P[i])
    return out


def altitudes(traces):
    """Altitude Copernicus GLO-30 de chaque point, dalle par dalle. Rend {id: [altitudes]}."""
    import rasterio
    from rasterio.errors import RasterioIOError
    dalles, res = {}, {i: [None] * len(P) for i, P in traces.items()}
    for i, P in traces.items():
        for k, p in enumerate(P):
            dalles.setdefault((math.floor(p[0]), math.floor(p[1])), []).append((i, k))
    for (la, lo), pts in sorted(dalles.items()):
        n = f"Copernicus_DSM_COG_10_{'N' if la >= 0 else 'S'}{abs(la):02d}_00_{'E' if lo >= 0 else 'W'}{abs(lo):03d}_00_DEM"
        try:
            with rasterio.open(f"/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif") as d:
                b, g, (ry, rx) = d.read(1), d.bounds, d.res
        except RasterioIOError as e:
            print("dalle absente", n, str(e)[:80]); continue
        h, w = b.shape
        for i, k in pts:
            p = traces[i][k]
            y = min(max((g.top - p[0]) / ry - .5, 0), h - 1.001); x = min(max((p[1] - g.left) / rx - .5, 0), w - 1.001)
            a, c = int(y), int(x); u, v = y - a, x - c
            res[i][k] = float(b[a, c] * (1 - u) * (1 - v) + b[a + 1, c] * u * (1 - v) + b[a, c + 1] * (1 - u) * v + b[a + 1, c + 1] * u * v)
    return res


def encode(P, alt):
    """Suite d'écarts [Δlat, Δlon, Δaltitude…] en 1e-5 degré et en mètres."""
    out, a, b, c = [], 0, 0, 0
    for p, z in zip(P, alt):
        x, y, z = round(p[0] * 1e5), round(p[1] * 1e5), round(z)
        out += [x - a, y - b, z - c]; a, b, c = x, y, z
    return out


# ------------------------------------------------------------------ lecture
def lis_pbf(f):
    import osmium
    rels, refs, ways, noeuds = {}, {}, {}, {}
    for o in osmium.FileProcessor(f):
        if o.is_relation():
            rels[o.id] = {"tags": dict(o.tags), "members": [(m.type, m.ref, m.role) for m in o.members]}
        elif o.is_way(): refs[o.id] = [n.ref for n in o.nodes]
        elif o.is_node(): noeuds[o.id] = (o.lat, o.lon)
    for i, ns in refs.items(): ways[i] = [(n, noeuds[n]) for n in ns if n in noeuds]
    return rels, ways


est_gr = lambda ref: bool(re.match(r"GR(?!\s*®?\s*(de\s*)?P)", ref or "", re.I))
est_grp = lambda ref: bool(re.match(r"GR\s*®?\s*(de\s*)?P", ref or "", re.I))


def main():
    f, ecrire = sys.argv[1], "--ecrire" in sys.argv
    rels, ways = lis_pbf(f)
    pied = {i: r for i, r in rels.items() if re.search(r"hiking|foot|walking", r["tags"].get("route", ""))}
    bilan, traces = Counter(), {}
    for nom, test in (("GR", est_gr), ("GRP", est_grp)):
        for i, r in pied.items():
            if not test(r["tags"].get("ref")): continue
            bilan[nom, "relations"] += 1
            P, trous, absents = assemble(i, rels, ways)
            if len(P) < 2: bilan[nom, "vides"] += 1; continue
            km = sum(dist(a, b) for a, b in zip(P, P[1:])) / 1000
            if max(trous, default=0) > TROU_MAX or absents: bilan[nom, "discontinus"] += 1; bilan[nom, "km discontinus"] += km; continue
            bilan[nom, "retenus"] += 1; bilan[nom, "km"] += km
            traces[i] = (nom, simplifie(P), km)
    alt = altitudes({i: t[1] for i, t in traces.items()})
    index, dossier = {}, os.path.join(os.path.dirname(__file__), "../../donnees/gr")
    if ecrire: os.makedirs(dossier, exist_ok=True)
    for i, (nom, P, km) in traces.items():
        if any(z is None for z in alt[i]): bilan[nom, "sans altitude"] += 1; continue
        t = rels[i]["tags"]
        txt = json.dumps({"ref": t["ref"], "name": t.get("name", ""), "p": encode(P, alt[i])}, ensure_ascii=False, separators=(",", ":"))
        bilan[nom, "octets"] += len(txt.encode()); bilan[nom, "octets gzip"] += len(gzip.compress(txt.encode()))
        if ecrire and nom == "GR":
            open(f"{dossier}/{i}.json", "w").write(txt); index[i] = round(km)
    if ecrire:
        json.dump({"source": "© contributeurs OpenStreetMap (ODbL) ; altitudes : produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved",
                   "km": index}, open(f"{dossier}/index.json", "w"), ensure_ascii=False, separators=(",", ":"))
    for nom in ("GR", "GRP"):
        refs = len({re.sub(r"[\s®]", "", r["tags"]["ref"]).upper() for r in pied.values() if (est_gr if nom == "GR" else est_grp)(r["tags"].get("ref"))})
        print(f"::notice title={nom}::{refs} références ; " + " ; ".join(f"{k[1]} : {round(v)}" for k, v in bilan.items() if k[0] == nom))


if __name__ == "__main__":
    main()
