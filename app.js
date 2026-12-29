import * as db from './storage.js';
import { prepararFoto, lerPdf } from './photo.js';
import { etapas, visivel, impedimentos, emBranco, lembretes, rotulos, nomeItem, LISTAS, FUNCOES, FOTOS, DOCS } from './schema.js';

const VERSAO = '1.6'; // mude junto com sw.js
const $ = s => document.querySelector(s), main = $('#main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const uuid = () => crypto.randomUUID();
const op = (l, v, vazio = 'Selecione') => `<option value="">${vazio}</option>` + l.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('');
let ap, base, lotes = [], pos = null, v = null, etapa = 0, ficha = null, tela = 'lotes', busca = '', filtro = 'todos', enviando = false, temporizador;

function aviso(t) { $('#aviso').textContent = t; clearTimeout(aviso.t); aviso.t = setTimeout(() => ($('#aviso').textContent = ''), 6000); }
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
  const r = await chamar('base', { versao: base?.versao });
  if (r.base) base = { versao: r.versao, ...r.base };
  if (!base) throw new Error('A lista de lotes não veio completa. Tente de novo.');
  base.situacao = r.lotes; base.em = new Date().toISOString();
  await db.set('base', base); montarLotes();
}
function montarLotes() {
  const g = Object.fromEntries((base?.lotes || []).map(l => [l.c, l]));
  // Códigos livres (sem parcela e sem nome) não aparecem: são atribuídos pelo receptor.
  lotes = (base?.situacao || []).map(s => ({ ...g[s.c], e: g[s.c]?.t, area: g[s.c]?.a, ...s })).filter(l => l.n || l.sg || l.t !== '0');
}
const enviar = seguro(async (manual) => {
  if (enviando || !navigator.onLine || !ap.token) { if (manual && !navigator.onLine) aviso('Sem internet agora. O envio é automático quando ela voltar.'); return; }
  enviando = true;
  try {
    const { user } = await chamar('status'); ap.user = user; await db.set('aparelho', ap);
    if (user.status !== 'Ativo') { if (manual) aviso(user.status === 'Bloqueado' ? 'Seu acesso está bloqueado pela coordenação.' : 'Seu cadastro ainda aguarda liberação.'); return; }
    let erro;
    for (const r of (await db.todos('visitas')).filter(x => x.estado === 'pendente').sort((a, b) => (a.fim < b.fim ? -1 : 1))) {
      try {
        const arqs = await db.arquivosDe(r.id);
        if (!r.confirmada) {
          const { id, receipt, tipo, lote, num, inicio, fim, geo, dados } = r;
          const x = await chamar('submit', { record: { id, receipt, tipo, lote, num: num || '', inicio, fim, geo, dados, fotos: arqs.filter(a => a.classe === 'foto').length, docs: arqs.filter(a => a.classe === 'documento').length } });
          if (x.id !== id || x.receipt !== receipt) throw new Error('O Google não confirmou o recibo da visita.');
          Object.assign(r, { confirmada: true, lote: x.codigo, rai: x.rai }); await db.salvar('visitas', r);
        }
        for (const a of arqs) if (!a.enviado) {
          const { id, visita, classe, tipo, at, geo, origem, data } = a;
          if ((await chamar('file', { file: { id, visita, classe, tipo, at, geo, origem, data } })).id !== id) throw new Error('O Google não confirmou um dos arquivos.');
          await db.salvar('arquivos', { ...a, enviado: true });
        }
        delete r.erro; Object.assign(r, { estado: 'enviada', enviadaEm: new Date().toISOString() });
      } catch (e) { r.erro = e.message; erro = e; }
      await db.salvar('visitas', r);
      if (erro && erro.code !== 'ERROR') break; // sem internet ou acesso: não adianta tentar as outras
    }
    await atualizarBase().catch(() => {});
    if (erro) throw erro;
    if (manual) aviso('Tudo enviado e confirmado pelo Google.');
  } finally { enviando = false; if (tela !== 'form') desenhar(); }
});

/* ───── Posição ───── */
const gps = () => new Promise((ok, no) => navigator.geolocation
  ? navigator.geolocation.getCurrentPosition(p => ok((pos = { lat: +p.coords.latitude.toFixed(7), lng: +p.coords.longitude.toFixed(7), acc: Math.round(p.coords.accuracy), at: new Date().toISOString() })),
    e => no(new Error(e.code === 1 ? 'Libere a localização para este site nas permissões do navegador.' : 'Sem sinal de GPS. Vá para um local aberto e tente de novo.')), { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 })
  : no(new Error('Este aparelho não informa a localização.')));
function dist(a, b, c, d) { const r = Math.PI / 180, x = (d - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r; return Math.hypot(x, y) * 6371; }
const km = x => (x < 1 ? Math.round(x * 1000) + ' m' : x.toFixed(1).replace('.', ',') + ' km');

/* ───── Telas ───── */
function desenhar() {
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.ir === tela));
  $('#nav').hidden = !ap.token || tela === 'form'; rede();
  if (!ap.token) return telaRegistro();
  return { lotes: telaLotes, lote: telaLote, visitas: telaVisitas, ajustes: telaAjustes, form: telaForm }[tela]();
}
function rede() { $('#rede').textContent = navigator.onLine ? 'com internet' : 'sem internet'; $('#rede').className = navigator.onLine ? 'on' : ''; }
function ir(t) { tela = t; scrollTo(0, 0); return desenhar(); }
function telaRegistro() {
  main.innerHTML = `<div class="capa"><img src="./stengeo-logo.png" alt="StenGEO"><h1>Cadastro de campo</h1><p>LD 138 kV Novo Caladinho II – Humaitá</p></div><form id="reg" class="bloco"><h2>Faça seu cadastro</h2><p class="m">Precisa de internet só desta vez. A coordenação libera seu acesso.</p><label class="campo"><span>Nome completo</span><input name="nome" required autocomplete="name"></label><label class="campo"><span>WhatsApp com DDD</span><input name="telefone" type="tel" required autocomplete="tel"></label><label class="campo"><span>E-mail (opcional)</span><input name="email" type="email" autocomplete="email"></label><label class="campo"><span>Função</span><select name="funcao" required>${op(FUNCOES)}</select></label><button class="b">Enviar cadastro</button></form>`;
  $('#reg').onsubmit = seguro(async e => {
    e.preventDefault(); const b = e.submitter; b.disabled = true;
    try { const r = await chamar('register', { profile: Object.fromEntries(new FormData(e.target)) }); ap.token = r.deviceToken; ap.user = r.user; await db.set('aparelho', ap); desenhar(); enviar(); } finally { b.disabled = false; }
  });
}
const COR = { 'Visita dispensada - liberado': 'ds', 'Visita dispensada - judicial': 'ds', 'Em revisão': 'rv', 'Impedido': 'er', 'Concluído': 'ok', 'Em andamento': 'an', 'Programado': 'an', 'Aguardando proprietário': 'at', 'Aguardando Âmbar': 'at' };
const prioridade = x => x.va && (!x.cf || x.cf === 'A confirmar');
const FILTROS = { todos: ['Todos', () => true], prio: ['Prioridade', prioridade], rev: ['Em revisão', x => x.s === 'Em revisão'], prog: ['Programados', x => x.s === 'Programado'], fazer: ['A visitar', x => x.t === '0' && COR[x.s] !== 'ds'], disp: ['Visita dispensada', x => COR[x.s] === 'ds'], feitos: ['Visitados', x => x.t !== '0'], imp: ['Impedidos', x => x.s === 'Impedido'] };
const selo = x => `${prioridade(x) ? '<span class="chip pr">Confirmar em campo</span>' : ''}<span class="chip ${COR[x.s] || ''}">${esc(x.s)}</span>`;
function cartoes() {
  const q = busca.toLowerCase().trim();
  let l = lotes.filter(FILTROS[filtro][1]).filter(x => !q || [x.c, x.n, x.m, x.e, x.mat, x.sg].some(y => String(y || '').toLowerCase().includes(q)));
  if (pos) l = l.map(x => ({ ...x, d: x.lat ? dist(pos.lat, pos.lng, x.lat, x.lon) : 1e9 })).sort((a, b) => a.d - b.d);
  else l = l.sort((a, b) => prioridade(b) - prioridade(a));
  return l.slice(0, 40).map(x => `<button class="cartao ${COR[x.s] || ''}" data-lote="${esc(x.c)}"><span class="topo"><b>${esc(x.c)}</b><span>${selo(x)}</span></span><span class="nome">${esc(x.n || 'Lote sem nome')}</span><span class="m">${esc(x.m)}${x.k0 != null ? ` · km ${String(x.k0).replace('.', ',')}` : ''}${x.d < 1e9 ? ` · a ${km(x.d)}` : ''}${x.p ? ` · programado ${esc(x.p)}` : ''}</span></button>`).join('') + (l.length > 40 ? `<p class="m">Mostrando 40 de ${l.length}. Busque pelo código ou use o GPS.</p>` : l.length ? '' : '<p>Nenhum lote encontrado.</p>');
}
async function telaLotes() {
  const espera = ap.user?.status !== 'Ativo', pend = (await db.todos('visitas')).filter(x => x.estado === 'pendente').length;
  const feitos = lotes.filter(FILTROS.feitos[1]).length, prio = lotes.filter(prioridade).length;
  main.innerHTML = `${lotes.length ? `<section class="resumo"><p>Olá, ${esc(String(ap.user?.nome || '').split(' ')[0])}</p><strong>${feitos} <small>de ${lotes.length} lotes visitados</small></strong><div class="barra"><i style="width:${100 * feitos / lotes.length}%"></i></div>${prio ? `<p>${prio} lote(s) da empresa anterior para confirmar</p>` : ''}</section>` : '<h1>Lotes</h1>'}${espera ? `<div class="aviso">Seu cadastro ${ap.user?.status === 'Bloqueado' ? 'está bloqueado' : 'aguarda liberação'}. A lista de lotes aparece depois que a coordenação ativar. <button class="b s" data-enviar>Verificar liberação</button></div>` : ''}${pend ? `<div class="aviso">${pend} visita(s) esperando envio. <button class="b s" data-enviar>Enviar agora</button></div>` : ''}
  <input id="q" type="search" placeholder="Código, imóvel, estrutura ou matrícula" aria-label="Buscar lote" value="${esc(busca)}"><div class="linha"><button class="b" data-perto>Perto de mim</button><button class="b s" data-novo>Lote fora da lista</button></div><div class="filtros">${Object.entries(FILTROS).map(([k, f]) => [k, f[0], lotes.filter(f[1]).length]).filter(f => f[2] || f[0] === filtro).map(([k, t, n]) => `<button data-filtro="${k}" class="${k === filtro ? 'on' : ''}">${t} <b>${n}</b></button>`).join('')}</div>
  ${base ? `<p class="m">Lista atualizada em ${new Date(base.em).toLocaleString('pt-BR')}</p>` : ''}<div id="lista" style="display:grid;gap:10px">${base ? cartoes() : ''}</div>`;
  $('#q').oninput = e => { busca = e.target.value; $('#lista').innerHTML = cartoes(); };
}
let loteAtual;
function croqui(l) {
  if (!l.g) return '';
  const p = l.g.flat(), la = p.map(x => x[0]), lo = p.map(x => x[1]), k = Math.cos(l.lat * Math.PI / 180);
  let [a0, a1, o0, o1] = [Math.min(...la), Math.max(...la), Math.min(...lo), Math.max(...lo)]; const s = Math.max(a1 - a0, (o1 - o0) * k) * .7, ca = (a0 + a1) / 2, co = (o0 + o1) / 2;
  const W = 600, X = o => ((o - co) * k / s / 2 + .5) * W, Y = a => (.5 - (a - ca) / s / 2) * W, P = r => r.map(x => X(x[1]).toFixed(1) + ',' + Y(x[0]).toFixed(1)).join(' '), dentro = (a, o) => X(o) > 0 && X(o) < W && Y(a) > 0 && Y(a) < W;
  const viz = lotes.filter(x => x.g && x.c !== l.c && x.g.flat().some(q => dentro(q[0], q[1])));
  return `<svg class="croqui" viewBox="0 0 ${W} ${W}" role="img" aria-label="Croqui do lote ${esc(l.c)}">${viz.map(x => x.g.map(r => `<polygon points="${P(r)}" fill="#eef2f6" stroke="#9fb0bf"/>`).join('')).join('')}${l.g.map(r => `<polygon points="${P(r)}" fill="#a9cbee" fill-opacity=".7" stroke="#0b3050" stroke-width="3"/>`).join('')}${(base.ant || []).filter(a => a.g.some(q => dentro(q[0], q[1])) || a.c.includes(l.c)).map(a => a.g.length ? `<polygon points="${P(a.g)}" fill="#e0379f" fill-opacity=".35" stroke="#e0379f" stroke-width="4"/>` : '').join('')}<polyline points="${P(base.eixo)}" fill="none" stroke="#b3261e" stroke-width="3"/>${base.torres.filter(t => dentro(t[1], t[2])).map(t => `<circle cx="${X(t[2])}" cy="${Y(t[1])}" r="5" fill="#b3261e"/><text x="${X(t[2]) + 8}" y="${Y(t[1]) - 6}" font-size="16">${esc(t[0])}</text>`).join('')}${pos && dentro(pos.lat, pos.lng) ? `<circle cx="${X(pos.lng)}" cy="${Y(pos.lat)}" r="9" fill="#1d7a46" stroke="#fff" stroke-width="3"/>` : ''}</svg><p class="m">Lote em azul, eixo da linha e estruturas em vermelho${(base.ant || []).length ? ', faixa já levantada em rosa' : ''}${pos ? ', você em verde' : ''}. Desenho só para orientação.</p>`;
}
const plantas = c => { const p = (base.ant || []).filter(a => a.c.includes(c)).map(a => a.p); return p.length ? ` (planta ${p.join(', ')})` : ''; };
function telaLote() {
  const l = lotes.find(x => x.c === loteAtual); if (!l) return ir('lotes');
  main.innerHTML = `<button class="b s" data-ir="lotes">← Lotes</button><section class="bloco"><h1>${esc(l.c)}</h1><p class="nome">${esc(l.n)}</p><dl class="dados">${[['Município', l.m], ['Gleba', l.gl], ['Trecho', l.k0 != null ? `km ${String(l.k0).replace('.', ',')} a ${String(l.k1).replace('.', ',')}` : ''], ['Estruturas', l.k0 != null ? l.e || 'nenhuma' : ''], ['Matrícula', l.k0 != null ? l.mat || 'não informada' : ''], ['Área', l.area > 0 ? String(l.area).replace('.', ',') + ' ha' : ''], ['Programado para', l.p]].filter(x => x[1]).map(x => `<div><dt>${x[0]}</dt><dd>${esc(x[1])}</dd></div>`).join('')}</dl><p>${selo(l)} <span class="chip">${esc(l.a)}</span> ${l.au ? `<span class="chip">Autorização: ${esc(l.au)}</span>` : ''}</p></section>${prioridade(l) ? '<div class="aviso"><b>Prioridade.</b> A empresa anterior já levantou este lote' + plantas(l.c) + '. Confirme se houve mudança.</div>' : ''}${COR[l.s] === 'ds' ? '<div class="aviso"><b>Não precisa de visita.</b> A Âmbar tirou este lote da programação.</div>' : ''}${l.j ? `<div class="aviso">Pode ser a mesma propriedade de ${esc(l.j)}. Confira com o proprietário.</div>` : ''}
  <button class="b" data-iniciar="cadastro">Fui atendido: fazer cadastro</button><button class="b s" data-iniciar="tentativa">Não consegui: registrar tentativa (RAI)</button>${l.lat ? `<a class="b s" style="text-align:center;text-decoration:none" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lon}">Traçar rota no Google Maps</a>` : ''}${croqui(l)}`;
}
async function telaVisitas() {
  const l = (await db.todos('visitas')).sort((a, b) => (a.inicio < b.inicio ? 1 : -1)), T = { rascunho: ['Rascunho', ''], pendente: ['Pendente', 'at'], enviada: ['Enviada', 'ok'] };
  main.innerHTML = `<h1>Visitas deste aparelho</h1><button class="b" data-enviar ${enviando ? 'disabled' : ''}>${enviando ? 'Enviando…' : 'Enviar pendentes'}</button><p class="m">Rascunho e pendente existem só neste celular. Envie todo dia.</p>${l.map(r => `<div class="cartao"><span class="topo"><b>${esc(r.lote || 'Lote fora da lista')}${r.rai ? ' · ' + esc(r.rai) : ''}</b><span class="chip ${r.erro ? 'er' : T[r.estado][1]}">${T[r.estado][0]}</span></span><span>${r.tipo === 'cadastro' ? 'Cadastro: ' + esc(r.dados.nome || 'sem nome') : 'Tentativa: ' + esc(r.dados.resultado || 'sem resultado')}</span><span class="m">${new Date(r.inicio).toLocaleString('pt-BR')}</span>${r.erro ? `<span class="m" style="color:#a01f17">${esc(r.erro)}</span>` : ''}${r.estado === 'rascunho' ? `<div class="linha"><button class="b" data-abrir="${r.id}">Continuar</button><button class="b p" data-apagar="${r.id}">Apagar</button></div>` : r.estado === 'pendente' && !r.confirmada ? `<button class="b s" data-reabrir="${r.id}">Reabrir para corrigir</button>` : r.estado === 'enviada' && r.lote ? `<button class="b s" data-lote="${esc(r.lote)}">Nova visita neste lote</button>` : ''}</div>`).join('') || '<p>Nenhuma visita ainda.</p>'}`;
}
async function telaAjustes() {
  const arqs = await db.todos('arquivos'), env = new Set((await db.todos('visitas')).filter(r => r.estado === 'enviada').map(r => r.id)), n = arqs.filter(a => env.has(a.visita)).length;
  main.innerHTML = `<h1>Ajustes</h1><section class="bloco"><p class="nome">${esc(ap.user?.nome)}</p><p class="m">${esc(ap.user?.funcao)} · versão ${VERSAO}</p><p><span class="chip ${ap.user?.status === 'Ativo' ? 'ok' : 'at'}">${esc(ap.user?.status)}</span></p></section><button class="b s" data-enviar>Verificar liberação e atualizar lotes</button><h2>Cópia de segurança</h2><p class="m">Contém dados pessoais. Guarde só em local da StenGEO.</p><div class="linha"><button class="b s" data-exportar>Baixar cópia</button><label class="b s">Restaurar cópia<input type="file" id="imp" accept=".json,application/json"></label></div><h2>Espaço</h2><p class="m">${n} arquivo(s) de visitas já enviadas continuam neste celular.</p>${n ? '<button class="b p" data-limpar>Apagar do celular os arquivos já enviados</button>' : ''}`;
  $('#imp').onchange = seguro(async e => {
    const j = JSON.parse(await e.target.files[0].text()); if (j.app !== 'stengeo-campo') throw new Error('Este arquivo não é uma cópia do app.');
    let c = 0; const tem = new Set((await db.todos('visitas')).map(x => x.id));
    for (const r of j.visitas) if (!tem.has(r.id)) { for (const a of j.arquivos.filter(a => a.visita === r.id)) await db.salvar('arquivos', a); await db.salvar('visitas', r); c++; }
    aviso(`${c} visita(s) restaurada(s). As que já existiam não foram alteradas.`); ir('visitas');
  });
}

/* ───── Formulário ───── */
const guardar = () => db.salvar('visitas', v);
const adiar = () => { clearTimeout(temporizador); temporizador = setTimeout(seguro(guardar), 400); };
function campo(c, d = v.dados) {
  const x = d[c.k], n = `name="${c.k}"`, t = `<span>${esc(c.t)}${c.req ? ' (necessário)' : ''}</span>${c.dica ? `<small class="m">${esc(c.dica)}</small>` : ''}`, sec = c.sec ? `<h2>${esc(c.sec)}</h2>` : '';
  if (c.multi || (c.op && c.op.length <= 6)) return `${sec}<fieldset class="campo" style="border:0;padding:0;margin:0"><legend class="campo" style="padding:0;font-weight:600">${t}</legend><div class="ops">${(c.multi || c.op).map(o => `<label><input type="${c.multi ? 'checkbox' : 'radio'}" ${n} value="${esc(o)}" ${(c.multi ? (x || []).includes(o) : x === o) ? 'checked' : ''}>${esc(o)}</label>`).join('')}</div></fieldset>`;
  if (c.op) return `${sec}<label class="campo">${t}<select ${n}>${op(c.op, x)}</select></label>`;
  if (c.tipo === 'area') return `${sec}<label class="campo">${t}<textarea ${n}>${esc(x)}</textarea></label>`;
  const m = { numeric: 'inputmode="numeric"', decimal: 'inputmode="decimal"', tel: 'type="tel"', date: 'type="date"' }[c.tipo] || '';
  return `${sec}<label class="campo">${t}<input ${n} ${m} value="${esc(x)}" ${c.sugere ? 'list="sug"' : ''} autocomplete="off"></label>`;
}
const formulario = (campos, d) => `<form id="f" style="display:grid;gap:16px">${campos.filter(c => visivel(c, d)).map(c => campo(c, d)).join('')}</form>`;
/** Guarda cada resposta em d. todos: os campos que podem aparecer ou sumir conforme a resposta. */
function ouvir(campos, d, todos, aoMudar) {
  $('#f').onsubmit = e => e.preventDefault();
  $('#f').oninput = e => {
    const c = campos.find(c => c.k === e.target.name), y = scrollY; if (!c) return;
    d[c.k] = c.multi ? [...$('#f').querySelectorAll(`[name="${c.k}"]:checked`)].map(i => i.value) : e.target.value; aoMudar?.(c); adiar();
    // Campo que faz outro aparecer ou sumir: apaga a resposta escondida e redesenha.
    if (c.op && todos.some(o => o.se)) { for (const o of todos) if (!visivel(o, d)) delete d[o.k]; telaForm().then(() => { scrollTo(0, y); $(`#f [name="${c.k}"]:checked, #f select[name="${c.k}"]`)?.focus({ preventScroll: true }); }); }
  };
}
/* Listas: edificações, árvores e plantações. Cada ficha guarda o id das próprias fotos, que são arquivos comuns da visita. */
function listaHtml(l, arqs) {
  const it = v.dados[l.k] || [];
  return `<p class="m">${esc(l.dica)}</p>${it.map((x, n) => { const f = arqs.find(a => Object.values(x.fotos || {}).includes(a.id)), q = l.cantos ? `${(x.pontos || []).length} canto(s) no GPS` : l.gps ? (x.lat != null ? 'GPS marcado' : 'sem GPS') : ''; return `<button class="cartao item" data-ficha="${n}">${f ? `<img alt="" src="${f.data}">` : ''}<span><b>${esc(nomeItem(l, x, n))}</b><span class="m">${[Object.keys(x.fotos || {}).length + ' foto(s)', q].filter(Boolean).join(' · ')}</span></span></button>`; }).join('')}<button class="b ${it.length ? 's' : ''}" data-nova>Adicionar ${esc(l.um.toLowerCase())}</button>`;
}
function telaFicha(l, arqs, topo) {
  const x = v.dados[l.k][ficha], ponto = (p, i) => `<li>P${i + 1}: ${p.lat}, ${p.lng} <span class="m">± ${p.acc} m</span></li>`;
  main.innerHTML = `${topo}<h2>${esc(l.um)} ${ficha + 1}</h2>${l.sugere ? `<datalist id="sug">${Object.keys(l.sugere).map(s => `<option value="${esc(s)}">`).join('')}</datalist>` : ''}${formulario(l.campos.map(c => (l.sugere && c.k === l.nome ? { ...c, sugere: 1 } : c)), x)}
  ${l.gps ? `<h2>Posição</h2><button class="b ${x.lat != null ? 's' : ''}" data-marcar>${x.lat != null ? 'Marcar GPS de novo' : 'Marcar GPS aqui'}</button><p class="m">${x.lat != null ? `${x.lat}, ${x.lng} · precisão ± ${x.acc} m` : 'Fique ao lado do tronco.'}</p>` : ''}
  ${l.cantos ? `<h2>Cantos da construção</h2><p class="m">Vá a cada canto, em sequência, e marque o GPS. São pelo menos 3 cantos para desenhar.</p><ol class="cantos">${(x.pontos || []).map(ponto).join('')}</ol><div class="linha"><button class="b" data-marcar>Marcar canto P${(x.pontos || []).length + 1}</button>${(x.pontos || []).length ? '<button class="b s" data-desfazer>Apagar o último</button>' : ''}</div>` : ''}
  <h2>Fotos</h2><div class="arqs">${l.fotos.map(([s, t]) => { const a = arqs.find(a => a.id === x.fotos?.[s]); return a ? `<figure><img alt="${esc(t)}" src="${a.data}"><figcaption>${esc(t)}</figcaption><button data-remover="${a.id}">Remover</button></figure>` : `<figure class="vaga"><figcaption>${esc(t)}</figcaption><label>Tirar foto<input type="file" accept="image/*" capture="environment" data-foto="camera" data-vaga="${s}"></label><label>Da galeria<input type="file" accept="image/*" data-foto="galeria" data-vaga="${s}"></label></figure>`; }).join('')}</div>
  <div class="linha"><button class="b p" data-excluir>Remover ${esc(l.um.toLowerCase())}</button><button class="b" data-pronto>Pronto</button></div>`;
  ouvir(l.campos, x, l.campos, c => {
    const s = c.k === l.nome && l.sugere?.[x[c.k]]; if (!s) return;
    // Nome conhecido: completa os outros nomes, sem apagar o que foi digitado à mão.
    for (const k in s) if (!x[k] || Object.values(l.sugere).some(o => o[k] === x[k])) { x[k] = s[k]; const i = $(`#f [name="${k}"]`); if (i) i.value = s[k]; }
  });
}
/** Tira das fichas a referência a uma foto apagada. */
const soltarFoto = id => { for (const l of LISTAS) for (const x of v.dados[l.k] || []) for (const s in x.fotos) if (x.fotos[s] === id) delete x.fotos[s]; };
async function telaForm() {
  const E = etapas(v.tipo), ult = etapa === E.length, arqs = await db.arquivosDe(v.id);
  const topo = `<div class="linha"><button class="b s" data-sair>Salvar e sair</button></div><h1>${v.tipo === 'cadastro' ? 'Cadastro' : 'Tentativa de acesso'} · ${esc(v.lote || 'lote fora da lista')}</h1><div class="passos">${[...E, 0].map((_, i) => `<button data-etapa="${i}" class="${i <= etapa ? 'on' : ''}" aria-label="Etapa ${i + 1}"></button>`).join('')}</div>`;
  const l = E[etapa]?.lista;
  if (l && ficha != null && !v.dados[l.k]?.[ficha]) ficha = null;
  if (l && ficha != null) return telaFicha(l, arqs, topo);
  if (!ult) {
    main.innerHTML = `${topo}<h2>${etapa + 1}. ${esc(E[etapa].titulo)}</h2>${l ? listaHtml(l, arqs) : ''}${formulario(E[etapa].campos, v.dados)}<div class="linha">${etapa ? `<button class="b s" data-etapa="${etapa - 1}">Voltar</button>` : ''}<button class="b" data-etapa="${etapa + 1}">Avançar</button></div>`;
    ouvir(E[etapa].campos, v.dados, E.flatMap(p => p.campos));
    return;
  }
  const imp = impedimentos(v, arqs), br = emBranco(v), le = lembretes(v, arqs), rot = rotulos(v.dados);
  main.innerHTML = `${topo}<h2>${etapa + 1}. GPS, fotos e documentos</h2><button class="b ${v.geo ? 's' : ''}" data-gps>${v.geo ? 'Capturar GPS de novo' : 'Capturar GPS'}</button><p class="m">${v.geo ? `${v.geo.lat}, ${v.geo.lng} · precisão ± ${v.geo.acc} m` : 'Fique no imóvel ou no ponto da tentativa.'}</p>${v.geo ? '' : `<label><input type="checkbox" id="sg" ${v.semGps ? 'checked' : ''}> Não há sinal de GPS aqui</label>`}
  <h2>Fotos</h2><label class="campo"><span>O que a foto mostra</span><select id="tf">${op(FOTOS, v.tf || (v.tipo === 'cadastro' ? FOTOS[0] : 'Evidência da tentativa'))}</select></label><div class="linha"><label class="b">Tirar foto<input type="file" accept="image/*" capture="environment" data-foto="camera"></label><label class="b s">Da galeria<input type="file" accept="image/*" multiple data-foto="galeria"></label></div>
  <h2>Documentos</h2><label class="campo"><span>Tipo do documento</span><select id="td">${op(DOCS, v.td)}</select></label><div class="linha"><label class="b">Fotografar página<input type="file" accept="image/*" capture="environment" data-doc></label><label class="b s">Anexar PDF ou imagem<input type="file" accept="application/pdf,image/*" multiple data-doc></label></div>
  <div class="arqs">${arqs.map(a => `<figure>${a.data.startsWith('data:image') ? `<img alt="${esc(a.tipo)}" src="${a.data}">` : '<div class="pdf">PDF</div>'}<figcaption>${esc(rot[a.id] || a.tipo)}</figcaption><button data-remover="${a.id}">Remover</button></figure>`).join('')}</div>
  <h2>Revisão</h2>${imp.length ? `<div class="aviso"><b>Falta para concluir:</b><br>${imp.map(i => `<button class="b s" style="margin-top:8px;width:100%" data-etapa="${i.etapa}" ${i.item != null ? `data-item="${i.item}"` : ''}>${esc(i.texto)}</button>`).join('')}</div>` : ''}${br.length ? `<p class="m">Em branco na ficha da Âmbar: ${esc(br.join(', '))}. Dá para concluir, mas a ficha fica incompleta.</p>` : ''}${le.map(t => `<p class="m">${esc(t)}</p>`).join('')}<div class="linha"><button class="b s" data-etapa="${etapa - 1}">Voltar</button><button class="b" data-concluir ${imp.length ? 'disabled' : ''}>Concluir visita</button></div>`;
  $('#tf').onchange = e => { v.tf = e.target.value; adiar(); }; $('#td').onchange = e => { v.td = e.target.value; adiar(); };
  if ($('#sg')) $('#sg').onchange = e => { v.semGps = e.target.checked; adiar(); telaForm(); };
}
async function iniciar(tipo, lote) {
  const l = lotes.find(x => x.c === lote);
  v = { id: uuid(), tipo, lote: lote || '', num: base?.num || '', estado: 'rascunho', inicio: new Date().toISOString(), geo: null, dados: {} };
  if (l?.m && /\/(RO|AM)$/.test(l.m)) v.dados.municipio = l.m;
  if (l?.n && tipo === 'cadastro') v.dados.denominacao = l.n;
  if (l?.va && tipo === 'cadastro') v.dados.anterior = 'Sim'; // abre a conferência com a empresa anterior
  await guardar(); etapa = 0; ficha = null; ir('form');
  gps().then(g => { if (v && !v.geo && !v.semGps && Date.now() - Date.parse(v.inicio) < 60000) { v.geo = g; adiar(); } }).catch(() => {});
}
async function anexar(input) {
  const doc = 'doc' in input.dataset, vaga = input.dataset.vaga, l = vaga && etapas(v.tipo)[etapa].lista, x = l && v.dados[l.k][ficha];
  // O carimbo da foto não leva o número da ficha, que muda se outra for removida.
  const tipo = l ? (l.fotos.length > 1 ? `${l.um} - ${l.fotos.find(f => f[0] === vaga)[1]}` : l.um) : $(doc ? '#td' : '#tf').value, origem = doc ? 'documento' : input.dataset.foto, atual = v;
  if (!tipo) throw new Error(doc ? 'Escolha primeiro o tipo do documento.' : 'Escolha primeiro o que a foto mostra.');
  aviso('Preparando arquivo…');
  for (const f of [...input.files]) {
    const r = f.type === 'application/pdf' ? await lerPdf(f) : await prepararFoto(f, { lote: atual.lote, tipo, geo: x?.lat != null ? x : atual.geo, origem, carimbo: !doc }), id = uuid();
    if (r.geo) r.geo = { lat: r.geo.lat, lng: r.geo.lng, acc: r.geo.acc, at: r.geo.at };
    await db.salvar('arquivos', { id, visita: atual.id, classe: doc ? 'documento' : 'foto', tipo, origem, ...r });
    if (x) { (x.fotos ??= {})[vaga] = id; await db.salvar('visitas', atual); }
  }
  aviso('Arquivo salvo no aparelho.'); if (v === atual && tela === 'form') { const y = scrollY; await telaForm(); scrollTo(0, y); }
}
document.addEventListener('change', seguro(async e => { if (e.target.matches('[data-foto],[data-doc]') && e.target.files.length) await anexar(e.target); }));
document.addEventListener('click', seguro(async e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
  if ('ir' in d) ir(d.ir);
  else if ('enviar' in d) await enviar(true);
  else if ('perto' in d) { b.disabled = true; b.textContent = 'Buscando GPS…'; try { await gps(); } finally { telaLotes(); } }
  else if ('filtro' in d) { filtro = d.filtro; const x = $('.filtros').scrollLeft; await telaLotes(); $('.filtros').scrollLeft = x; }
  else if ('novo' in d) { loteAtual = ''; main.innerHTML = '<button class="b s" data-ir="lotes">← Lotes</button><h1>Lote fora da lista</h1><p>Use para posse ou imóvel sem parcela SIGEF. O código (NCII-L…) é dado pelo sistema quando a visita chega ao Google.</p><button class="b" data-iniciar="cadastro">Fui atendido: fazer cadastro</button><button class="b s" data-iniciar="tentativa">Não consegui: registrar tentativa (RAI)</button>'; }
  else if ('lote' in d) { loteAtual = d.lote; if (!lotes.some(l => l.c === d.lote)) throw new Error('Este lote ainda não está na lista. Atualize os lotes em Ajustes.'); ir('lote'); }
  else if ('iniciar' in d) await iniciar(d.iniciar, loteAtual);
  else if ('etapa' in d) { clearTimeout(temporizador); await guardar(); etapa = +d.etapa; ficha = d.item ? +d.item : null; scrollTo(0, 0); await telaForm(); }
  else if ('nova' in d) { const k = etapas(v.tipo)[etapa].lista.k; ficha = (v.dados[k] ??= []).push({}) - 1; await guardar(); scrollTo(0, 0); await telaForm(); }
  else if ('ficha' in d) { ficha = +d.ficha; scrollTo(0, 0); await telaForm(); }
  else if ('pronto' in d) { clearTimeout(temporizador); await guardar(); ficha = null; scrollTo(0, 0); await telaForm(); }
  else if ('marcar' in d) {
    const l = etapas(v.tipo)[etapa].lista, x = v.dados[l.k][ficha], atual = v; b.disabled = true; b.textContent = 'Buscando GPS…';
    try { const g = await gps(); l.cantos ? (x.pontos ??= []).push(g) : Object.assign(x, g); await db.salvar('visitas', atual); } finally { if (v === atual && tela === 'form') { const y = scrollY; await telaForm(); scrollTo(0, y); } }
  }
  else if ('desfazer' in d) { v.dados[etapas(v.tipo)[etapa].lista.k][ficha].pontos.pop(); await guardar(); const y = scrollY; await telaForm(); scrollTo(0, y); }
  else if ('excluir' in d) {
    const l = etapas(v.tipo)[etapa].lista, x = v.dados[l.k][ficha];
    if (!Object.keys(x).length || confirm(`Remover esta ficha e as fotos dela?`)) { clearTimeout(temporizador); v.dados[l.k].splice(ficha, 1); if (!v.dados[l.k].length) delete v.dados[l.k]; await guardar(); for (const id of Object.values(x.fotos || {})) await db.apagar('arquivos', id); ficha = null; scrollTo(0, 0); await telaForm(); }
  }
  else if ('sair' in d) { clearTimeout(temporizador); await guardar(); v = null; ir('visitas'); }
  else if ('gps' in d) { b.disabled = true; b.textContent = 'Buscando GPS…'; try { v.geo = await gps(); v.semGps = false; await guardar(); } finally { const y = scrollY; await telaForm(); scrollTo(0, y); } }
  else if ('remover' in d) { if (confirm('Remover este arquivo da visita?')) { soltarFoto(d.remover); await guardar(); await db.apagar('arquivos', d.remover); const y = scrollY; await telaForm(); scrollTo(0, y); } }
  else if ('concluir' in d) {
    clearTimeout(temporizador); if (impedimentos(v, await db.arquivosDe(v.id)).length) return telaForm();
    const rot = rotulos(v.dados); for (const a of await db.arquivosDe(v.id)) if (rot[a.id] && a.tipo !== rot[a.id]) await db.salvar('arquivos', { ...a, tipo: rot[a.id] });
    Object.assign(v, { estado: 'pendente', fim: new Date().toISOString(), receipt: uuid() }); await guardar(); v = null; ir('visitas'); aviso('Visita concluída e salva no aparelho.'); enviar();
  }
  else if ('abrir' in d) { v = await db.ler('visitas', d.abrir); etapa = 0; ficha = null; ir('form'); }
  else if ('reabrir' in d) { if (enviando) throw new Error('Espere o envio terminar.'); const r = await db.ler('visitas', d.reabrir); if (r.estado !== 'pendente' || r.confirmada) return ir('visitas'); delete r.erro; r.estado = 'rascunho'; await db.salvar('visitas', r); v = r; etapa = 0; ficha = null; ir('form'); }
  else if ('apagar' in d) { if (confirm('Apagar este rascunho e as fotos dele? Não dá para desfazer.')) { for (const a of await db.arquivosDe(d.apagar)) await db.apagar('arquivos', a.id); await db.apagar('visitas', d.apagar); ir('visitas'); } }
  else if ('exportar' in d) { const u = URL.createObjectURL(new Blob([JSON.stringify({ app: 'stengeo-campo', em: new Date().toISOString(), visitas: await db.todos('visitas'), arquivos: await db.todos('arquivos') })], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = `copia-stengeo-campo-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
  else if ('limpar' in d) { if (confirm('Apagar deste celular as fotos e os documentos já confirmados pelo Google?')) { const ok = new Set((await db.todos('visitas')).filter(r => r.estado === 'enviada').map(r => r.id)); for (const a of await db.todos('arquivos')) if (a.enviado && ok.has(a.visita)) await db.apagar('arquivos', a.id); ir('ajustes'); } }
}));

/* ───── Início ───── */
addEventListener('online', () => { rede(); enviar(); });
addEventListener('offline', rede);
seguro(async () => {
  ap = (await db.get('aparelho')) || { id: uuid() }; await db.set('aparelho', ap);
  base = await db.get('base'); montarLotes(); await desenhar(); navigator.storage?.persist?.(); enviar(); setInterval(enviar, 120000);
  if ('serviceWorker' in navigator) {
    const r = await navigator.serviceWorker.register('./sw.js').catch(() => { throw new Error('O uso sem internet ainda não ficou pronto. Reabra o app com internet antes de ir a campo.'); }), mostrar = () => { if (r.waiting && navigator.serviceWorker.controller) $('#nova').hidden = false; };
    mostrar(); r.addEventListener('updatefound', () => r.installing?.addEventListener('statechange', mostrar));
    let pediu = false; $('#atualizar').onclick = async () => { if (v) await guardar(); pediu = true; r.waiting?.postMessage('ativar'); };
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (pediu) location.reload(); });
  }
})();
