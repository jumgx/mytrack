// Date et position GPS écrites dans une photo JPEG par le téléphone. Lues ici, dans le navigateur : rien n'est envoyé.
export async function lireExif(file) {
  try {
    const v = new DataView(await file.slice(0, 262144).arrayBuffer()); if (v.getUint16(0) !== 0xFFD8) return {};
    let p = 2;
    while (p + 4 < v.byteLength) {
      const m = v.getUint16(p), n = v.getUint16(p + 2); if (m >> 8 !== 0xFF || m === 0xFFDA) return {};
      if (m === 0xFFE1 && v.getUint32(p + 4) === 0x45786966) return lire(v, p + 10);
      p += 2 + n;
    }
  } catch { /* fichier sans données lisibles */ }
  return {};
}
function lire(v, o) {
  const le = v.getUint16(o) === 0x4949, u16 = p => v.getUint16(p, le), u32 = p => v.getUint32(p, le);
  const ifd = p => { const r = {}; for (let i = 0, n = u16(p); i < n; i++) { const e = p + 2 + i * 12; r[u16(e)] = { n: u32(e + 4), e: e + 8 }; } return r; };
  const texte = t => { let s = ""; const p = t.n > 4 ? o + u32(t.e) : t.e; for (let i = 0; i < t.n; i++) { const c = v.getUint8(p + i); if (c) s += String.fromCharCode(c); } return s; };
  const angle = t => { const p = o + u32(t.e), q = i => u32(p + i * 8) / (u32(p + i * 8 + 4) || 1); return q(0) + q(1) / 60 + q(2) / 3600; };
  const out = {}, zero = ifd(o + u32(o + 4));
  try { const x = zero[0x8769] && ifd(o + u32(zero[0x8769].e)), t = x?.[0x9003] || zero[0x132], m = t && /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/.exec(texte(t)); if (m && +m[1] > 1900) out.when = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`; } catch { /* pas de date */ }
  try { const g = zero[0x8825] && ifd(o + u32(zero[0x8825].e)); if (g?.[2] && g[4]) { const la = angle(g[2]) * (texte(g[1]) === "S" ? -1 : 1), lo = angle(g[4]) * (texte(g[3]) === "W" ? -1 : 1); if (Math.abs(la) <= 90 && Math.abs(lo) <= 180 && (la || lo)) Object.assign(out, { lat: la, lon: lo }); } } catch { /* pas de position */ }
  return out;
}
