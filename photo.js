// Foto com código do lote, data, GPS e marca StenGEO. Baseado no app da REURB Silves.
const carregar = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Não foi possível abrir a imagem.')); i.src = src; });
let logo;
const dms = (v, lat) => {
  const t = Math.round(Math.abs(v) * 360000);
  return `${Math.floor(t / 360000)}° ${String(Math.floor((t % 360000) / 6000)).padStart(2, '0')}′ ${((t % 6000) / 100).toFixed(2).padStart(5, '0')}″ ${lat ? (v < 0 ? 'S' : 'N') : (v < 0 ? 'O' : 'L')}`;
};
/** origem 'camera': data e GPS são de agora. 'galeria': data do arquivo e sem GPS, porque não dá para garantir onde foi tirada. */
export async function prepararFoto(file, { lote, tipo, geo, origem, carimbo = true }) {
  const url = URL.createObjectURL(file);
  try {
    const img = await carregar(url), at = new Date(origem === 'galeria' ? file.lastModified : Date.now()).toISOString();
    const e = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * e); c.height = Math.round(img.naturalHeight * e);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    const g = origem === 'galeria' ? null : geo;
    if (carimbo) {
      logo ??= await carregar('./stengeo-logo.png');
      const u = Math.min(c.width, c.height), p = u * .025, f = Math.max(10, u * .026), l = f * 1.35;
      const linhas = [lote || 'Lote sem código', tipo, new Date(at).toLocaleString('pt-BR', { timeZone: 'America/Manaus', dateStyle: 'short', timeStyle: 'short' }),
        g ? `${dms(g.lat, true)}  ${dms(g.lng, false)}  ± ${g.acc} m` : origem === 'galeria' ? 'Foto da galeria, sem GPS' : 'GPS não capturado'];
      const lw = u * .22, lh = lw * logo.naturalHeight / logo.naturalWidth, h = Math.max(l * linhas.length, lh) + p * 2;
      x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, c.height - h, c.width, h);
      x.fillStyle = '#fff'; x.textBaseline = 'top';
      linhas.forEach((t, i) => { x.font = `${i ? 500 : 700} ${f}px Arial, sans-serif`; x.fillText(t, p, c.height - h + p + i * l, c.width - lw - p * 4); });
      x.fillRect(c.width - lw - p * 2, c.height - lh - p * 1.6, lw + p, lh + p * .6); x.drawImage(logo, c.width - lw - p * 1.5, c.height - lh - p * 1.3, lw, lh);
    }
    let q = .86, data = c.toDataURL('image/jpeg', q);
    while (data.length > 3500000 && q > .5) data = c.toDataURL('image/jpeg', (q -= .1));
    return { data, at, geo: g };
  } finally { URL.revokeObjectURL(url); }
}
export const lerPdf = file => new Promise((ok, no) => {
  if (file.size > 6e6) return no(new Error('O PDF passa de 6 MB. Digitalize com resolução menor.'));
  const r = new FileReader(); r.onload = () => ok({ data: 'data:application/pdf;base64,' + r.result.split(',')[1], at: new Date().toISOString(), geo: null }); r.onerror = () => no(new Error('Não foi possível ler o PDF.')); r.readAsDataURL(file);
});
