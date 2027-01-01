import * as db from './storage.js';
import { prepararFoto, lerPdf } from './photo.js';
import * as voz from './voz.js';
import { novoZip, lerZip, bytesDe, dataDe } from './zip.js';
import { etapas, visivel, impedimentos, emBranco, lembretes, rotulos, nomeItem, cpfValido, documentoValido, daBase, aConferir, valorBase, acertarConf, eFlorestal, alvoDe, falasDe, nomesFalas, paraEnvio, mascara, SEM_GPS, TIPOS, LISTAS, FUNCOES, FOTOS, DOCS } from './schema.js';

const VERSAO = '1.16'; // mude junto com sw.js
const $ = s => document.querySelector(s), main = $('#main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const uuid = () => crypto.randomUUID();
const op = (l, v, vazio = 'Selecione') => `<option value="">${vazio}</option>` + l.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('');
let ap, base, fichas = { v: '', d: {} }, lotes = [], pos = null, v = null, etapa = 0, ficha = null, tela = 'lotes', busca = '', filtro = 'todos', enviando = false, temporizador, pedidos = [], respostas = {}, pedido = null, minimo = '';

function aviso(t) { $('#aviso').textContent = t; clearTimeout(aviso.t); aviso.t = setTimeout(() => ($('#aviso').textContent = ''), 6000); }
/** O navegador que abre por dentro do WhatsApp, Instagram ou Facebook tem armazenamento à parte, que se perde. Ali ninguém começa cadastro. */
const embutido = /; wv\)|FBAN|FBAV|FB_IAB|Instagram|WhatsApp|\bLine\//.test(navigator.userAgent);
const avisoEmbutido = () => `<div class="aviso"><b>Abra o app no ${/iPhone|iPad/.test(navigator.userAgent) ? 'Safari' : 'Chrome'}.</b> Você está no navegador de dentro de outro aplicativo, como o WhatsApp. O que for guardado aqui pode sumir, por isso não dá para cadastrar por aqui.${/Android/.test(navigator.userAgent) ? `<a class="b" style="text-align:center;text-decoration:none;color:#fff" href="intent://${esc(location.host + location.pathname)}#Intent;scheme=https;package=com.android.chrome;end">Abrir no Chrome</a>` : ''}<button class="b s" data-copiar>Copiar o endereço</button></div>`;
const menor = (a, b) => { const [x, y] = [a, b].map(t => String(t).split('.').map(Number)); return (x[0] - y[0] || x[1] - y[1]) < 0; };
const velho = () => Boolean(minimo) && menor(VERSAO, minimo);
const seguro = fn => async (...a) => { try { return await fn(...a); } catch (e) { aviso(e.message || 'Algo deu errado. Tente de novo.'); } };

/* ───── Receptor ───── */
async function chamar(action, extra = {}) {
  if (!CONFIG.endpoint) throw new Error('O app ainda não foi ligado ao Google. Avise a coordenação.');
  const c = new AbortController(), t = setTimeout(() => c.abort(), 90000);
  let r;
  try {
    r = await (await fetch(CONFIG.endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, deviceId: ap.id, deviceToken: ap.token, appVersion: VERSAO, ...extra }), redirect: 'follow', credentials: 'omit', signal: c.signal })).json();
  } catch { throw new Error('Sem resposta do Google. O envio continua quando a internet voltar.'); } finally { clearTimeout(t); }
  if (!r.ok) throw Object.assign(new Error(r.error || 'Envio recusado.'), { code: r.code });
  return r;
}
async function atualizarBase() {
  const r = await chamar('base', { versao: base?.versao, fichas: fichas.v });
  const antes = base?.num;
  if (r.base) base = { versao: r.versao, ...r.base };
  if (!base) throw new Error('A lista de lotes não veio completa. Tente de novo.');
  base.situacao = r.lotes; base.em = new Date().toISOString();
  if (r.fichas) { fichas = { v: r.versaoFichas, d: r.fichas }; await db.set('fichas', fichas); }
  await db.set('base', base); montarLotes();
  if (loteAtual && antes != null) { const x = { lote: loteAtual, num: antes }; emDia(x); loteAtual = x.lote; } // a tela aberta continua no mesmo lote
  for (const x of await db.todos('visitas')) if (x.id !== v?.id && emDia(x)) await db.salvar('visitas', x);
  if (v && emDia(v)) await guardar();
}
/** O que a base sabe do lote (nome, CPF, telefone, imóvel). Fica só no celular de quem está ativo. */
const fichaDe = c => fichas.d[c] || {};
async function apagarFichas() { if (!fichas.v) return; fichas = { v: '', d: {} }; await db.set('fichas', fichas); }
/** Depois de uma troca de códigos, põe na visita guardada o código que o lote tem hoje. Diz se mudou. */
function emDia(r) {
  const T = base?.trocas || [], i = T.findIndex(t => t.id === r.num), j = T.findIndex(t => t.id === base?.num);
  // Sem numeração conhecida ou já enviada sem ela: fica como está. O Google confere de novo na chegada.
  if (r.num == null || (r.num && i < 0) || j <= i || ((r.confirmada || r.estado === 'enviada') && !r.numGoogle)) return false;
  let c = T.slice(i + 1, j + 1).reduce((x, t) => t.de[x] || x, r.lote);
  if (j === T.length - 1) c = base.juntas?.[c] || c;
  r.num = base.num; r.lote = c;
  return true;
}
function montarLotes() {
  const g = Object.fromEntries((base?.lotes || []).map(l => [l.c, l]));
  // Códigos livres (sem parcela e sem nome) não aparecem: são atribuídos pelo receptor.
  lotes = (base?.situacao || []).map(s => ({ ...g[s.c], e: g[s.c]?.t, area: g[s.c]?.a, ...s })).filter(l => l.n || l.sg || l.t !== '0').sort((a, b) => (ordem(a) < ordem(b) ? -1 : 1));
}
const ordem = l => l.c; // o código segue a linha, de Porto Velho a Humaitá
// Um código da Âmbar é um lote, mesmo quando ocupa duas parcelas e tem duas linhas. Vale a linha mais visitada.
function unicos(l) { const m = new Map(); for (const x of l) { const k = x.cb || x.c, y = m.get(k); if (!y || +x.t > +y.t) m.set(k, x); } return [...m.values()]; }
const trecho = l => (l.k0 == null ? '' : 'km ' + String(l.k0).replace('.', ',') + (l.k1 != null && l.k1 !== l.k0 ? ' a ' + String(l.k1).replace('.', ',') : ''));
const umaAba = fn => (navigator.locks ? navigator.locks.request('stengeo-campo-envio', { ifAvailable: true }, t => (t ? fn() : undefined)) : fn());
const enviar = seguro(manual => umaAba(() => enviarTudo(manual)));
async function enviarTudo(manual) {
  if (enviando || !navigator.onLine || !ap.token) { if (manual && !navigator.onLine) aviso('Sem internet agora. O envio é automático quando ela voltar.'); return; }
  enviando = true;
  try {
    let user;
    try { const s = await chamar('status'); user = s.user; minimo = s.minimo || ''; if (s.pedidos) { pedidos = s.pedidos; await db.set('pedidos', pedidos); } } catch (e) { if (e.code === 'UNKNOWN') { ap.user = { ...ap.user, status: 'Removido' }; await db.set('aparelho', ap); await apagarFichas(); } throw e; }
    ap.user = user; await db.set('aparelho', ap);
    if (user.status !== 'Ativo') { await apagarFichas(); if (user.status === 'Aguardando') await atualizarBase().catch(() => {}); if (manual) aviso(user.status === 'Bloqueado' ? 'Seu acesso está bloqueado pela coordenação.' : 'Seu cadastro ainda aguarda liberação.'); return; }
    if (velho()) throw new Error('Este app está desatualizado. Atualize para enviar. Nada se perdeu.');
    let erro;
    for (const r of (await db.todos('visitas')).filter(x => x.estado === 'pendente').sort((a, b) => (a.fim < b.fim ? -1 : 1))) {
      try {
        const arqs = await db.arquivosDe(r.id);
        if (!r.confirmada) {
          // Última chance de levar o texto do áudio. Se não der, a visita vai assim mesmo, com o áudio, e a coordenação completa.
          if (arqs.some(a => a.classe === 'audio')) { await escreverFalas(r.id); Object.assign(r, await db.ler('visitas', r.id)); }
          const { id, receipt, tipo, lote, num, inicio, fim, geo, conf, base: daBaseAntes, rel } = r, { dados, falas } = paraEnvio(r), quantos = c => arqs.filter(a => a.classe === c).length;
          const x = await chamar('submit', { record: { id, receipt, tipo, lote, num: num || '', inicio, fim, geo, dados, conf, base: daBaseAntes, rel, falas, fotos: quantos('foto'), docs: quantos('documento'), audios: quantos('audio') } });
          if (x.id !== id || x.receipt !== receipt) throw new Error('O Google não confirmou o recibo da visita.');
          Object.assign(r, { confirmada: true, lote: x.codigo, rai: x.rai }, x.num == null ? {} : { num: x.num, numGoogle: true }); await db.salvar('visitas', r);
        }
        for (const a of arqs) if (!a.enviado) {
          const { id, visita, classe, tipo, at, geo, origem, data } = a;
          if ((await chamar('file', { file: { id, visita, classe, tipo, at, geo, origem, data } })).id !== id) throw new Error('O Google não confirmou um dos arquivos.');
          await db.salvar('arquivos', { ...a, enviado: true });
        }
        await conferirNoGoogle(r);
        delete r.erro; Object.assign(r, { estado: 'enviada', conferida: true, enviadaEm: new Date().toISOString() });
      } catch (e) { r.erro = e.message; erro = e; }
      await db.salvar('visitas', r);
      if (erro && erro.code !== 'ERROR') break; // sem internet ou acesso: não adianta tentar as outras
    }
    if (!erro || erro.code === 'ERROR') await enviarRespostas().catch(e => { erro = e; });
    await atualizarBase().catch(() => {});
    for (const x of await abertas()) if (x.estado === 'rascunho') await escreverFalas(x.id);
    if (erro) throw erro;
    if (manual) aviso('Tudo enviado e confirmado pelo Google.');
  } finally { enviando = false; agendarCopia(1500); if (!['form', 'pedido'].includes(tela) && document.activeElement?.id !== 'q') desenhar(); }
}

/* ───── Correção pedida pela coordenação ─────
   respostas = { id do pedido: { em, texto, geo, pronta } }. Os arquivos da resposta ficam no banco com visita = id do pedido, até o Google confirmar. */
const salvarRespostas = () => db.set('respostas', respostas);
const abertos = () => pedidos.filter(p => !(respostas[p.id]?.pronta && respostas[p.id].em === p.em));
async function enviarRespostas() {
  for (const p of [...pedidos]) {
    const r = respostas[p.id]; if (!r?.pronta || r.em !== p.em) continue;
    const mandar = async so => { for (const a of await db.arquivosDe(p.id)) if (so ? so.includes(a.id) : !a.enviado) { const { enviado, ...f } = a; if ((await chamar('file', { file: { ...f, visita: p.visita } })).id !== a.id) throw new Error('O Google não confirmou um dos arquivos.'); await db.salvar('arquivos', { ...a, enviado: true }); } };
    const responder = async () => chamar('responder', { id: p.id, em: p.em, texto: r.texto, geo: r.geo || null, arquivos: await db.idsDe(p.id) });
    await mandar(); let x = await responder(); if (x.faltam.length) { await mandar(x.faltam); x = await responder(); }
    if (x.faltam.length) throw new Error('Parte da correção não chegou ao Google. O app envia de novo.');
    for (const i of await db.idsDe(p.id)) await db.apagar('arquivos', i);
    delete respostas[p.id]; await salvarRespostas(); pedidos = pedidos.filter(y => y !== p); await db.set('pedidos', pedidos);
  }
}
const avisoPedidos = () => pedidos.map(p => { const r = respostas[p.id], ok = r?.pronta && r.em === p.em; return `<div class="aviso"><b>${ok ? 'Correção respondida, esperando envio' : 'A coordenação pediu uma correção'}</b><br>${esc(p.c)} · ${esc(TIPOS[p.tipo])} de ${esc(p.dia)}<br>${esc(p.texto)}${ok ? '' : `<button class="b" data-pedido="${esc(p.id)}">Corrigir ou justificar</button>`}</div>`; }).join('');
const avisoVelho = () => (velho() ? '<div class="aviso"><b>Atualize o app para enviar.</b> Esta versão não envia mais. Suas visitas estão guardadas e vão sozinhas depois de atualizar.<button class="b" data-atualizar>Atualizar agora</button></div>' : '');
async function telaPedido() {
  const p = pedidos.find(x => x.id === pedido); if (!p) return ir('lotes');
  if (respostas[p.id]?.em !== p.em) { respostas[p.id] = { ...respostas[p.id], em: p.em, pronta: false }; await salvarRespostas(); }
  const r = respostas[p.id], arqs = await db.arquivosDe(p.id); if (tela !== 'pedido') return;
  main.innerHTML = `<button class="b s" data-ir="lotes">← Lotes</button><h1>Correção pedida</h1><section class="bloco"><p class="nome">${esc(p.c)}${p.rai ? ' · ' + esc(p.rai) : ''}</p><p class="m">${esc(TIPOS[p.tipo])} de ${esc(p.dia)}${p.nome ? ' · ' + esc(p.nome) : ''}</p><p><b>${esc(p.texto)}</b></p></section>
  <label class="campo"><span>O que você corrigiu <em>necessário</em></span><small class="m">Escreva a informação certa. Se não dá para corrigir, diga por quê.</small><textarea id="rt">${esc(r.texto || '')}</textarea></label>
  <h2>Se o pedido for de foto, documento ou GPS</h2><label class="campo"><span>O que a foto mostra</span><select id="tf">${op(FOTOS, r.tf || FOTOS[0])}</select></label><div class="linha"><label class="b s">Tirar foto<input type="file" accept="image/*" capture="environment" data-foto="camera"></label><label class="b s">Da galeria<input type="file" accept="image/*" multiple data-foto="galeria"></label></div>
  <label class="campo"><span>Tipo do documento</span><select id="td">${op(DOCS, r.td)}</select></label><div class="linha"><label class="b s">Fotografar página<input type="file" accept="image/*" capture="environment" data-doc></label><label class="b s">Anexar PDF ou imagem<input type="file" accept="application/pdf,image/*" multiple data-doc></label></div>
  <div class="arqs">${arqs.map(a => `<figure>${a.data.startsWith('data:image') ? `<img alt="${esc(a.tipo)}" src="${a.data}">` : '<div class="pdf">PDF</div>'}<figcaption>${esc(a.tipo)}</figcaption><button data-tirar="${a.id}">Remover</button></figure>`).join('')}</div>
  <button class="b s" data-gpspedido>${r.geo ? 'Capturar GPS de novo' : 'Capturar GPS novo'}</button>${r.geo ? `<p class="m">${r.geo.lat}, ${r.geo.lng} · precisão ± ${r.geo.acc} m</p>` : '<p class="m">Só se a coordenação pediu o GPS. Fique no imóvel.</p>'}
  <p class="m">A coordenação confere a resposta antes de aceitar.</p><button class="b" data-responder>Enviar a resposta</button>`;
  const poe = k => e => { r[k] = e.target.value; clearTimeout(temporizador); temporizador = setTimeout(seguro(salvarRespostas), 400); };
  $('#rt').oninput = poe('texto'); $('#tf').onchange = poe('tf'); $('#td').onchange = poe('td');
}

/** Pergunta ao Google se a visita e cada foto estão mesmo gravadas. O que faltar volta para a fila de envio. */
async function conferirNoGoogle(r) {
  const ids = await db.idsDe(r.id), x = await chamar('conferir', { id: r.id, arquivos: ids });
  if (x.visita && !x.faltam.length) return;
  if (!x.visita) { r.confirmada = false; if (r.novo) r.lote = ''; }
  for (const i of x.visita ? x.faltam : ids) { const a = await db.ler('arquivos', i); if (a) await db.salvar('arquivos', { ...a, enviado: false }); }
  throw Object.assign(new Error('Parte da visita não chegou ao Google. Nada se perdeu: o app envia de novo.'), { code: 'ERROR' });
}

/* ───── Cópia automática no Drive ─────
   Visita por terminar ou esperando envio existe só neste celular. Com internet, cada uma ganha uma cópia no Drive da StenGEO,
   que não conta como visita e some quando a visita chega. Se o celular for perdido, limpo ou trocado, a pessoa recupera no outro. */
let copia = { marcas: {}, apagar: [], em: '' }, copiando = false, semCopia = false, tCopia, achadas = [];
const salvarCopia = () => db.set('copia', copia);
const abertas = async () => (await db.todos('visitas')).filter(r => ['rascunho', 'pendente'].includes(r.estado));
const marcaDe = (r, ids) => [r.mudou || r.fim || r.inicio, r.estado, ...ids].join('|');
const faltaCopiar = async l => { let n = 0; for (const r of l) if (copia.marcas[r.id] !== marcaDe(r, await db.idsDe(r.id))) n++; return n; };
function agendarCopia(ms = 20000) { clearTimeout(tCopia); tCopia = setTimeout(() => copiar().catch(() => {}), ms); }
async function copiar() {
  if (copiando || enviando || semCopia || !navigator.onLine || !ap.token || !['Ativo', 'Aguardando'].includes(ap.user?.status)) return;
  copiando = true; let mudou = false;
  try {
    for (const id of [...copia.apagar]) { await chamar('copiaApagar', { id }); copia.apagar = copia.apagar.filter(x => x !== id); delete copia.marcas[id]; await salvarCopia(); }
    const l = await abertas(), vivas = new Set(l.map(r => r.id));
    for (const id in copia.marcas) if (!vivas.has(id)) delete copia.marcas[id];
    for (const { id } of l) {
      const r = await db.ler('visitas', id); if (!r || !['rascunho', 'pendente'].includes(r.estado)) continue;
      const ids = await db.idsDe(id), m = marcaDe(r, ids); if (copia.marcas[id] === m || copia.conflito?.[id] === m) continue;
      try {
        const { erro, ...visita } = r, x = await chamar('copia', { visita: { ...visita, arquivos: ids } }), falta = x.enviada || x.antiga ? [] : ids.filter(i => !(x.tem || []).includes(i));
        for (const [n, i] of falta.entries()) { const a = await db.ler('arquivos', i); if (a) { const { enviado, ...file } = a; await chamar('copiaArquivo', { file, ultimo: n === falta.length - 1 }); } }
        // O outro celular tem uma versão mais nova e esta também mudou: nenhuma apaga a outra. A pessoa escolhe em Visitas.
        if (x.antiga) { (copia.conflito ??= {})[id] = m; delete copia.marcas[id]; mudou = true; await salvarCopia(); continue; }
        if (copia.conflito) delete copia.conflito[id];
        copia.marcas[id] = m; copia.em = new Date().toISOString(); mudou = true; await salvarCopia();
      } catch (e) { if (e.code !== 'ERROR') throw e; if (/não permitida/.test(e.message)) { semCopia = true; break; } } // recusa de uma visita não impede as outras
    }
  } finally { copiando = false; if (mudou && ['lotes', 'visitas'].includes(tela) && document.activeElement?.id !== 'q') desenhar(); }
}
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** Confere o que vem de fora (arquivo ou Drive) antes de gravar no celular. */
function conferirVisita(r) {
  if (!r || !ID.test(r.id) || !TIPOS[r.tipo] || !['rascunho', 'pendente', 'enviada', 'apagada'].includes(r.estado) || !Date.parse(r.inicio) || typeof r.dados !== 'object' || !r.dados || (r.lote && !/^[A-Z0-9-]{3,20}$/.test(r.lote))) throw new Error('A cópia tem uma visita inválida. Ela não foi trazida.');
  return r;
}
function conferirArquivo(a) {
  if (!a || !ID.test(a.id) || !ID.test(a.visita) || !['foto', 'documento', 'audio'].includes(a.classe) || !/^data:(image\/jpeg|application\/pdf|audio\/(webm|mp4|ogg));base64,[A-Za-z0-9+/=]+$/.test(a.data)) throw new Error('A cópia tem um arquivo inválido.');
  return a;
}
/** Vê o que esta pessoa tem no Google, feito em qualquer celular ou navegador: o que não está aqui, o que está mais novo lá e o que já foi enviado. */
let fora = [], sincEm = 0;
async function procurarCopias() {
  if (ap.user?.status !== 'Ativo' || !navigator.onLine) return;
  const x = await chamar('copiaLista'), tem = new Map((await db.todos('visitas')).map(r => [r.id, r]));
  achadas = x.copias.filter(c => ID.test(c.id) && !tem.has(c.id) && !copia.apagar.includes(c.id));
  // Já chegou pelo outro celular: aqui deixa de estar aberta. Se foi mexida depois, fica como está, com o aviso.
  for (const e of x.enviadas || []) {
    const r = tem.get(e.id); if (!r || !e.outro || !e.completa || !['rascunho', 'pendente'].includes(r.estado) || r.id === v?.id || enviando) continue;
    if ((r.mudou || r.inicio) <= e.fim) Object.assign(r, { estado: 'enviada', conferida: true, lote: e.lote, rai: e.rai, num: x.num, numGoogle: true, enviadaEm: e.fim }), delete r.erro;
    else r.erro = 'Esta visita já foi enviada pelo seu outro celular ou navegador. O que foi mudado aqui depois não entrou: peça a correção à coordenação.';
    await db.salvar('visitas', r);
  }
  fora = (x.enviadas || []).filter(e => ID.test(e.id) && !tem.has(e.id)); await db.set('fora', fora);
  // Continuada no outro celular: traz a versão mais nova, se a daqui está igual à cópia que já tinha sido feita.
  for (const c of x.copias) {
    const r = tem.get(c.id); if (!r || !c.completa || r.estado !== 'rascunho' || r.id === v?.id || !(Date.parse(c.atualizada) > Date.parse(r.mudou || r.inicio))) continue;
    if (copia.marcas[r.id] === marcaDe(r, await db.idsDe(r.id))) await trazerUma(c, true).catch(() => {});
  }
}
/** Ao abrir e ao voltar para o app, no máximo a cada 2 minutos: o que esta pessoa começou em outro lugar aparece aqui sozinho. */
async function sincronizar() {
  if (Date.now() - sincEm < 120000 || tela === 'form' || tela === 'pedido') return;
  sincEm = Date.now(); await procurarCopias(); let n = 0;
  for (const c of achadas.filter(c => c.completa)) { if (tela === 'form') break; try { await trazerUma(c); n++; } catch (e) { if (!navigator.onLine) break; } }
  if (n) { achadas = achadas.filter(c => !c.veio); aviso(`${n} visita(s) sua(s) de outro celular ou navegador agora também estão aqui.`); enviar(); }
  if (['lotes', 'visitas'].includes(tela) && document.activeElement?.id !== 'q') desenhar();
}
const sinc = () => (navigator.locks ? navigator.locks.request('stengeo-campo-sinc', { ifAvailable: true }, t => (t ? sincronizar() : undefined)) : sincronizar()).catch(() => {});
async function trazerUma(c, trocar) {
  const x = await chamar('copiaLer', { id: c.id }), { arquivos = [], ...r } = x.visita; let faltou = 0;
  if (conferirVisita(r).id !== c.id) throw new Error('A cópia não confere.');
  const ja = new Set(await db.idsDe(c.id));
  for (const i of arquivos) {
    if (!x.tem.includes(i)) { faltou++; continue; }
    if (ja.has(i)) continue;
    const a = conferirArquivo((await chamar('copiaArquivoLer', { id: c.id, arquivo: i })).arquivo);
    if (a.visita === r.id) await db.salvar('arquivos', { ...a, tipo: rotulosDe(r)[a.id] || a.tipo });
  }
  if (trocar ? faltou || v?.id === r.id : await db.ler('visitas', r.id)) return { faltou };
  emDia(r); await db.salvar('visitas', r); c.veio = true;
  if (trocar) for (const i of ja) if (!arquivos.includes(i)) await db.apagar('arquivos', i); // tirada no outro celular
  if (!faltou) { copia.marcas[r.id] = marcaDe(r, await db.idsDe(r.id)); await salvarCopia(); }
  return { faltou, veio: true };
}
async function trazerCopias() {
  let n = 0, faltou = 0, falhou = 0;
  for (const c of achadas) {
    try { const z = await trazerUma(c); faltou += z.faltou; if (z.veio) n++; } catch (e) { falhou++; if (e.code !== 'ERROR' && !navigator.onLine) break; }
  }
  achadas = []; if (falhou) await procurarCopias().catch(() => {});
  aviso(`${n} visita(s) trazida(s) para este celular.${faltou ? ` ${faltou} arquivo(s) não tinham chegado à cópia: confira as fotos.` : ''}${falhou ? ' Parte não veio. Tente de novo.' : ''}`);
  ir('visitas'); enviar();
}

/* ───── Áudio das descrições ───── */
const rotulosDe = r => ({ ...rotulos(r.dados), ...nomesFalas(r) });
const visitaDe = async id => (v?.id === id ? v : db.ler('visitas', id)); // a que está aberta vale mais que a gravada
/** Guarda a gravação como arquivo da visita. Serve também para o que ficou de uma gravação interrompida. */
async function salvarFala(r) {
  const data = r.blob?.size > 200 && (await voz.emTexto(r)), x = await visitaDe(r.visita);
  if (!data || x?.estado !== 'rascunho') { await voz.guardada(); if (!data) throw new Error('A gravação ficou vazia. Grave de novo.'); return; }
  (x.falas ??= {})[r.id] = { k: r.alvo, e: 'falta', s: r.s };
  await db.salvar('arquivos', { id: r.id, visita: r.visita, classe: 'audio', tipo: nomesFalas(x)[r.id] || 'Áudio', origem: 'gravação', at: r.at, geo: null, data });
  await salvarVisita(x); await voz.guardada(); pintarFalas(r.alvo); agendarCopia();
  escreverFalas(r.visita);
}
let filaVoz = Promise.resolve(), escrevendo = '';
/** Transforma em texto os áudios que ainda não têm. Uma visita de cada vez. Sem internet ou sem resposta, fica para depois. */
const escreverFalas = id => (filaVoz = filaVoz.then(() => escreverJa(id)).catch(() => {}));
async function escreverJa(id) {
  if (!CONFIG.voz || !navigator.onLine || ap.user?.status !== 'Ativo') return;
  for (const fid of Object.keys((await visitaDe(id))?.falas || {})) {
    if ((await visitaDe(id))?.falas?.[fid]?.e !== 'falta') continue;
    const a = await db.ler('arquivos', fid); if (!a) continue;
    let t; escrevendo = fid; pintarFalas();
    try { t = await textoDoAudio(a.data); } finally { escrevendo = ''; pintarFalas(); }
    const x = await visitaDe(id), f = x?.falas?.[fid], alvo = f && alvoDe(x, f.k); // lê de novo: a pessoa pode ter mudado algo enquanto isso
    if (!alvo || f.e !== 'falta' || !['rascunho', 'pendente'].includes(x.estado) || x.confirmada) continue;
    f.e = t ? 'auto' : 'vazio'; if (t) { const antes = String(alvo.d[alvo.k] || '').trim(); alvo.d[alvo.k] = (antes ? antes + '\n' : '') + t; }
    x.estado === 'rascunho' ? await salvarVisita(x) : await db.salvar('visitas', x);
    pintarFalas(f.k, true); if (x === v) agendarCopia();
  }
}
async function textoDoAudio(data) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 60000);
  try {
    const r = await (await fetch(CONFIG.voz, { method: 'POST', headers: { 'Content-Type': 'text/plain', 'X-Aparelho': ap.id, 'X-Token': ap.token }, body: data.split(',')[1], credentials: 'omit', signal: c.signal })).json();
    if (!r.ok) throw new Error(r.error); return String(r.texto || '').trim().slice(0, 4000);
  } finally { clearTimeout(t); }
}
function falasHtml(k) {
  const l = Object.entries(v.falas || {}).filter(([, f]) => f.k === k), g = voz.gravando();
  const diz = (id, f) => ({ ok: '✓ Texto conferido', auto: 'Texto feito do áudio. Leia e corrija se preciso.', vazio: 'Não deu para entender a fala. Escreva o texto ou grave de novo.' })[f.e] || (escrevendo === id ? 'Escrevendo o texto…' : navigator.onLine ? '✓ Áudio guardado. O texto entra sozinho no campo.' : '✓ Áudio guardado. O texto é feito quando houver internet.');
  return `<div class="voz" data-voz="${esc(k)}">${l.map(([id, f]) => `<div class="fala ${f.e}"><span>${diz(id, f)}</span><div class="linha">${f.e === 'auto' ? `<button type="button" class="b peq" data-falaok="${id}">Está certo</button>` : ''}<button type="button" class="b s peq" data-ouvir="${id}">Ouvir ${voz.tempo(f.s || 0)}</button><button type="button" class="b s peq" data-remover="${id}">Apagar</button></div></div>`).join('')}${voz.podeGravar() ? (g?.alvo === k && g.visita === v.id ? '<button type="button" class="b p" data-parar>Parar e guardar</button>' : `<button type="button" class="b s mic" data-gravar="${esc(k)}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>${l.length ? 'Gravar mais' : 'Falar em vez de escrever'}</button>`) : ''}</div>`;
}
/** Redesenha só a parte do áudio, sem atrapalhar quem está escrevendo. texto: põe também o texto novo no campo. */
function pintarFalas(k, texto) {
  if (!v || tela !== 'form') return;
  document.querySelectorAll('[data-voz]').forEach(e => { if (e.querySelector('audio') && e.dataset.voz !== k) return;
    if (texto && e.dataset.voz === k) { const a = alvoDe(v, k), c = a && $(`#f textarea[name="${a.k}"]`); if (c) c.value = a.d[a.k] || ''; }
    e.outerHTML = falasHtml(e.dataset.voz); });
}
function barraGravando(s) { const g = voz.gravando(), b = $('#grav'); b.hidden = !g; if (g) b.querySelector('b').textContent = voz.tempo(s || 0); }
async function gravar(k) {
  const id = uuid();
  try { await voz.comecar({ id, visita: v.id, alvo: k }, barraGravando, async r => { barraGravando(); pintarFalas(); await salvarFala(r); aviso('Áudio guardado no celular.'); }); } finally { barraGravando(); }
  pintarFalas();
}

/* ───── Posição ───── */
const GPS_BOM = 10, GPS_ESPERA = 15000; // metros; tempo esperando melhorar depois do primeiro sinal
/** Espera o GPS chegar a 10 m. Passado o tempo, fica com o melhor ponto. rapido: serve o primeiro, só para achar lotes perto. */
const gps = rapido => new Promise((ok, no) => {
  if (!navigator.geolocation) return no(new Error('Este aparelho não informa a localização.'));
  let m = null, id, t, fim = false;
  const acaba = e => { if (fim) return; fim = true; clearTimeout(t); navigator.geolocation.clearWatch(id); if (!m) return no(new Error(e?.code === 1 ? 'Libere a localização para este site nas permissões do navegador.' : 'Sem sinal de GPS. Vá para um local aberto e tente de novo.')); pos = m; if (!rapido) aviso(m.acc > 30 ? `GPS com precisão baixa: ± ${m.acc} m. Se puder, vá para um local aberto e capture de novo.` : `GPS capturado: ± ${m.acc} m.`); ok(m); };
  t = setTimeout(acaba, 30000);
  id = navigator.geolocation.watchPosition(p => {
    if (fim) return;
    const c = p.coords, g = { lat: +c.latitude.toFixed(7), lng: +c.longitude.toFixed(7), acc: Math.round(c.accuracy), ...(c.altitude != null ? { alt: Math.round(c.altitude * 10) / 10 } : {}), at: new Date().toISOString() };
    if (!m) { clearTimeout(t); t = setTimeout(acaba, GPS_ESPERA); }
    if (!m || g.acc <= m.acc) m = g;
    if (rapido || m.acc <= GPS_BOM) acaba(); else aviso(`GPS: ± ${m.acc} m. Fique parado, está melhorando…`);
  }, e => { if (e.code === 1 || !m) acaba(e); }, { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 });
  if (fim) navigator.geolocation.clearWatch(id);
});
function dist(a, b, c, d) { const r = Math.PI / 180, x = (d - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r; return Math.hypot(x, y) * 6371; }
const km = x => (x < 1 ? Math.round(x * 1000) + ' m' : x.toFixed(1).replace('.', ',') + ' km');

/** Distância em km do ponto ao terreno do lote (0 = dentro) ou, sem terreno, ao ponto dele. null = lote sem posição. */
function ateLote(g, l) {
  if (!l?.g) return l?.lat ? dist(g.lat, g.lng, l.lat, l.lon) : null;
  let menor = 1e9; const k = Math.cos(g.lat * Math.PI / 180);
  for (const r of l.g) {
    let d = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ya, xa] = r[j], [yb, xb] = r[i];
      if ((yb > g.lat) !== (ya > g.lat) && g.lng < (xa - xb) * (g.lat - yb) / (ya - yb) + xb) d = !d;
      const vx = (xb - xa) * k, vy = yb - ya, px = (g.lng - xa) * k, py = g.lat - ya, t = Math.max(0, Math.min(1, (px * vx + py * vy) / (vx * vx + vy * vy || 1)));
      menor = Math.min(menor, Math.hypot(px - t * vx, py - t * vy) * 111.195);
    }
    if (d) return 0;
  }
  return menor;
}
const longe = (g, l) => { const d = ateLote(g, l); return d != null && d * 1000 > Math.max(150, 2 * (g.acc || 0)); };
function relacao(g, l) {
  if (!g || !l) return '';
  const d = ateLote(g, l), conf = /^A confirmar/.test(l.op || '') ? ' (posição do lote ainda a confirmar)' : '';
  return d == null ? 'Lote sem posição no mapa' : !d ? 'Dentro do terreno do lote no mapa' + conf : `A ${km(d)} do ${l.g ? 'terreno' : 'ponto'} do lote no mapa` + conf;
}

/** Outra visita deste celular, em outro lote, com o mesmo ponto: costuma ser GPS que não atualizou. */
async function pontoRepetido() {
  if (!v.geo) return '';
  const o = (await db.todos('visitas')).find(r => r.id !== v.id && r.estado !== 'apagada' && r.geo && (r.lote || r.id) !== (v.lote || v.id) && dist(v.geo.lat, v.geo.lng, r.geo.lat, r.geo.lng) < .003);
  return o ? `<div class="aviso"><b>Este GPS é o mesmo ponto da visita no ${esc(o.lote || 'lote novo')}.</b> Se você está em outro lugar, capture de novo.</div>` : '';
}

/* ───── Telas ───── */
function desenhar() {
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.ir === tela));
  $('#nav').hidden = !ap.token || tela === 'form'; rede();
  if (!ap.token) return telaRegistro();
  return { lotes: telaLotes, lote: telaLote, visitas: telaVisitas, ajustes: telaAjustes, pedido: telaPedido, form: telaForm, novo: telaNovo }[tela]();
}
function rede() { $('#rede').textContent = navigator.onLine ? 'com internet' : 'sem internet'; $('#rede').className = navigator.onLine ? 'on' : ''; }
function ir(t) { tela = t; scrollTo(0, 0); return desenhar(); }
let convite = null;
const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const instalar = () => (instalado() ? '' : `<div class="aviso"><b>Instale o app na tela inicial.</b> Assim ele abre sem internet e o celular protege melhor os dados. ${ap.token ? (/iPhone|iPad/.test(navigator.userAgent) ? 'No app instalado, faça o cadastro de novo com o mesmo telefone: suas visitas voltam depois da liberação.' : '') : 'Faça isso antes do cadastro.'}${convite ? '<button class="b s" data-instalar>Instalar agora</button>' : `<br>${/iPhone|iPad/.test(navigator.userAgent) ? 'No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.' : 'No Chrome, toque nos três pontos e depois em “Adicionar à tela inicial”.'} Não use o app por dentro do WhatsApp.`}</div>`);
function telaRegistro() {
  if (embutido) { main.innerHTML = `<div class="capa"><img src="./stengeo-logo.png" alt="StenGEO"><h1>Cadastro de campo</h1></div>${avisoEmbutido()}`; return; }
  main.innerHTML = `<div class="capa"><img src="./stengeo-logo.png" alt="StenGEO"><h1>Cadastro de campo</h1><p>LD 138 kV Novo Caladinho II – Humaitá</p></div>${instalar()}<form id="reg" class="bloco"><h2>Faça seu cadastro</h2><p class="m">Precisa de internet só desta vez. A coordenação libera seu acesso.</p><label class="campo"><span>Nome completo</span><input name="nome" required autocomplete="name"></label><label class="campo"><span>WhatsApp com DDD</span><input name="telefone" type="tel" required autocomplete="tel"></label><label class="campo"><span>E-mail (opcional)</span><input name="email" type="email" autocomplete="email"></label><label class="campo"><span>Função</span><select name="funcao" required>${op(FUNCOES)}</select></label><button class="b">Enviar cadastro</button></form>`;
  $('#reg').onsubmit = seguro(async e => {
    e.preventDefault(); const b = e.submitter; b.disabled = true;
    const cadastrar = () => chamar('register', { profile: Object.fromEntries(new FormData(e.target)) });
    try { const r = await cadastrar().catch(x => { if (x.code !== 'UNKNOWN') throw x; ap.id = uuid(); return cadastrar(); }); ap.token = r.deviceToken; ap.user = r.user; await db.set('aparelho', ap); desenhar(); enviar(); } finally { b.disabled = false; }
  });
}
const COR = { 'Visita dispensada - liberado': 'ds', 'Visita dispensada - judicial': 'ds', 'Em revisão': 'rv', 'Impedido': 'er', 'Concluído': 'ok', 'Em andamento': 'an', 'Programado': 'an', 'Aguardando proprietário': 'at', 'Aguardando Âmbar': 'at' };
const prioridade = x => x.va && (!x.cf || x.cf === 'A confirmar');
// Mesmos nomes do painel da coordenação.
const FILTROS = { todos: ['Todos', () => true], fazer: ['A visitar', x => x.t === '0' && COR[x.s] !== 'ds' && !['Concluído', 'Cancelado'].includes(x.s)], prio: ['Confirmar em campo', prioridade], prog: ['Programados', x => x.s === 'Programado'], feitos: ['Visitados', x => x.t !== '0'], rev: ['Em revisão', x => x.s === 'Em revisão'], imp: ['Impedidos', x => x.s === 'Impedido'], disp: ['Visita dispensada', x => COR[x.s] === 'ds'] };
const selo = x => `${prioridade(x) ? '<span class="chip pr">Confirmar em campo</span>' : ''}<span class="chip ${COR[x.s] || ''}">${esc(x.s)}</span>`;
function cartoes() {
  const q = semAcento(busca).trim();
  let l = lotes.filter(FILTROS[filtro][1]).filter(x => !q || [x.c, x.cb, x.n, x.m, x.e, x.mat, x.sg, fichaDe(x.c).nome?.[0]].some(y => semAcento(y).includes(q)));
  if (pos) l = l.map(x => ({ ...x, d: x.lat ? dist(pos.lat, pos.lng, x.lat, x.lon) : 1e9 })).sort((a, b) => a.d - b.d);
  else l = l.sort((a, b) => prioridade(b) - prioridade(a));
  return cartoesDe(l.slice(0, 40)) + (l.length > 40 ? `<p class="m">Mostrando 40 de ${l.length}. Busque pelo código ou use o GPS.</p>` : l.length ? '' : '<p>Nenhum lote encontrado.</p>');
}
function cartoesDe(l) {
  return l.map(x => `<button class="cartao ${COR[x.s] || ''}" data-lote="${esc(x.c)}"><span class="topo"><b>${esc(x.c)}</b><span>${selo(x)}</span></span><span class="nome">${esc(x.n || 'Lote sem nome')}</span>${fichaDe(x.c).nome ? `<span>${esc(fichaDe(x.c).nome[0])}</span>` : ''}<span class="m">${x.cb ? `Âmbar ${esc(x.cb)} · ` : ''}${esc(x.m)}${x.k0 != null ? ` · km ${String(x.k0).replace('.', ',')}` : ''}${/^Sem posição/.test(x.op || '') ? ' · sem posição no mapa' : /^A confirmar/.test(x.op || '') ? ' · posição a confirmar' : ''}${x.d < 1e9 ? ` · a ${km(x.d)}` : ''}${x.p ? ` · programado ${esc(x.p)}` : ''}</span></button>`).join('');
}
// O app ganhou endereço próprio. No antigo ele continua funcionando, para ninguém perder visita, mas chama para o novo.
const mudou = Boolean(CONFIG.novo) && /github\.io$/.test(location.hostname);
async function avisoEndereco() {
  if (!mudou) return '';
  const n = (await abertas()).length;
  return `<div class="aviso"><b>O app mudou de endereço.</b> ${n ? `Antes de trocar, termine e envie as ${n} visita(s) deste celular.` : 'Abra o endereço novo, instale na tela inicial e faça seu cadastro com o mesmo telefone.'}<a class="b" style="text-align:center;text-decoration:none;color:#fff" href="${esc(CONFIG.novo)}">Abrir o endereço novo</a></div>`;
}
/** Onde estão os dados desta pessoa: o que falta terminar, enviar e copiar. */
async function meusDados() {
  const prot = (await navigator.storage?.persisted?.()) !== false, l = await abertas(), pend = l.filter(x => x.estado === 'pendente').length, rasc = l.filter(x => x.estado === 'rascunho'), parado = rasc.filter(x => Date.now() - Date.parse(x.mudou || x.inicio) > 864e5).length, falta = await faltaCopiar(l);
  if (ap.user?.status === 'Removido') return `<div class="aviso"><b>Refaça seu cadastro.</b> A coordenação removeu este aparelho. As ${l.length} visita(s) guardadas aqui continuam no celular. <button class="b" data-refazer>Refazer cadastro</button></div>`;
  const traz = achadas.length ? `<div class="aviso"><b>${achadas.length} visita(s) sua(s) estão guardadas no Google e não estão neste celular.</b><br>${achadas.slice(0, 5).map(c => esc(`${c.lote || 'Lote fora da lista'} · ${new Date(c.atualizada).toLocaleDateString('pt-BR')}`)).join('<br>')}<button class="b" data-trazer>Trazer para este celular</button></div>` : '';
  if (!l.length) return traz;
  return `${traz}<section class="bloco dadosv"><h2>Suas visitas neste celular</h2>${pend ? `<p><b>${pend}</b> esperando envio</p>` : ''}${rasc.length ? `<p><b>${rasc.length}</b> por terminar${parado ? ` <span class="chip at">${parado} parada(s) há mais de 1 dia</span>` : ''}</p>` : ''}<p class="m">${falta ? `⚠ ${falta} ainda sem cópia no Google. ${navigator.onLine ? (semCopia ? 'A cópia automática não está disponível agora.' : 'Copiando…') : 'A cópia é feita quando houver internet.'}` : `✓ Cópia de segurança no Google em dia${copia.em ? ', ' + new Date(copia.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''}`}${prot ? '' : '<br>⚠ O celular ainda não garantiu estes dados. Instale o app na tela inicial e envie todo dia.'}</p><div class="linha">${pend ? `<button class="b" data-enviar ${enviando ? 'disabled' : ''}>${enviando ? 'Enviando…' : 'Enviar agora'}</button>` : ''}<button class="b s" data-ir="visitas">${rasc.length ? 'Terminar visitas' : 'Ver visitas'}</button></div></section>`;
}
async function telaLotes() {
  const espera = ap.user?.status !== 'Ativo' && ap.user?.status !== 'Removido', dados = await meusDados(), un = unicos(lotes), da = un.filter(x => x.cb), disp = da.filter(FILTROS.disp[1]).length; // da: só os que têm código da Âmbar contam, como no painel
  const feitos = da.filter(FILTROS.feitos[1]).length, prio = da.filter(prioridade).length;
  main.innerHTML = `${lotes.length ? `<section class="resumo"><p>Olá, ${esc(String(ap.user?.nome || '').split(' ')[0])}</p><strong>${feitos} <small>de ${da.length} lotes da Âmbar visitados</small></strong><div class="barra"><i style="width:${100 * feitos / (da.length || 1)}%"></i></div>${prio || disp ? `<p>${[prio && prio + ' para confirmar em campo', disp && disp + ' não precisam de visita'].filter(Boolean).join(' · ')}</p>` : ''}</section>` : '<h1>Lotes</h1>'}${espera ? `<div class="aviso">Seu cadastro ${ap.user?.status === 'Bloqueado' ? 'está bloqueado' : 'aguarda liberação'}. ${ap.user?.status === 'Bloqueado' ? '' : 'Você já pode preencher visitas: elas ficam guardadas e são enviadas sozinhas depois da liberação. O nome e os dados dos proprietários só aparecem depois dela.'} <button class="b s" data-enviar>Verificar liberação</button></div>` : ''}${embutido ? avisoEmbutido() : ''}${avisoVelho()}${avisoPedidos()}${await avisoEndereco()}${dados}
  ${!base ? '' : `<h2>Escolha o lote</h2><input id="q" type="search" placeholder="Código, proprietário, imóvel ou estrutura" aria-label="Buscar lote" value="${esc(busca)}"><div class="linha"><button class="b" data-perto>Perto de mim</button><button class="b s" data-ir="novo">Lote fora da lista</button></div><div class="filtros">${Object.entries(FILTROS).map(([k, f]) => [k, f[0], un.filter(f[1]).length]).filter(f => f[2] || f[0] === filtro).map(([k, t, n]) => `<button data-filtro="${k}" class="${k === filtro ? 'on' : ''}">${t} <b>${n}</b></button>`).join('')}</div>
  <p class="m">Lista atualizada em ${new Date(base.em).toLocaleString('pt-BR')}</p><div id="lista" style="display:grid;gap:10px">${cartoes()}</div>`}`;
  if (base) $('#q').oninput = e => { busca = e.target.value; $('#lista').innerHTML = cartoes(); };
}
let loteAtual;
const posAtual = () => pos;
function croqui(l, pos = posAtual()) {
  if (!l.g && !l.lat) return '';
  const p = l.g ? l.g.flat() : [[l.lat - .004, l.lon - .004], [l.lat + .004, l.lon + .004]], la = p.map(x => x[0]), lo = p.map(x => x[1]), k = Math.cos(l.lat * Math.PI / 180);
  let [a0, a1, o0, o1] = [Math.min(...la), Math.max(...la), Math.min(...lo), Math.max(...lo)]; const s = Math.max(a1 - a0, (o1 - o0) * k) * .7, ca = (a0 + a1) / 2, co = (o0 + o1) / 2;
  const W = 600, X = o => ((o - co) * k / s / 2 + .5) * W, Y = a => (.5 - (a - ca) / s / 2) * W, P = r => r.map(x => X(x[1]).toFixed(1) + ',' + Y(x[0]).toFixed(1)).join(' '), dentro = (a, o) => X(o) > 0 && X(o) < W && Y(a) > 0 && Y(a) < W;
  const viz = lotes.filter(x => x.g && x.c !== l.c && x.g.flat().some(q => dentro(q[0], q[1])));
  return `<svg class="croqui" viewBox="0 0 ${W} ${W}" role="img" aria-label="Croqui do lote ${esc(l.c)}">${viz.map(x => x.g.map(r => `<polygon points="${P(r)}" fill="#eef2f6" stroke="#9fb0bf"/>`).join('')).join('')}${(l.g || []).map(r => `<polygon points="${P(r)}" fill="#a9cbee" fill-opacity=".7" stroke="#0b3050" stroke-width="3"/>`).join('')}${(base.ant || []).filter(a => a.g.some(q => dentro(q[0], q[1])) || a.c.includes(l.c)).map(a => a.g.length ? `<polygon points="${P(a.g)}" fill="#e0379f" fill-opacity=".35" stroke="#e0379f" stroke-width="4"/>` : '').join('')}<polyline points="${P(base.eixo)}" fill="none" stroke="#b3261e" stroke-width="3"/>${base.torres.filter(t => dentro(t[1], t[2])).map(t => `<circle cx="${X(t[2])}" cy="${Y(t[1])}" r="5" fill="#b3261e"/><text x="${X(t[2]) + 8}" y="${Y(t[1]) - 6}" font-size="16">${esc(t[0])}</text>`).join('')}${l.lat && dentro(l.lat, l.lon) ? `<circle cx="${X(l.lon)}" cy="${Y(l.lat)}" r="13" fill="${/^A confirmar/.test(l.op || '') ? '#fff' : '#0b57d0'}" stroke="${/^A confirmar/.test(l.op || '') ? '#0b57d0' : '#fff'}" stroke-width="4"/>` : ''}${pos && dentro(pos.lat, pos.lng) ? `<circle cx="${X(pos.lng)}" cy="${Y(pos.lat)}" r="9" fill="#1d7a46" stroke="#fff" stroke-width="3"/>` : ''}</svg><p class="m">${l.g ? 'Lote em azul' : 'Ponto do lote em azul'}, eixo da linha e estruturas em vermelho${(base.ant || []).length ? ', faixa já levantada em rosa' : ''}${pos ? ', você em verde' : ''}. Desenho só para orientação.</p>`;
}
const plantas = c => { const p = (base.ant || []).filter(a => a.c.includes(c)).map(a => a.p); return p.length ? ` (planta ${p.join(', ')})` : ''; };
async function telaLote() {
  const l = lotes.find(x => x.c === loteAtual); if (!l) return ir('lotes');
  const doLote = (await db.todos('visitas')).filter(r => r.lote === l.c), abertasAqui = doLote.filter(r => r.estado === 'rascunho'), feito = l.cd || doLote.filter(r => r.tipo === 'cadastro' && ['pendente', 'enviada'].includes(r.estado)).map(r => new Date(r.fim || r.inicio).toLocaleDateString('pt-BR')).pop(), aberta = abertasAqui.length, fi = fichaDe(l.c); if (tela !== 'lote') return;
  main.innerHTML = `<button class="b s" data-ir="lotes">← Lotes</button><section class="bloco"><h1>${esc(l.c)}</h1><p class="nome">${esc(l.n)}</p><dl class="dados">${[['Proprietário', fi.nome?.[0]], ['Telefone', fi.telefone?.[0]], ['Código da Âmbar', l.cb], ['Situação fundiária', l.sf], ['Município', l.m], ['Gleba', l.gl], ['Trecho', trecho(l)], ['Estruturas', l.e || (l.sg ? 'nenhuma' : '')], ['Posição no mapa', l.op], ['Matrícula', l.sg ? l.mat || 'não informada' : ''], ['Área da faixa (Âmbar)', l.af ? String(l.af).replace('.', ',').replace(/ ?(ha)?$/, ' ha') : l.cb ? 'Não informada pela Âmbar' : ''], ['Área da faixa por outra fonte', l.fs], ['Área total da parcela (SIGEF)', l.area > 0 ? String(l.area).replace('.', ',') + ' ha' : ''], ['Programado para', l.p]].filter(x => x[1]).map(x => `<div><dt>${x[0]}</dt><dd>${esc(x[1])}</dd></div>`).join('')}</dl><p>${selo(l)} <span class="chip">${esc(l.a)}</span> ${l.au ? `<span class="chip">Autorização: ${esc(l.au)}</span>` : ''}</p></section>${prioridade(l) ? '<div class="aviso"><b>Prioridade.</b> A empresa anterior já levantou este lote' + plantas(l.c) + '. Confirme se houve mudança.</div>' : ''}${COR[l.s] === 'ds' ? '<div class="aviso"><b>Não precisa de visita.</b> A Âmbar tirou este lote da programação.</div>' : ''}${/^Sem posição/.test(l.op || '') ? '<div class="aviso"><b>Lote sem ponto no mapa.</b> A Âmbar não informou onde ele fica. O GPS da sua visita vai marcar a posição.</div>' : /^A confirmar/.test(l.op || '') ? '<div class="aviso"><b>Posição a confirmar.</b> Confira com o proprietário se este é mesmo o lote.</div>' : ''}${l.j ? `<div class="aviso">Pode ser a mesma propriedade de ${esc(l.j)}. Confira com o proprietário.</div>` : ''}
  ${abertasAqui.map(r => `<div class="aviso"><b>Você já começou neste lote: ${esc(TIPOS[r.tipo].toLowerCase())}</b>, em ${new Date(r.inicio).toLocaleDateString('pt-BR')}.<button class="b" data-abrir="${r.id}">Continuar</button></div>`).join('')}${feito ? `<div class="aviso"><b>Este lote já tem cadastro, de ${esc(feito)}.</b> Só faça outro se algo mudou ou se a coordenação pediu.</div>` : +l.t ? `<div class="aviso">Este lote já teve ${esc(l.t)} visita(s) sem cadastro. Situação: ${esc(l.a)}.</div>` : ''}<h2>Como foi a visita?</h2><button class="b ${aberta || feito ? 's' : ''}" data-iniciar="cadastro">${feito ? 'Fazer outro cadastro neste lote' : 'Fui atendido: fazer cadastro'}</button><button class="b s" data-iniciar="tentativa">Não consegui: registrar tentativa de acesso (RTA)</button>${eFlorestal(ap.user) ? '<h2>Engenheiro florestal</h2><button class="b s" data-iniciar="florestal">Levantamento florestal (anexos 7.6 e 7.7)</button>' : ''}${l.lat ? `<a class="b s" style="text-align:center;text-decoration:none" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lon}">Traçar rota no Google Maps</a>` : ''}${croqui(l)}`;
}
/** Lote que não está na lista. Antes de cadastrar do zero, mostra os lotes que podem ser o mesmo: cada lote só pode contar uma vez. */
let buscaNovo = '';
const semAcento = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function parecidos() {
  const q = semAcento(buscaNovo).trim(), so = q.replace(/\D/g, ''), perto = pos ? lotes.map(x => ({ ...x, d: ateLote(pos, x) })).filter(x => x.d != null && x.d < 1).sort((a, b) => a.d - b.d).slice(0, 8) : [];
  const nome = q.length > 2 ? lotes.filter(x => { const f = fichaDe(x.c); return semAcento(f.nome?.[0]).includes(q) || (so.length > 5 && String(f.cpf?.[0] || '').replace(/\D/g, '').includes(so)); }).slice(0, 8) : [];
  return `${q.length > 2 ? `<h2>Com esse nome ou CPF</h2>${cartoesDe(nome) || '<p class="m">Nenhum lote da lista.</p>'}` : ''}<h2>A menos de 1 km de você</h2>${pos ? cartoesDe(perto) || '<p class="m">Nenhum lote da lista.</p>' : '<p class="m">Toque em “Ver lotes perto de mim” para conferir pelo GPS.</p>'}`;
}
function telaNovo() {
  loteAtual = '';
  const sem = lotes.filter(x => x.lat == null && !x.g).length;
  main.innerHTML = `<button class="b s" data-ir="lotes">← Lotes</button><h1>Lote fora da lista</h1><p>Primeiro veja se ele não é um destes. Cada lote só pode ser contado uma vez.</p><button class="b s" data-perto>Ver lotes perto de mim</button><label class="campo"><span>Nome ou CPF do proprietário</span><input id="qn" type="search" value="${esc(buscaNovo)}" autocomplete="off"></label><div id="par" style="display:grid;gap:10px">${parecidos()}</div>${sem ? `<p class="m">${sem} lotes da lista não têm posição no mapa. Eles só aparecem pelo nome ou CPF.</p>` : ''}<section class="bloco"><h2>Nenhum é este lote</h2><p class="m">Cadastre do zero. O sistema dá o próximo código NCII-L quando a visita chega ao Google. Os códigos dos outros lotes não mudam.</p><button class="b" data-iniciar="cadastro">Lote novo: cadastrar do zero</button><button class="b s" data-iniciar="tentativa">Lote novo, mas não fui atendido (RTA)</button></section>`;
  $('#qn').oninput = e => { buscaNovo = e.target.value; $('#par').innerHTML = parecidos(); };
}
const DIAS_APAGADAS = 30;
async function esvaziarApagadas() { for (const r of await db.todos('visitas')) if (r.estado === 'apagada' && Date.now() - Date.parse(r.apagadaEm) > DIAS_APAGADAS * 864e5) { for (const i of await db.idsDe(r.id)) await db.apagar('arquivos', i); await db.apagar('visitas', r.id); } }
async function telaVisitas() {
  await esvaziarApagadas(); const tudo = (await db.todos('visitas')).sort((a, b) => (a.inicio < b.inicio ? 1 : -1)), l = tudo.filter(r => r.estado !== 'apagada'), apagadas = tudo.filter(r => r.estado === 'apagada'), outras = fora.filter(e => !tudo.some(r => r.id === e.id)), T = { rascunho: ['Por terminar', ''], pendente: ['Esperando envio', 'at'], enviada: ['Enviada e conferida', 'ok'] }, pend = l.some(r => r.estado === 'pendente'), guardada = {};
  for (const r of l) if (r.estado !== 'enviada') guardada[r.id] = copia.marcas[r.id] === marcaDe(r, await db.idsDe(r.id));
  if (tela !== 'visitas') return;
  main.innerHTML = `<h1>Visitas deste aparelho</h1>${pend ? `<button class="b" data-enviar ${enviando ? 'disabled' : ''}>${enviando ? 'Enviando…' : 'Enviar agora'}</button>` : ''}<p class="m">Só a visita <b>Enviada e conferida</b> chegou à coordenação, com todas as fotos. Termine e envie todo dia.</p>${avisoVelho()}${avisoPedidos()}${pend && !navigator.onLine ? '<div class="aviso">Sem internet agora. Se for demorar, guarde também uma cópia em arquivo.<button class="b s" data-exportar>Baixar cópia (.zip)</button></div>' : ''}${l.map(r => `<div class="cartao"><span class="topo"><b>${esc(r.lote || 'Lote novo, código no envio')}${r.rai ? ' · ' + esc(r.rai) : ''}</b><span class="chip ${r.erro ? 'er' : T[r.estado][1]}">${T[r.estado][0]}</span></span><span>${r.tipo === 'cadastro' ? 'Cadastro: ' + esc(r.dados.nome || 'sem nome') : r.tipo === 'florestal' ? 'Levantamento florestal' : 'Tentativa: ' + esc(r.dados.resultado || 'sem resultado')}</span><span class="m">${new Date(r.inicio).toLocaleString('pt-BR')}${r.id in guardada ? (guardada[r.id] ? ' · ✓ cópia no Google' : ' · ainda sem cópia') : ''}</span>${r.erro ? `<span class="m" style="color:#a01f17">${esc(r.erro)}</span>` : ''}${r.estado === 'rascunho' && copia.conflito?.[r.id] ? `<div class="aviso">Você continuou esta visita no outro celular ou navegador, e lá está mais novo. Se abrir aqui, vale o que está aqui.<button class="b s" data-trocar="${r.id}">Usar a do outro celular</button></div>` : ''}${r.estado === 'rascunho' ? `<div class="linha"><button class="b" data-abrir="${r.id}">Continuar</button><button class="b p" data-apagar="${r.id}">Apagar</button></div>` : r.estado === 'pendente' && !r.confirmada ? `<button class="b s" data-reabrir="${r.id}">Reabrir para corrigir</button>` : r.estado === 'enviada' && r.lote ? `<button class="b s" data-lote="${esc(r.lote)}">Nova visita neste lote</button>` : ''}</div>`).join('') || '<p>Nenhuma visita ainda.</p>'}${outras.length ? `<details class="bloco"><summary>Enviadas por outro celular ou navegador (${outras.length})</summary><p class="m">Já estão com a coordenação. Aqui é só para consulta.</p>${outras.map(e => `<div class="cartao ok"><b>${esc(e.lote)}${e.rai ? ' · ' + esc(e.rai) : ''}</b><span class="m">${esc(TIPOS[e.tipo])} · ${new Date(e.inicio).toLocaleString('pt-BR')}${e.completa ? '' : ' · faltam arquivos'}</span></div>`).join('')}</details>` : ''}${apagadas.length ? `<details class="bloco"><summary>Apagadas (${apagadas.length})</summary><p class="m">Ficam aqui por 30 dias, com as fotos. Depois saem do celular.</p>${apagadas.map(r => `<div class="cartao"><b>${esc(r.lote || 'Lote novo')}</b><span class="m">${esc(TIPOS[r.tipo])} · ${new Date(r.inicio).toLocaleString('pt-BR')}</span><button class="b s" data-recuperar="${r.id}">Recuperar</button></div>`).join('')}</details>` : ''}`;
}
async function telaAjustes() {
  let n = 0; for (const r of await db.todos('visitas')) if (r.estado === 'enviada') n += (await db.idsDe(r.id)).length;
  const prot = await navigator.storage?.persisted?.(), pronto = Boolean(navigator.serviceWorker?.controller); if (tela !== 'ajustes') return;
  main.innerHTML = `<h1>Ajustes</h1><section class="bloco"><p class="nome">${esc(ap.user?.nome)}</p><p class="m">${esc(ap.user?.funcao)} · versão ${VERSAO}</p><p><span class="chip ${ap.user?.status === 'Ativo' ? 'ok' : 'at'}">${esc(ap.user?.status)}</span></p></section><button class="b s" data-enviar>Verificar liberação e atualizar lotes</button>${instalar()}<details class="bloco"><summary>Como usar o app</summary><ol class="ajuda"><li>Em <b>Lotes</b>, busque o código ou toque em <b>Perto de mim</b> e abra o lote.</li><li>Se foi atendido, toque em <b>Fazer cadastro</b>. Se não conseguiu, em <b>Registrar tentativa</b>.</li><li>Confirme o lote. O que já temos dele aparece preenchido: toque em <b>Confere</b> ou em <b>Substituir</b>.</li><li>Responda as outras etapas. Tudo é salvo sozinho. Pode sair e continuar depois.</li><li>Nas descrições, toque em <b>Falar em vez de escrever</b> e conte o que viu. Funciona sem internet. O texto aparece no campo quando houver sinal: leia e corrija. Fale você. Só grave outra pessoa se ela concordar.</li><li>Se o lote não existe na lista, use <b>Lote fora da lista</b> e cadastre do zero.</li><li>No fim, capture o GPS, tire as fotos e toque em <b>Concluir visita</b>.</li><li>Com internet, o envio é automático. A visita chegou quando aparece <b>Enviada e conferida</b>.</li></ol></details>
  <h2>Segurança dos dados</h2><section class="bloco"><p>${pronto ? '✓ Funciona sem internet' : '⚠ Ainda não está pronto para uso sem internet. Reabra com internet.'}</p><p>${prot ? '✓ Armazenamento protegido: o celular não apaga os dados sozinho' : '⚠ Armazenamento não protegido: o celular pode apagar os dados se ficar sem espaço. Instale o app na tela inicial e envie todo dia.'}</p><p class="m">Visitas não enviadas ganham uma cópia no Google sempre que há internet. O que você começou em outro celular ou navegador, com o mesmo telefone, aparece aqui sozinho. Os nomes, CPF e telefones dos proprietários ficam neste celular para uso em campo: não empreste o aparelho e use bloqueio de tela. Limpar os dados do navegador apaga o que está no celular.</p><button class="b s" data-procurar>Buscar visitas minhas guardadas no Google</button></section>
  <h2>Cópia em arquivo</h2><p class="m">Use se for ficar muitos dias sem internet. É um arquivo .zip com uma pasta para cada visita, e as fotos abrem em qualquer computador. Contém dados pessoais: guarde só em local da StenGEO.</p><div class="linha"><button class="b s" data-exportar>Baixar cópia (.zip)</button><label class="b s">Restaurar cópia<input type="file" id="imp" accept=".zip,.json,application/zip,application/json"></label></div><h2>Espaço</h2><p class="m">${n} arquivo(s) de visitas já enviadas continuam neste celular.</p>${n ? '<button class="b p" data-limpar>Apagar do celular os arquivos já enviados</button>' : ''}`;
  $('#imp').onchange = seguro(async e => {
    const arq = e.target.files[0], z = /\.json$/i.test(arq.name) ? null : await lerZip(arq), j = JSON.parse(await (z ? z['copia.json'] || new Blob(['{}']) : arq).text());
    if (z) for (const a of j.arquivos || []) a.data = z[a.em] ? await dataDe(z[a.em], a.mime) : '';
    if (j.app !== 'stengeo-campo') throw new Error('Este arquivo não é uma cópia do app.');
    let c = 0; const tem = new Set((await db.todos('visitas')).map(x => x.id));
    if (!Array.isArray(j.visitas) || !Array.isArray(j.arquivos)) throw new Error('Este arquivo não é uma cópia do app.');
    j.visitas.forEach(conferirVisita); j.arquivos.forEach(conferirArquivo);
    for (const r of j.visitas) if (!tem.has(r.id)) { for (const { em, mime, ...a } of j.arquivos.filter(a => a.visita === r.id)) await db.salvar('arquivos', a); await db.salvar('visitas', r); c++; }
    aviso(`${c} visita(s) restaurada(s). As que já existiam não foram alteradas.`); ir('visitas');
  });
}

/* ───── Formulário ───── */
const salvarVisita = o => { o.mudou = new Date().toISOString(); return db.salvar('visitas', o); };
const guardar = async () => { try { await guardarJa(); } catch (e) { const s = $('#salvo'); if (s) s.innerHTML = '<b style="color:#a01f17">⚠ Não foi salvo. Não feche o app.</b>'; throw e; } };
const guardarJa = async () => { v.etapa = etapa; await salvarVisita(v); const s = $('#salvo'); if (s) s.textContent = '✓ Salvo no celular às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); agendarCopia(); };
const adiar = () => { clearTimeout(temporizador); temporizador = setTimeout(seguro(guardar), 400); };
/** Informação que já está na base: mostra o valor e a fonte, para conferir ou substituir. */
function cartaoBase(c, t, sec) {
  const [x, fonte] = v.base[c.k], e = v.conf?.[c.k], b = (q, txt, k = 's') => `<button type="button" class="b ${k}" data-conf="${c.k}|${q}">${txt}</button>`, val = esc(c.tipo === 'date' ? x.split('-').reverse().join('/') : x);
  return `${sec}<div class="campo base ${e || ''}">${t}<div class="vb">${e === 'ok' ? '✓ ' : ''}${val}</div><small class="m">${e === 'ok' ? 'Conferido no lote' : e === 'sem' ? 'Não confirmado: fica em branco na ficha, e a base não muda' : 'Fonte: ' + esc(fonte)}</small><div class="linha">${e ? b('', 'Mudar', 's peq so') : b('ok', 'Confere', '') + b('novo', 'Substituir') + (c.req ? '' : b('sem', 'Não deu para confirmar', 's peq'))}</div></div>`;
}
function campo(c, d = v.dados) {
  const x = d[c.k], n = `name="${c.k}"`, t = `<span>${esc(c.t.replace('*', ''))}${c.req ? ' <em>necessário</em>' : c.t.endsWith('*') ? ' <em class="f">a ficha da Âmbar pede</em>' : ''}</span>${c.dica ? `<small class="m">${esc(c.dica)}</small>` : ''}${c.k === 'endereco' && v.base?._end ? `<small class="m">Endereço do proprietário na planilha da Âmbar: ${esc(v.base._end)}</small>` : ''}`, sec = c.sec ? `<h2>${esc(c.sec)}</h2>` : '';
  if (d === v.dados && daBase(v, c.k)) { if (v.conf?.[c.k] !== 'novo') return cartaoBase(c, t, sec); return `${campoLivre(c, d, x, n, t, sec)}<div class="antes"><small class="m">Na base estava: ${esc(v.base[c.k][0])}. Vale o que você escrever.</small><button type="button" class="b s peq" data-conf="${c.k}|">Voltar ao da base</button></div>`; }
  return campoLivre(c, d, x, n, t, sec);
}
function campoLivre(c, d, x, n, t, sec) {
  if (c.multi || (c.op && c.op.length <= 6)) return `${sec}<fieldset class="campo" style="border:0;padding:0;margin:0"><legend class="campo" style="padding:0;font-weight:600">${t}</legend><div class="ops">${(c.multi || c.op).map(o => `<label><input type="${c.multi ? 'checkbox' : 'radio'}" ${n} value="${esc(o)}" ${(c.multi ? (x || []).includes(o) : x === o) ? 'checked' : ''}>${esc(o)}</label>`).join('')}</div></fieldset>`;
  if (c.op) return `${sec}<label class="campo">${t}<select ${n}>${op(c.op, x)}</select></label>`;
  if (c.tipo === 'area') return `${sec}<label class="campo">${t}<textarea ${n}>${esc(x)}</textarea></label>`;
  const m = { numeric: 'inputmode="numeric"', decimal: 'inputmode="decimal"', tel: 'type="tel"', date: 'type="date"' }[c.tipo] || '';
  return `${sec}<label class="campo">${t}<input ${n} ${m} value="${esc(x)}" ${c.sugere ? 'list="sug"' : ''} autocomplete="off"></label>`;
}
const formulario = (campos, d, pre = '') => `<form id="f" data-pre="${esc(pre)}" style="display:grid;gap:16px">${campos.filter(c => visivel(c, d)).map(c => campo(c, d) + (c.tipo === 'area' && !(d === v.dados && daBase(v, c.k) && v.conf?.[c.k] !== 'novo') ? falasHtml(pre + c.k) : '')).join('')}</form>`;
/** Guarda cada resposta em d. todos: os campos que podem aparecer ou sumir conforme a resposta. */
function ouvir(campos, d, todos, aoMudar) {
  $('#f').onsubmit = e => e.preventDefault();
  $('#f').onchange = e => {
    const c = campos.find(c => c.k === e.target.name); if (!c || !(c.tipo === 'tel' || /cpf$/i.test(c.k))) return;
    const m = mascara(c.k, e.target.value), n = m.replace(/\D/g, '').length; if (m !== e.target.value) { e.target.value = d[c.k] = m; adiar(); }
    if (c.tipo === 'tel' && n && n < 10) aviso('Falta algum número neste telefone. Confira o DDD.');
  };
  $('#f').oninput = e => {
    const c = campos.find(c => c.k === e.target.name), y = scrollY; if (!c) return;
    if (c.tipo === 'area') { const alvo = $(`[name="${c.k}"]`).closest('#f').dataset.pre + c.k, l = Object.values(v.falas || {}).filter(f => f.k === alvo && f.e === 'auto'); if (l.length) { l.forEach(f => (f.e = 'ok')); pintarFalas(alvo); } } // quem corrige o texto já conferiu
    d[c.k] = c.multi ? [...$('#f').querySelectorAll(`[name="${c.k}"]:checked`)].map(i => i.value) : e.target.value; aoMudar?.(c); adiar();
    const nd = String(d[c.k]).replace(/\D/g, '').length;
    if (c.k === 'cpf' ? (nd === 11 || nd >= 14) && !documentoValido(d[c.k]) : /cpf$/i.test(c.k) && nd >= 11 && !cpfValido(d[c.k])) aviso('Este número não confere. Veja se algum algarismo foi trocado.');
    // Campo que faz outro aparecer ou sumir: apaga a resposta escondida e redesenha.
    if (c.op && todos.some(o => o.se)) { esconder(todos, d); telaForm().then(() => { scrollTo(0, y); $(`#f [name="${c.k}"]:checked, #f select[name="${c.k}"]`)?.focus({ preventScroll: true }); }); }
  };
}
/** Apaga a resposta do campo que deixou de aparecer. */
function esconder(todos, d) { for (const o of todos) if (!visivel(o, d)) { delete d[o.k]; if (d === v.dados && v.conf) delete v.conf[o.k]; } }
/* Listas: edificações, árvores e plantações. Cada ficha guarda o id das próprias fotos, que são arquivos comuns da visita. */
function listaHtml(l, arqs) {
  const it = v.dados[l.k] || [];
  return `<p class="m">${esc(l.dica)}</p>${it.map((x, n) => { const f = arqs.find(a => Object.values(x.fotos || {}).includes(a.id)), q = l.cantos ? `${(x.pontos || []).length} canto(s) no GPS` : l.gps ? (x.lat != null ? 'GPS marcado' : 'sem GPS') : ''; return `<button class="cartao item" data-ficha="${n}">${f ? `<img alt="" src="${f.data}">` : ''}<span><b>${esc(nomeItem(l, x, n))}</b><span class="m">${[Object.keys(x.fotos || {}).length + ' foto(s)', q].filter(Boolean).join(' · ')}</span></span></button>`; }).join('')}<button class="b s" data-nova>Adicionar ${esc(l.um.toLowerCase())}</button>`;
}
function telaFicha(l, arqs, topo) {
  const x = v.dados[l.k][ficha]; x.uid ??= uuid().slice(0, 8);
  const ponto = (p, i) => `<li>P${i + 1}: ${p.lat}, ${p.lng} <span class="m">± ${p.acc} m</span></li>`;
  main.innerHTML = `${topo}<h2>${esc(l.um)} ${ficha + 1}</h2>${l.sugere ? `<datalist id="sug">${Object.keys(l.sugere).map(s => `<option value="${esc(s)}">`).join('')}</datalist>` : ''}${formulario(l.campos.map(c => (l.sugere && c.k === l.nome ? { ...c, sugere: 1 } : c)), x, `${l.k}.${x.uid}.`)}
  ${l.gps ? `<h2>Posição</h2><button class="b ${x.lat != null ? 's' : ''}" data-marcar>${x.lat != null ? 'Marcar GPS de novo' : 'Marcar GPS aqui'}</button><p class="m">${x.lat != null ? `${x.lat}, ${x.lng} · precisão ± ${x.acc} m` : 'Fique ao lado do tronco.'}</p>` : ''}
  ${l.cantos ? `<h2>Cantos da construção</h2><p class="m">Vá a cada canto, em sequência, e marque o GPS. São pelo menos 3 cantos para desenhar.</p><ol class="cantos">${(x.pontos || []).map(ponto).join('')}</ol><div class="linha"><button class="b" data-marcar>Marcar canto P${(x.pontos || []).length + 1}</button>${(x.pontos || []).length ? '<button class="b s" data-desfazer>Apagar o último</button>' : ''}</div>` : ''}
  <h2>Fotos</h2><div class="arqs">${l.fotos.map(([s, t]) => { const a = arqs.find(a => a.id === x.fotos?.[s]); return a ? `<figure><img alt="${esc(t)}" src="${a.data}"><figcaption>${esc(t)}</figcaption><button data-remover="${a.id}">Remover</button></figure>` : `<figure class="vaga"><figcaption>${esc(t)}</figcaption><label>Tirar foto<input type="file" accept="image/*" capture="environment" data-foto="camera" data-vaga="${s}"></label><label>Da galeria<input type="file" accept="image/*" data-foto="galeria" data-vaga="${s}"></label></figure>`; }).join('')}</div>
  <button class="b p" data-excluir>Remover ${esc(l.um.toLowerCase())}</button><div class="rodape"><button class="b" data-pronto>Pronto</button></div>`;
  ouvir(l.campos, x, l.campos, c => {
    const s = c.k === l.nome && l.sugere?.[x[c.k]]; if (!s) return;
    // Nome conhecido: completa os outros nomes, sem apagar o que foi digitado à mão.
    for (const k in s) if (!x[k] || Object.values(l.sugere).some(o => o[k] === x[k])) { x[k] = s[k]; const i = $(`#f [name="${k}"]`); if (i) i.value = s[k]; }
  });
}
/** Tira das fichas a referência a uma foto apagada. */
const soltarFoto = id => { for (const l of LISTAS) for (const x of v.dados[l.k] || []) for (const s in x.fotos) if (x.fotos[s] === id) delete x.fotos[s]; };
/** Etapa de confirmar o lote: o que o GPS diz e o que já temos dele. */
function localHtml(rep) {
  const l = lotes.find(x => x.c === v.lote), n = Object.keys(v.base).filter(k => Array.isArray(v.base[k])).length;
  return `<section class="bloco"><p class="nome">${esc(v.lote)} · ${esc(l?.n || 'Lote sem nome')}</p>${v.base.nome ? `<p>Proprietário na base: <b>${esc(v.base.nome[0])}</b></p>` : ''}<p>${v.geo ? (longe(v.geo, l) ? '⚠ ' : '✓ ') + esc(relacao(v.geo, l)) + ` <span class="m">± ${v.geo.acc} m</span>` : 'GPS ainda não capturado.'}</p>${l?.di?.length > 1 ? `<p class="m">O terreno no mapa é dividido entre ${esc(l.di.join(', '))}. Pergunte ao ocupante qual parte é dele.</p>` : ''}<button class="b s" data-gps>${v.geo ? 'Capturar GPS de novo' : 'Capturar GPS'}</button></section>${v.geo && longe(v.geo, l) ? '<div class="aviso"><b>Você está longe deste lote no mapa.</b> Confira o código antes de confirmar.</div>' : ''}${rep}${v.geo && l ? croqui(l, v.geo) : ''}<button class="b s" data-outrolote>Não é este: escolher outro lote</button><p class="m">${n ? `Já temos ${n} informações deste lote. Nas próximas etapas, confirme ou substitua cada uma.` : ap.user?.status === 'Ativo' ? 'Não temos dados do proprietário deste lote. Preencha as próximas etapas.' : 'Seu acesso ainda não foi liberado, por isso os dados do proprietário não aparecem. Preencha as próximas etapas.'}</p>`;
}
/** Divisas do lote novo, canto a canto pelo GPS. Orienta a topografia, não vale como medição. */
const limitesHtml = () => { const p = v.dados.limites || []; return `<h2>Cantos do terreno</h2><p class="m">Se der, vá a cada canto e marque o GPS. Ajuda a topografia a achar o lote. Não é obrigatório.</p><ol class="cantos">${p.map((x, i) => `<li>P${i + 1}: ${x.lat}, ${x.lng} <span class="m">± ${x.acc} m</span></li>`).join('')}</ol><div class="linha"><button class="b s" data-canto>Marcar canto P${p.length + 1}</button>${p.length ? '<button class="b s" data-cantofora>Apagar o último</button>' : ''}</div>`; };
async function telaForm() {
  const E = etapas(v), arqs = await db.arquivosDe(v.id), rep = await pontoRepetido(); if (!v) return;
  if (etapa > E.length) etapa = E.length;
  if (E[0].local && etapa && !v.dados.noLocal) { etapa = 0; aviso('Confirme primeiro se este é o lote.'); }
  const ult = etapa === E.length;
  const imp = impedimentos(v, arqs), nomes = [...E.map(p => p.titulo), 'GPS, fotos e documentos'], tot = nomes.length;
  const resta = i => { const a = imp.filter(x => x.etapa === i).length; return a ? `<span class="chip at">falta${a > 1 ? 'm' : ''} ${a}</span>` : i < E.length && emBranco({ ...v, so: i }).length ? '<span class="chip">há campos em branco</span>' : '<span class="chip ok">ok</span>'; };
  const topo = `<div class="topof"><button class="b s" data-sair>Sair e continuar depois</button><small id="salvo" class="m">Tudo é salvo sozinho</small></div><h1>${esc(TIPOS[v.tipo])} · ${esc(v.lote || 'lote novo')}</h1><div class="barra e" role="progressbar" aria-valuemin="1" aria-valuemax="${tot}" aria-valuenow="${etapa + 1}"><i style="width:${100 * (etapa + 1) / tot}%"></i></div><details class="etapas"><summary>Etapa ${etapa + 1} de ${tot} <span>Ver todas</span></summary>${nomes.map((t, i) => `<button data-etapa="${i}" class="${i === etapa ? 'on' : ''}"><span>${i + 1}. ${esc(t)}${E[i]?.anexo ? ` <small class="m">${esc(E[i].anexo)}</small>` : ''}</span>${resta(i)}</button>`).join('')}</details>`;
  const l = E[etapa]?.lista;
  if (l && ficha != null && !v.dados[l.k]?.[ficha]) ficha = null;
  if (l && ficha != null) return telaFicha(l, arqs, topo);
  if (!ult) {
    main.innerHTML = `${topo}<h2>${etapa + 1}. ${esc(E[etapa].titulo)}</h2>${E[etapa].anexo ? `<p class="m">Anexo ${esc(E[etapa].anexo)}</p>` : ''}${E[etapa].local ? localHtml(rep) : ''}${l ? listaHtml(l, arqs) : ''}${formulario(E[etapa].campos, v.dados)}${E[etapa].limites ? limitesHtml() : ''}<div class="rodape">${etapa ? `<button class="b s" data-etapa="${etapa - 1}">Voltar</button>` : ''}<button class="b" data-etapa="${etapa + 1}">${l && !E[etapa].campos.length && !(v.dados[l.k] || []).length ? 'Não há: avançar' : 'Avançar'}</button></div>`;
    ouvir(E[etapa].campos, v.dados, E.flatMap(p => p.campos));
    return;
  }
  const br = emBranco(v), le = lembretes(v, arqs), rot = rotulosDe(v);
  main.innerHTML = `${topo}<h2>${etapa + 1}. GPS, fotos e documentos</h2><button class="b ${v.geo ? 's' : ''}" data-gps>${v.geo ? 'Capturar GPS de novo' : 'Capturar GPS'}</button><p class="m">${v.geo ? `${v.geo.lat}, ${v.geo.lng} · precisão ± ${v.geo.acc} m${v.lote ? ' · ' + esc(relacao(v.geo, lotes.find(x => x.c === v.lote))) : ''}` : 'Fique no imóvel ou no ponto da tentativa.'}</p>${v.geo ? '' : `<label><input type="checkbox" id="sg" ${v.semGps ? 'checked' : ''}> Não há sinal de GPS aqui</label>${v.semGps ? `<label class="campo"><span>Por quê? <em>necessário</em></span><select id="mg">${op(SEM_GPS, v.motivoGps)}</select></label>` : ''}`}${rep}
  <h2>Fotos</h2><label class="campo"><span>O que a foto mostra</span><select id="tf">${op(FOTOS, v.tf || ({ cadastro: FOTOS[0], florestal: 'Benfeitoria' }[v.tipo] || 'Evidência da tentativa'))}</select></label><div class="linha"><label class="b">Tirar foto<input type="file" accept="image/*" capture="environment" data-foto="camera"></label><label class="b s">Da galeria<input type="file" accept="image/*" multiple data-foto="galeria"></label></div>
  <h2>Documentos</h2><label class="campo"><span>Tipo do documento</span><select id="td">${op(DOCS, v.td)}</select></label><div class="linha"><label class="b">Fotografar página<input type="file" accept="image/*" capture="environment" data-doc></label><label class="b s">Anexar PDF ou imagem<input type="file" accept="application/pdf,image/*" multiple data-doc></label></div>
  <div class="arqs">${arqs.map(a => `<figure>${a.data.startsWith('data:image') ? `<img alt="${esc(a.tipo)}" src="${a.data}">` : a.classe === 'audio' ? `<audio controls preload="none" src="${a.data}"></audio>` : '<div class="pdf">PDF</div>'}<figcaption>${esc(rot[a.id] || a.tipo)}</figcaption><button data-remover="${a.id}">Remover</button></figure>`).join('')}</div>
  <h2>Revisão</h2>${imp.length ? `<div class="aviso"><b>Falta para concluir:</b><br>${imp.map(i => `<button class="b s" style="margin-top:8px;width:100%" data-etapa="${i.etapa}" ${i.item != null ? `data-item="${i.item}"` : ''}>${esc(i.texto)}</button>`).join('')}</div>` : ''}${br.length ? `<p class="m">Em branco na ficha da Âmbar: ${esc(br.join(', '))}. Dá para concluir, mas a ficha fica incompleta.</p>` : ''}${le.map(t => `<p class="m">${esc(t)}</p>`).join('')}<div class="rodape"><button class="b s" data-etapa="${etapa - 1}">Voltar</button><button class="b" data-concluir ${imp.length ? 'disabled' : ''}>Concluir visita</button></div>`;
  $('#tf').onchange = e => { v.tf = e.target.value; adiar(); }; $('#td').onchange = e => { v.td = e.target.value; adiar(); };
  if ($('#sg')) $('#sg').onchange = e => { v.semGps = e.target.checked; adiar(); telaForm(); };
  if ($('#mg')) $('#mg').onchange = e => { v.motivoGps = e.target.value; adiar(); telaForm(); };
}
async function iniciar(tipo, lote) {
  if (embutido) { ir('lotes'); throw new Error('Abra o app no Chrome ou no Safari para cadastrar.'); }
  if (abertos().length) { ir('lotes'); throw new Error('Responda primeiro a correção que a coordenação pediu.'); }
  const l = lotes.find(x => x.c === lote);
  v = { id: uuid(), tipo, lote: lote || '', num: base?.num || '', estado: 'rascunho', inicio: new Date().toISOString(), geo: null, dados: {} };
  // Cadastro de lote da lista: o que a base sabe entra para conferir, campo por campo. Só vira resposta quando a pessoa confirma.
  if (l && tipo === 'cadastro') Object.assign(v, { base: JSON.parse(JSON.stringify(fichaDe(lote))), conf: {} });
  if (!l) v.novo = true;
  if (l && tipo === 'tentativa') { const f = fichaDe(lote); for (const [k, x] of [['proprietario', f.nome], ['contato', f.telefone], ['municipio', f.municipio]]) if (x) v.dados[k] = x[0]; if (!v.dados.municipio && /\/(RO|AM)$/.test(l.m || '')) v.dados.municipio = l.m; }
  if (l?.va && tipo === 'cadastro') v.dados.anterior = 'Sim'; // abre a conferência com a empresa anterior
  etapa = 0; ficha = null; await guardar(); ir('form');
  gps().then(g => { if (v && !v.geo && !v.semGps && Date.now() - Date.parse(v.inicio) < 60000) { v.geo = g; adiar(); if (tela === 'form' && etapas(v)[etapa]?.local) telaForm(); } }).catch(() => {});
}
async function anexarPedido(input) {
  const p = pedidos.find(x => x.id === pedido), doc = 'doc' in input.dataset, origem = doc ? 'documento' : input.dataset.foto, tipo = $(doc ? '#td' : '#tf').value, l = lotes.find(x => x.c === p.c);
  if (!tipo) throw new Error(doc ? 'Escolha primeiro o tipo do documento.' : 'Escolha primeiro o que a foto mostra.');
  aviso('Preparando arquivo…');
  for (const f of [...input.files]) {
    const r = f.type === 'application/pdf' ? await lerPdf(f) : await prepararFoto(f, { lote: p.c, local: (l?.m || '').replace('/', ' - '), tipo, geo: respostas[p.id]?.geo || null, origem, carimbo: !doc });
    if (r.geo) r.geo = { lat: r.geo.lat, lng: r.geo.lng, acc: r.geo.acc, at: r.geo.at };
    await db.salvar('arquivos', { id: uuid(), visita: p.id, classe: doc ? 'documento' : 'foto', tipo, origem, ...r });
  }
  aviso('Arquivo salvo no aparelho.'); const y = scrollY; await telaPedido(); scrollTo(0, y);
}
async function anexar(input) {
  if (tela === 'pedido') return anexarPedido(input);
  const doc = 'doc' in input.dataset, vaga = input.dataset.vaga, l = vaga && etapas(v)[etapa].lista, x = l && v.dados[l.k][ficha];
  // O carimbo da foto não leva o número da ficha, que muda se outra for removida.
  const tipo = l ? (l.fotos.length > 1 ? `${l.um} - ${l.fotos.find(f => f[0] === vaga)[1]}` : l.um) : $(doc ? '#td' : '#tf').value, origem = doc ? 'documento' : input.dataset.foto, atual = v;
  if (!tipo) throw new Error(doc ? 'Escolha primeiro o tipo do documento.' : 'Escolha primeiro o que a foto mostra.');
  aviso('Preparando arquivo…');
  for (const f of [...input.files]) {
    const r = f.type === 'application/pdf' ? await lerPdf(f) : await prepararFoto(f, { lote: atual.lote, local: (atual.dados.municipio || lotes.find(y => y.c === atual.lote)?.m || '').replace('/', ' - '), tipo, geo: x?.lat != null ? x : atual.geo, origem, carimbo: !doc }), id = uuid();
    if (r.geo) r.geo = { lat: r.geo.lat, lng: r.geo.lng, acc: r.geo.acc, at: r.geo.at };
    await db.salvar('arquivos', { id, visita: atual.id, classe: doc ? 'documento' : 'foto', tipo, origem, ...r });
    if (x) (x.fotos ??= {})[vaga] = id;
    await salvarVisita(atual);
  }
  agendarCopia();
  aviso('Arquivo salvo no aparelho.'); if (v === atual && tela === 'form') { const y = scrollY; await telaForm(); scrollTo(0, y); }
}
document.addEventListener('change', seguro(async e => { if (e.target.matches('[data-foto],[data-doc]') && e.target.files.length) await anexar(e.target); }));
// Toque duplo: enquanto uma ação não termina, o segundo toque nela não faz nada. Evita visita, ficha ou envio repetido.
const fazendo = new Set();
document.addEventListener('click', seguro(async e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const acao = Object.keys(b.dataset)[0];
  if (acao && fazendo.has(acao)) return;
  fazendo.add(acao); try { await tocar(b, b.dataset); } finally { fazendo.delete(acao); }
}));
async function tocar(b, d) {
  if (voz.gravando() && ['sair', 'concluir', 'excluir', 'outrolote'].some(k => k in d)) await voz.parar(); // guarda o áudio antes de fechar ou mudar a visita
  if ('ir' in d) ir(d.ir);
  else if ('trocar' in d) { if (!navigator.onLine) throw new Error('Precisa de internet.'); if (!confirm('Trocar o que está neste celular pela versão do outro? O que foi escrito só aqui sai deste celular.')) return; b.disabled = true; const z = await trazerUma({ id: d.trocar }, true); if (!z.veio) throw new Error('A versão do outro celular ainda não chegou inteira ao Google. Tente daqui a pouco.'); delete copia.conflito[d.trocar]; await salvarCopia(); ir('visitas'); aviso('Agora está igual ao outro celular.'); }
  else if ('pedido' in d) { pedido = d.pedido; ir('pedido'); }
  else if ('tirar' in d) { if (confirm('Remover este arquivo da resposta?')) { await db.apagar('arquivos', d.tirar); const y = scrollY; await telaPedido(); scrollTo(0, y); } }
  else if ('gpspedido' in d) { const r = respostas[pedido]; b.disabled = true; b.textContent = 'Buscando GPS…'; try { r.geo = await gps(); await salvarRespostas(); } finally { if (tela === 'pedido') { const y = scrollY; await telaPedido(); scrollTo(0, y); } } }
  else if ('responder' in d) {
    const r = respostas[pedido]; clearTimeout(temporizador);
    if (String(r.texto || '').trim().length < 3) throw new Error('Escreva o que você corrigiu, ou por que não dá para corrigir.');
    if (!confirm('Enviar esta resposta para a coordenação?')) return;
    r.pronta = true; await salvarRespostas(); ir('lotes'); aviso(navigator.onLine ? 'Resposta guardada. Enviando…' : 'Resposta guardada. O envio é automático quando a internet voltar.'); enviar();
  }
  else if ('copiar' in d) { await navigator.clipboard.writeText(location.href).catch(() => { throw new Error('Não deu para copiar. O endereço é ' + location.host); }); aviso('Endereço copiado. Cole no Chrome ou no Safari.'); }
  else if ('atualizar' in d) { const r = await navigator.serviceWorker?.getRegistration(); await r?.update().catch(() => {}); if (r?.waiting) $('#atualizar').click(); else if (r?.installing) aviso('Baixando a versão nova. Em instantes o app reabre.'); else location.reload(); }
  else if ('enviar' in d) await enviar(true);
  else if ('refazer' in d) { ap.token = ''; await db.set('aparelho', ap); desenhar(); }
  else if ('trazer' in d) { b.disabled = true; b.textContent = 'Trazendo…'; await trazerCopias(); }
  else if ('procurar' in d) { if (ap.user?.status !== 'Ativo' || !navigator.onLine) throw new Error('Precisa de internet e do acesso liberado pela coordenação.'); b.disabled = true; try { await procurarCopias(); } finally { b.disabled = false; } if (achadas.length) ir('lotes'); else aviso('Nada para trazer. O que está guardado no Google já está neste celular ou já foi enviado.'); }
  else if ('instalar' in d) { const c = convite; convite = null; await c?.prompt(); desenhar(); }
  else if ('perto' in d) { b.disabled = true; b.textContent = 'Buscando GPS…'; try { await gps(true); } finally { desenhar(); } }
  else if ('filtro' in d) { filtro = d.filtro; const x = $('.filtros').scrollLeft; await telaLotes(); $('.filtros').scrollLeft = x; }
  else if ('gravar' in d) { b.disabled = true; try { await gravar(d.gravar); } finally { b.disabled = false; } }
  else if ('parar' in d) await voz.parar();
  else if ('falaok' in d) { const f = v.falas[d.falaok]; f.e = 'ok'; pintarFalas(f.k); await guardar(); }
  else if ('ouvir' in d) { const a = await db.ler('arquivos', d.ouvir); if (!a) throw new Error('O áudio não está mais neste celular.'); const s = document.createElement('audio'); s.controls = true; s.src = a.data; b.replaceWith(s); await s.play().catch(() => {}); }
  else if ('conf' in d) {
    // Conferir, substituir ou deixar sem confirmar uma informação da base.
    const [k, q] = d.conf.split('|'), E = etapas(v), c = E.flatMap(p => p.campos).find(x => x.k === k), y = scrollY; clearTimeout(temporizador); v.conf ??= {};
    if (q) v.conf[k] = q; else delete v.conf[k];
    if (q === 'ok' || (q === 'novo' && !c.op && !c.multi)) v.dados[k] = valorBase(v, c); else delete v.dados[k];
    esconder(E.flatMap(p => p.campos), v.dados); await guardar(); await telaForm(); scrollTo(0, y); if (q === 'novo') $(`#f [name="${k}"]`)?.focus({ preventScroll: true });
  }
  else if ('outrolote' in d) {
    // Nada foi respondido ainda: descarta. Com alguma resposta, fica em Visitas.
    clearTimeout(temporizador); const vazia = !Object.keys(v.dados).some(k => !['noLocal', 'anterior'].includes(k)) && !(await db.idsDe(v.id)).length;
    if (vazia) { await db.apagar('visitas', v.id); if (copia.marcas[v.id]) { copia.apagar.push(v.id); await salvarCopia(); } } else await guardar();
    v = null; ir('lotes'); if (!vazia) aviso('A visita começada ficou em Visitas.');
  }
  else if ('canto' in d) { const atual = v; b.disabled = true; b.textContent = 'Buscando GPS…'; try { (atual.dados.limites ??= []).push(await gps()); await salvarVisita(atual); agendarCopia(); } finally { if (atual.dados.limites && !atual.dados.limites.length) delete atual.dados.limites; if (v === atual && tela === 'form') { const y = scrollY; await telaForm(); scrollTo(0, y); } } }
  else if ('cantofora' in d) { v.dados.limites.pop(); if (!v.dados.limites.length) delete v.dados.limites; await guardar(); const y = scrollY; await telaForm(); scrollTo(0, y); }
  else if ('lote' in d) { loteAtual = d.lote; if (!lotes.some(l => l.c === d.lote)) throw new Error('Este lote ainda não está na lista. Atualize os lotes em Ajustes.'); ir('lote'); }
  else if ('iniciar' in d) await iniciar(d.iniciar, loteAtual);
  else if ('etapa' in d) { clearTimeout(temporizador); etapa = +d.etapa; ficha = d.item ? +d.item : null; await guardar(); scrollTo(0, 0); await telaForm(); }
  else if ('nova' in d) { const k = etapas(v)[etapa].lista.k; ficha = (v.dados[k] ??= []).push({ uid: uuid().slice(0, 8) }) - 1; await guardar(); scrollTo(0, 0); await telaForm(); }
  else if ('ficha' in d) { ficha = +d.ficha; scrollTo(0, 0); await telaForm(); }
  else if ('pronto' in d) { clearTimeout(temporizador); await guardar(); ficha = null; scrollTo(0, 0); await telaForm(); }
  else if ('marcar' in d) {
    const l = etapas(v)[etapa].lista, x = v.dados[l.k][ficha], atual = v; b.disabled = true; b.textContent = 'Buscando GPS…';
    try { const g = await gps(); l.cantos ? (x.pontos ??= []).push(g) : Object.assign(x, g); await salvarVisita(atual); agendarCopia(); } finally { if (v === atual && tela === 'form') { const y = scrollY; await telaForm(); scrollTo(0, y); } }
  }
  else if ('desfazer' in d) { v.dados[etapas(v)[etapa].lista.k][ficha].pontos.pop(); await guardar(); const y = scrollY; await telaForm(); scrollTo(0, y); }
  else if ('excluir' in d) {
    const l = etapas(v)[etapa].lista, x = v.dados[l.k][ficha];
    if (!Object.keys(x).some(k => k !== 'uid') && !Object.values(v.falas || {}).some(f => f.k.startsWith(`${l.k}.${x.uid}.`)) || confirm('Remover esta ficha, com as fotos e os áudios dela?')) { clearTimeout(temporizador); v.dados[l.k].splice(ficha, 1); if (!v.dados[l.k].length) delete v.dados[l.k]; const falas = Object.keys(v.falas || {}).filter(i => v.falas[i].k.startsWith(`${l.k}.${x.uid}.`)); falas.forEach(i => delete v.falas[i]); await guardar(); for (const id of Object.values(x.fotos || {}).concat(falas)) await db.apagar('arquivos', id); ficha = null; scrollTo(0, 0); await telaForm(); }
  }
  else if ('sair' in d) { clearTimeout(temporizador); await guardar(); v = null; ir('visitas'); }
  else if ('gps' in d) { b.disabled = true; b.textContent = 'Buscando GPS…'; try { v.geo = await gps(); v.semGps = false; await guardar(); } finally { const y = scrollY; await telaForm(); scrollTo(0, y); } }
  else if ('remover' in d) { if (confirm('Remover este arquivo da visita?')) { soltarFoto(d.remover); if (v.falas) delete v.falas[d.remover]; await guardar(); await db.apagar('arquivos', d.remover); const y = scrollY; await telaForm(); scrollTo(0, y); } }
  else if ('concluir' in d) {
    clearTimeout(temporizador); acertarConf(v); if (impedimentos(v, await db.arquivosDe(v.id)).length) return telaForm();
    const rot = rotulosDe(v); for (const a of await db.arquivosDe(v.id)) if (rot[a.id] && a.tipo !== rot[a.id]) await db.salvar('arquivos', { ...a, tipo: rot[a.id] });
    const na = await db.arquivosDe(v.id), n = c => na.filter(a => a.classe === c).length, na_ = n('audio');
    if (!confirm(`Concluir ${{ cadastro: 'o cadastro', florestal: 'o levantamento florestal' }[v.tipo] || 'a tentativa'} de ${v.lote || 'lote novo'}?\n\n${n('foto')} foto(s), ${n('documento')} documento(s)${na_ ? ` e ${na_} áudio(s)` : ''}.\nDepois de enviada, ela não muda mais no celular: a correção é com a coordenação.`)) return;
    Object.assign(v, { estado: 'pendente', fim: new Date().toISOString(), receipt: uuid(), rel: v.geo ? relacao(v.geo, lotes.find(x => x.c === v.lote)) : `Sem GPS: ${v.motivoGps}` }); await guardar();
    // Lê de volta o que foi gravado antes de fechar a visita.
    const lida = await db.ler('visitas', v.id), guardados = await db.idsDe(v.id);
    if (JSON.stringify(lida) !== JSON.stringify(v) || guardados.length !== na.length) { v.estado = 'rascunho'; throw new Error('O celular não gravou a visita inteira. Ela continua aberta: tente concluir de novo.'); }
    v = null; ir('visitas'); aviso(navigator.onLine ? 'Visita salva no celular. Enviando…' : 'Visita salva no celular. O envio é automático quando a internet voltar.'); enviar();
  }
  else if ('abrir' in d) { v = await db.ler('visitas', d.abrir); etapa = Math.min(v.etapa || 0, etapas(v).length); ficha = null; ir('form'); }
  else if ('reabrir' in d) { if (enviando) throw new Error('Espere o envio terminar.'); const r = await db.ler('visitas', d.reabrir); if (r.estado !== 'pendente' || r.confirmada) return ir('visitas'); delete r.erro; r.estado = 'rascunho'; await salvarVisita(r); v = r; etapa = Math.min(r.etapa || 0, etapas(r.tipo).length); ficha = null; ir('form'); }
  else if ('apagar' in d) { if (confirm('Apagar este rascunho? Ele fica 30 dias em Apagadas, no fim da tela Visitas, e dá para recuperar.')) { const r = await db.ler('visitas', d.apagar); await db.salvar('visitas', { ...r, estado: 'apagada', apagadaEm: new Date().toISOString() }); if (copia.marcas[d.apagar]) { copia.apagar.push(d.apagar); await salvarCopia(); agendarCopia(1000); } ir('visitas'); } }
  else if ('recuperar' in d) { const { apagadaEm, ...r } = await db.ler('visitas', d.recuperar); r.estado = 'rascunho'; copia.apagar = copia.apagar.filter(x => x !== r.id); delete copia.marcas[r.id]; await salvarCopia(); emDia(r); await salvarVisita(r); agendarCopia(1000); ir('visitas'); aviso('Visita recuperada.'); }
  else if ('exportar' in d) {
    const vs = await db.todos('visitas'), z = novoZip(), lista = [], limpa = t => String(t).replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim(); b.disabled = true; b.textContent = 'Preparando…';
    try {
      for (const r of vs) { const pasta = limpa([new Date(r.inicio).toLocaleDateString('sv'), r.lote || 'Lote novo', TIPOS[r.tipo], r.id.slice(0, 8)].join(' - ')); let n = 0;
        for (const i of await db.idsDe(r.id)) { const { data, ...a } = await db.ler('arquivos', i), mime = data.slice(5, data.indexOf(';')), em = `${pasta}/${String(++n).padStart(2, '0')} - ${limpa(a.tipo)}.${{ 'image/jpeg': 'jpg', 'application/pdf': 'pdf', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg' }[mime] || 'webm'}`; z.por(em, bytesDe(data)); lista.push({ ...a, mime, em }); }
        z.por(`${pasta}/registro.json`, JSON.stringify(r, null, 1)); }
      z.por('copia.json', JSON.stringify({ app: 'stengeo-campo', em: new Date().toISOString(), visitas: vs, arquivos: lista }));
      const u = URL.createObjectURL(z.fim()), a = document.createElement('a'); a.href = u; a.download = `Cópia StenGEO Campo - ${new Date().toLocaleDateString('sv')}.zip`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); aviso(`Cópia de ${vs.length} visita(s) na pasta Downloads.`);
    } finally { b.disabled = false; b.textContent = 'Baixar cópia (.zip)'; }
  }
  else if ('limpar' in d) {
    if (!navigator.onLine) throw new Error('Precisa de internet: o app confere com o Google antes de apagar.');
    if (!confirm('Apagar deste celular as fotos e os documentos já enviados? O app confere cada visita com o Google antes.')) return;
    b.disabled = true; b.textContent = 'Conferindo com o Google…'; let ficou = 0;
    for (const r of await db.todos('visitas')) if (r.estado === 'enviada') {
      const ids = await db.idsDe(r.id); if (!ids.length) continue;
      let x; try { x = await chamar('conferir', { id: r.id, arquivos: ids }); } catch { ficou++; continue; }
      if (!x.visita || x.faltam.length) { ficou++; continue; }
      for (const i of ids) await db.apagar('arquivos', i);
    }
    ir('ajustes'); aviso(ficou ? `${ficou} visita(s) não foram conferidas e continuam no celular.` : 'Espaço liberado. Tudo foi conferido com o Google antes.');
  }
}

/* ───── Início ───── */
addEventListener('online', () => { rede(); pintarFalas(); enviar(); if (v) escreverFalas(v.id); });
addEventListener('offline', () => { rede(); pintarFalas(); });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); convite = e; if (ap && (tela === 'ajustes' || !ap.token)) { if (!document.activeElement?.matches('input,select')) desenhar(); } });
addEventListener('pagehide', () => { if (v) guardar().catch(() => {}); });
// Ao sair da tela (ligação, câmera, bloqueio), guarda na hora em vez de esperar.
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (v) { clearTimeout(temporizador); guardar().catch(() => {}); } } else if (ap?.token) enviar().then(sinc); });
seguro(async () => {
  ap = (await db.get('aparelho')) || { id: uuid() }; await db.set('aparelho', ap);
  copia = { ...copia, ...(await db.get('copia')) }; pedidos = (await db.get('pedidos')) || []; respostas = (await db.get('respostas')) || {}; fora = (await db.get('fora')) || [];
  if (mudou && !ap.token && !embutido && navigator.onLine && !(await db.todos('visitas')).length) { location.replace(CONFIG.novo); return; }
  base = await db.get('base'); fichas = (await db.get('fichas')) || fichas; montarLotes(); const meio = await voz.interrompida().catch(() => null); if (meio) await salvarFala(meio).catch(() => {}); await desenhar(); if (meio) aviso('Uma gravação foi interrompida. O que já tinha sido dito está guardado na visita.'); navigator.storage?.persist?.(); enviar().then(sinc); setInterval(() => enviar(), 120000);
  if ('serviceWorker' in navigator) {
    const r = await navigator.serviceWorker.register('./sw.js').catch(() => { throw new Error('O uso sem internet ainda não ficou pronto. Reabra o app com internet antes de ir a campo.'); }), mostrar = () => {
      if (!r.waiting || !navigator.serviceWorker.controller) return;
      $('#nova').hidden = false;
      // Logo ao abrir ou ao voltar para o app, sem visita aberta, atualiza sozinho. As visitas ficam no banco do celular, que a atualização não toca.
      if (Date.now() - voltou < 8000 && !v && !enviando && !copiando && !document.activeElement?.matches('input,select,textarea')) $('#atualizar').click();
    };
    setInterval(() => { if (navigator.onLine) r.update().catch(() => {}); }, 600000); // quem deixa o app aberto também recebe a versão nova
    let voltou = Date.now(); document.addEventListener('visibilitychange', () => { if (!document.hidden) { voltou = Date.now(); r.update().catch(() => {}); mostrar(); } });
     r.addEventListener('updatefound', () => r.installing?.addEventListener('statechange', mostrar));
    let pediu = false; $('#atualizar').onclick = async () => { await voz.parar(); if (v) await guardar(); pediu = true; r.waiting?.postMessage('ativar'); };
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (pediu) location.reload(); });
  }
})();
