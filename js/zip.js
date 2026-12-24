// Archive ZIP sans compression (les JPG le sont déjà) : réunit les affiches de tous les styles en un seul fichier.

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n; });
export function crc32(u8) { let c = ~0; for (let i = 0; i < u8.length; i++) c = TABLE[(c ^ u8[i]) & 255] ^ c >>> 8; return ~c >>> 0; }

// Noms de fichiers en ASCII. Chaque image devient un Blob dès son ajout, pour ne pas occuper la mémoire de la page.
export function newZip(date = new Date()) {
  const parts = [], central = [];
  const time = date.getHours() << 11 | date.getMinutes() << 5 | date.getSeconds() >> 1;
  const day = date.getFullYear() - 1980 << 9 | date.getMonth() + 1 << 5 | date.getDate();
  let offset = 0;
  const record = (size, fields) => { const v = new DataView(new ArrayBuffer(size)); let p = 0; for (const [n, x] of fields) { n === 4 ? v.setUint32(p, x, true) : v.setUint16(p, x, true); p += n; } return v.buffer; };
  return {
    add(name, bytes) {
      const n = new TextEncoder().encode(name);
      const common = [[2, 20], [2, 0], [2, 0], [2, time], [2, day], [4, crc32(bytes)], [4, bytes.length], [4, bytes.length], [2, n.length], [2, 0]];
      parts.push(record(30, [[4, 0x04034b50], ...common]), n, new Blob([bytes]));
      central.push(record(46, [[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), n);
      offset += 30 + n.length + bytes.length;
    },
    blob() {
      const size = central.reduce((s, b) => s + b.byteLength, 0), count = central.length / 2;
      return new Blob([...parts, ...central, record(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, count], [2, count], [4, size], [4, offset], [2, 0]])], { type: "application/zip" });
    },
  };
}
