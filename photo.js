// Foto com data, GPS, altitude, município, o que ela mostra, código do lote e logo, no modelo que Linconl enviou em 01/01/2027. Baseado no app da REURB Silves.
const carregar = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Não foi possível abrir a imagem.')); i.src = src; });
let logo;
const dms = (v, lat) => {
  const t = Math.round(Math.abs(v) * 360000);
  return `${Math.floor(t / 360000)}° ${String(Math.floor((t % 360000) / 6000)).padStart(2, '0')}' ${((t % 6000) / 100).toFixed(2).padStart(5, '0')}" ${lat ? (v < 0 ? 'S' : 'N') : (v < 0 ? 'O' : 'L')}`;
};
/** origem 'camera': data e GPS são de agora. 'galeria': data do arquivo e sem GPS, porque não dá para garantir onde foi tirada. */
export async function prepararFoto(file, { lote, local, tipo, geo, origem, carimbo = true }) {
  const url = URL.createObjectURL(file);
  try {
    const img = await carregar(url), at = new Date(origem === 'galeria' ? file.lastModified : Date.now()).toISOString();
    const e = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * e); c.height = Math.round(img.naturalHeight * e);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    const g = origem === 'galeria' ? null : geo;
    if (carimbo) {
      logo ??= await carregar('./stengeo-logo.png');
      const u = Math.min(c.width, c.height), m = u * .025, f = Math.max(10, u * .0245), l = f * 1.32;
      const linhas = [new Date(at).toLocaleString('pt-BR', { timeZone: 'America/Manaus', dateStyle: 'short', timeStyle: 'short' }).replace(/^(\d+\/\d+)\/(\d\d),/, '$1/20$2,'),
        g ? `${dms(g.lat, true)}  ${dms(g.lng, false)}` : origem === 'galeria' ? 'Foto da galeria, sem GPS' : 'GPS não capturado',
        g?.alt != null ? `Altitude: ${g.alt.toFixed(1)} m` : '', local, `${tipo} - ${lote || 'lote sem código'}`].filter(Boolean);
      // Sombra suave no pé da foto e no texto, para ler em foto clara ou escura sem esconder a imagem.
      const lh = l * 3.6, lw = lh * logo.naturalWidth / logo.naturalHeight, pe = c.height - m;
      const alto = l * 5 + m * 3, s = x.createLinearGradient(0, c.height - alto, 0, c.height); s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(.45, 'rgba(0,0,0,.28)'); s.addColorStop(1, 'rgba(0,0,0,.45)'); x.fillStyle = s; x.fillRect(0, c.height - alto, c.width, alto);
      x.textBaseline = 'alphabetic'; x.font = `500 ${f}px Roboto, Arial, sans-serif`; x.shadowColor = 'rgba(0,0,0,.85)'; x.shadowBlur = f * .2; x.fillStyle = '#fff';
      linhas.forEach((t, i) => { const y = pe - f * .12 - (linhas.length - 1 - i) * l, max = c.width - lw - m * 3; x.fillText(t, m, y, max); x.fillText(t, m, y, max); });
      // A logo acompanha o tamanho do texto: pouco mais de três linhas e meia, com um halo branco fino.
      x.shadowColor = '#fff'; x.shadowBlur = f * .18; for (let i = 0; i < 4; i++) x.drawImage(logo, c.width - lw - m, pe - lh, lw, lh); x.shadowColor = 'transparent'; x.shadowBlur = 0;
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
