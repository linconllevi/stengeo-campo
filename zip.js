// Cópia em arquivo .zip: abre em qualquer computador, com uma pasta por visita, e o app restaura a partir dela. Sem compressão, porque foto já vem comprimida.
const T = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
/** Monta o zip aos poucos, para não estourar a memória do celular com muitas fotos. */
export function novoZip() {
  const partes = [], indice = []; let pos = 0, n = 0;
  const cab = (sig, nome, soma, tam, extra) => { const v = new DataView(new ArrayBuffer(extra ? 46 : 30)), o = extra ? 2 : 0; v.setUint32(0, sig, true); if (extra) v.setUint16(4, 20, true); v.setUint16(4 + o, 20, true); v.setUint16(6 + o, 0x800, true); v.setUint16(12 + o, 0x21, true); v.setUint32(14 + o, soma, true); v.setUint32(18 + o, tam, true); v.setUint32(22 + o, tam, true); v.setUint16(26 + o, nome.length, true); if (extra) v.setUint32(42, extra.pos, true); return v.buffer; };
  return {
    por(nome, dado) {
      const b = typeof dado === 'string' ? new TextEncoder().encode(dado) : dado, q = new TextEncoder().encode(nome), s = crc(b);
      indice.push(cab(0x02014b50, q, s, b.length, { pos }), q); partes.push(cab(0x04034b50, q, s, b.length), q, new Blob([b])); pos += 30 + q.length + b.length; n++;
    },
    fim() { const i = new Blob(indice), v = new DataView(new ArrayBuffer(22)); v.setUint32(0, 0x06054b50, true); v.setUint16(8, n, true); v.setUint16(10, n, true); v.setUint32(12, i.size, true); v.setUint32(16, pos, true); return new Blob([...partes, i, v.buffer], { type: 'application/zip' }); }
  };
}
/** Lê um zip feito por novoZip: { nome: Blob }. */
export async function lerZip(arq) {
  const fim = new DataView(await arq.slice(Math.max(0, arq.size - 22)).arrayBuffer());
  if (fim.byteLength < 22 || fim.getUint32(0, true) !== 0x06054b50) throw new Error('Este arquivo não é uma cópia do app, ou chegou incompleto.');
  const d = new DataView(await arq.slice(fim.getUint32(16, true), fim.getUint32(16, true) + fim.getUint32(12, true)).arrayBuffer()), out = {};
  for (let p = 0, i = 0; i < fim.getUint16(10, true); i++) {
    if (d.getUint32(p, true) !== 0x02014b50 || d.getUint16(p + 10, true)) throw new Error('Este arquivo não é uma cópia do app.');
    const t = d.getUint32(p + 24, true), q = d.getUint16(p + 28, true), ini = d.getUint32(p + 42, true) + 30 + q;
    out[new TextDecoder().decode(new Uint8Array(d.buffer, p + 46, q))] = arq.slice(ini, ini + t); p += 46 + q + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
  }
  return out;
}
export const bytesDe = data => Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), c => c.charCodeAt(0));
export const dataDe = async (blob, mime) => { const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return `data:${mime};base64,${btoa(s)}`; };
