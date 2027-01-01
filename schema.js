// Perguntas do formulário. As chaves (k) têm de ser as mesmas de CAMPOS_CADASTRO, CAMPOS_FLORESTAL, CAMPOS_TENTATIVA e ITENS em Codigo.gs.
import { ARVORES, CULTURAS } from './especies.js';
const SN = ['Sim', 'Não'];
const se = (k, ...v) => d => v.includes(d[k]);
const recusou = d => d.autorizacao === 'Recusada' || /^(Recusa|Terceiro)/.test(d.resultado || '');
const TESTEMUNHAS = [1, 2].flatMap(n => [
  { k: `test${n}Nome`, t: `Testemunha ${n}: nome`, se: recusou, sec: n === 1 ? 'Testemunhas da recusa' : '' },
  { k: `test${n}Doc`, t: 'Documento (tipo e nº)', se: recusou }, { k: `test${n}Contato`, t: 'Contato', se: recusou, tipo: 'tel' }]);
// CPF na recusa (relatório 7.2) e testemunhas da autorização (7.9): só no cadastro.
const TEST_CPF = TESTEMUNHAS.flatMap(c => (/Contato$/.test(c.k) ? [{ k: c.k.replace('Contato', 'Cpf'), t: 'CPF', se: recusou, tipo: 'numeric' }, c] : [c]));
const naoRecusou = se('autorizacao', 'Assinada', 'Pendente');
const TEST_AUT = [1, 2].flatMap(n => [
  { k: `aut${n}Nome`, t: `Testemunha ${n}: nome`, se: naoRecusou, sec: n === 1 ? 'Testemunhas da autorização' : '', dica: n === 1 ? 'Vão no documento 7.9. Se não houve testemunha, deixe em branco.' : '' },
  { k: `aut${n}Rg`, t: 'RG', se: naoRecusou }, { k: `aut${n}Cpf`, t: 'CPF', se: naoRecusou, tipo: 'numeric' }]);
export const FUNCOES = ['Cadastrador', 'Topógrafo', 'Engenheiro florestal', 'Engenheiro', 'Geólogo', 'Coordenação', 'Outro'];
/** Só o engenheiro florestal faz os anexos 7.6 e 7.7. Vale também para a função antiga, Florestal / botânico. */
export const eFlorestal = u => /florest/i.test(u?.funcao || '');
export const SEM_GPS = ['Mata fechada, chuva forte ou sem sinal', 'Dentro de construção', 'Localização do celular com defeito', 'Atendimento longe do imóvel', 'Outro motivo'];
export const TIPOS = { cadastro: 'Cadastro', tentativa: 'Tentativa de acesso', florestal: 'Levantamento florestal' };
export const MUNICIPIOS = ['Porto Velho/RO', 'Canutama/AM', 'Humaitá/AM'];
export const DOC_AUTORIZACAO = 'Autorização de passagem assinada';
export const FOTOS = ['Frente do imóvel', 'Acesso', 'Placa ou identificação', 'Benfeitoria', 'Plantação ou vegetação', 'Divisa ou marco', 'Evidência da tentativa', 'Outra'];
export const DOCS = [DOC_AUTORIZACAO, 'Ficha de cadastro assinada', 'Relatório de visita assinado', 'RTA assinado', 'RG / CPF', 'Documento do imóvel', 'CCIR / ITR / CAR', 'Inventário ou óbito', 'Documento de herdeiro', 'Outro documento'];
// * = obrigatório no modelo da Âmbar. O app deixa concluir sem ele, mas a ficha fica como incompleta. req = o app não conclui sem.
// Primeira etapa do cadastro: confirmar o lote da lista, ou dizer por que ele é novo.
export const LOCAL = { titulo: 'Confirmar o lote', local: true, campos: [
  { k: 'noLocal', t: 'É este o lote?', req: 1, op: ['Sim, estou no lote', 'Sim, mas o atendimento é em outro lugar'], dica: 'Confira o GPS, a placa e pergunte ao ocupante. Se não for este, toque em Escolher outro lote.' }] };
export const NOVO = { titulo: 'Lote novo', limites: true, campos: [
  { k: 'motivoNovo', t: 'Por que é um lote novo?', req: 1, op: ['Nenhum lote da lista fica neste local', 'O terreno foi dividido', 'O imóvel e o dono não batem com o lote da lista', 'Outro motivo'] }] };
export const CADASTRO = [
  { titulo: 'Ocupante', anexo: '7.1 Ficha de cadastro', campos: [
    { k: 'nome', t: 'Nome completo*', req: 1 }, { k: 'nascimento', t: 'Data de nascimento*', tipo: 'date' }, { k: 'nacionalidade', t: 'Nacionalidade' },
    { k: 'docIdentidade', t: 'Documento de identidade*' }, { k: 'cpf', t: 'CPF ou CNPJ*', tipo: 'numeric' }, { k: 'telefone', t: 'Telefone*', tipo: 'tel' },
    { k: 'estadoCivil', t: 'Estado civil*', op: ['Solteiro(a)', 'Casado(a)', 'União estável', 'Divorciado(a)', 'Viúvo(a)'] },
    { k: 'regime', t: 'Regime*', op: ['Comunhão de bens', 'Separação de bens', 'União estável'], se: se('estadoCivil', 'Casado(a)', 'União estável') },
    { k: 'conjuge', t: 'Nome do cônjuge*', se: se('estadoCivil', 'Casado(a)', 'União estável') },
    { k: 'relacao', t: 'Relação com o imóvel*', op: ['Proprietário', 'Posseiro', 'Foreiro', 'Arrendatário', 'Inventariante', 'Outros'] }, { k: 'relacaoOutros', t: 'Qual relação?', se: se('relacao', 'Outros') },
    { k: 'heranca', t: 'É caso de herança?', op: SN }, { k: 'inventario', t: 'Há inventário?', op: SN, se: se('heranca', 'Sim') }, { k: 'herdeiros', t: 'Quantidade de herdeiros diretos', tipo: 'numeric', se: se('heranca', 'Sim') }] },
  { titulo: 'Imóvel', anexo: '7.1 Ficha de cadastro', campos: [
    { k: 'denominacao', t: 'Nome da propriedade' }, { k: 'endereco', t: 'Endereço*', tipo: 'area', dica: 'Rodovia, km, ponto de referência, comunidade' },
    { k: 'municipio', t: 'Município', op: MUNICIPIOS }, { k: 'comunidade', t: 'Localidade ou comunidade' }, { k: 'situacao', t: 'Situação do imóvel*', op: ['Zona rural', 'Zona urbana', 'Urbano/rural', 'Área urbana', 'Outros'] },
    { k: 'docsImovel', t: 'Documentos do imóvel*', multi: ['Matrícula', 'Escritura', 'Título ou contrato INCRA', 'ITR', 'CCIR', 'CAR', 'Recibo de compra e venda', 'Declaração de posse', 'Outros', 'Nenhum'] },
    { k: 'cartorio', t: 'Cartório' }, { k: 'comarca', t: 'Comarca' }, { k: 'registro', t: 'Registro / matrícula nº' }, { k: 'livro', t: 'Livro' }, { k: 'folhas', t: 'Folhas' },
    { k: 'areaTotal', t: 'Área total do imóvel (ha)*', tipo: 'decimal', dica: 'Conforme o documento' }, { k: 'possuiCar', t: 'Possui CAR?', op: SN }, { k: 'numeroCar', t: 'Número do CAR', se: se('possuiCar', 'Sim') },
    { k: 'confFrente', t: 'Frente', sec: 'Confrontantes' }, { k: 'confFundos', t: 'Fundos' }, { k: 'confDireita', t: 'Lado direito' }, { k: 'confEsquerda', t: 'Lado esquerdo' }] },
  { titulo: 'Relato da visita', anexo: '7.2 Relatório de visita', campos: [
    { k: 'confere', t: 'Os dados da empresa anterior continuam iguais?', op: ['Sim', 'Não, algo mudou'], se: se('anterior', 'Sim'), dica: 'Este lote já foi visitado antes. Confira com o ocupante o nome e os documentos.' }, { k: 'confereObs', t: 'O que mudou?', tipo: 'area', se: se('confere', 'Não, algo mudou') },
    { k: 'relato', t: 'Relato da visita', req: 1, tipo: 'area', dica: 'Como foi, da recepção até a assinatura' },
    { k: 'situacaoDocumental', t: 'Situação dos documentos', op: ['Completa', 'Parcial', 'Não apresentada'] }, { k: 'docsPendentes', t: 'Quais documentos faltam?', tipo: 'area', se: se('situacaoDocumental', 'Parcial', 'Não apresentada') },
    { k: 'duvidas', t: 'Dúvidas que não pôde responder', tipo: 'area' },
    { k: 'resistencia', t: 'Houve resistência ou ameaça?', op: SN }, { k: 'resistenciaObs', t: 'O que aconteceu?', tipo: 'area', se: se('resistencia', 'Sim') }] },
  { titulo: 'Autorização de passagem', anexo: '7.9 Autorização de passagem', campos: [
    { k: 'autorizacao', t: 'Autorização de passagem', req: 1, op: ['Assinada', 'Pendente', 'Recusada'], dica: 'Só vale assinada. Se foi assinada, anexe o documento na próxima etapa. Autorização verbal é pendente.' }, ...TEST_CPF, ...TEST_AUT,
    { k: 'ciencia', t: 'O ocupante foi informado sobre o uso dos dados?', op: SN, dica: 'LGPD: os dados servem só à constituição da servidão da linha' }] }
];
// Anexos 7.6 e 7.7: só o engenheiro florestal.
export const FLORESTAL = [
  { titulo: 'Acesso, terreno e faixa', anexo: '7.6 e 7.7 Benfeitorias', campos: [
    { k: 'referencia', t: 'Ponto de referência', tipo: 'area', dica: 'Ex.: ao lado da escola, depois da ponte' }, { k: 'acesso', t: 'Como se chega ao imóvel', tipo: 'area', dica: 'Estrada ou ramal, distância, condição da via e vegetação na chegada' },
    { k: 'terrenoFormato', t: 'Formato e relevo', tipo: 'area', sec: 'Terreno', dica: 'Ex.: terreno retangular e plano' }, { k: 'terrenoCerca', t: 'Cercas e muros', tipo: 'area', dica: 'Ex.: cercado com arame liso' },
    { k: 'terrenoCriacao', t: 'Criação e plantio', tipo: 'area', dica: 'Ex.: criação de gado e plantio de mandioca' }, { k: 'terrenoLazer', t: 'Lazer', tipo: 'area', dica: 'Quadra, campo, piscina. Se não houver, escreva que não há' },
    { k: 'benfeitorias', t: 'O que existe na faixa?', sec: 'Benfeitorias', multi: ['Edificação', 'Cerca', 'Curral', 'Poço', 'Plantação', 'Frutíferas', 'Nenhuma'] }, { k: 'benfeitoriasObs', t: 'Descrição das benfeitorias', tipo: 'area' }] },
  { titulo: 'Edificações na faixa', anexo: '7.7 Benfeitoria não reprodutiva', campos: [], lista: { k: 'edificacoes', um: 'Edificação', artigo: 'a', dica: 'Casa, casa de farinha, galpão, curral, poço. Uma ficha para cada construção. Se não houver, avance.', nome: 'tipo', cantos: true,
    fotos: [['frente', 'Frente'], ['fundo', 'Fundo'], ['direita', 'Lateral direita'], ['esquerda', 'Lateral esquerda'], ['superior', 'Vista superior (drone)'], ['interna1', 'Interna 1'], ['interna2', 'Interna 2'], ['interna3', 'Interna 3']],
    campos: [{ k: 'tipo', t: 'O que é', req: 1, dica: 'Ex.: casa residencial, casa de farinha, galpão' }, { k: 'uso', t: 'Uso', op: ['Residencial', 'Comercial', 'Outros'] }, { k: 'usoOutros', t: 'Qual uso?', se: se('uso', 'Outros') },
      { k: 'material', t: 'Material', op: ['Alvenaria', 'Madeira', 'Mista', 'Outro'] }, { k: 'materialOutro', t: 'Qual material?', se: se('material', 'Outro') },
      { k: 'padrao', t: 'Padrão de acabamento', op: ['Baixo', 'Médio', 'Alto'] }, { k: 'idade', t: 'Idade', dica: 'Ex.: 10 anos' }, { k: 'estado', t: 'Estado de conservação', op: ['Novo', 'Regular', 'Reparos simples', 'Reparos importantes', 'Sem valor'] },
      { k: 'area', t: 'Área construída (m²)', tipo: 'decimal', sec: 'Medidas' }, { k: 'frente', t: 'Frente (m)', tipo: 'decimal' }, { k: 'fundo', t: 'Fundo (m)', tipo: 'decimal' },
      { k: 'parteMadeira', t: 'Parte em madeira (m²)', tipo: 'decimal', se: se('material', 'Mista') }, { k: 'parteAlvenaria', t: 'Parte em alvenaria (m²)', tipo: 'decimal', se: se('material', 'Mista') }, { k: 'obs', t: 'Observações', tipo: 'area' }] } },
  { titulo: 'Árvores na faixa', anexo: '7.6 Benfeitoria reprodutiva', campos: [], lista: { k: 'arvores', um: 'Árvore', artigo: 'a', dica: 'Uma ficha por árvore. Fique ao lado do tronco ao marcar o GPS. Se não houver, avance.', nome: 'vulgar', gps: true, sugere: ARVORES, fotos: [['foto', 'Foto da árvore']],
    campos: [{ k: 'vulgar', t: 'Nome comum', req: 1 }, { k: 'cientifico', t: 'Nome científico' }, { k: 'familia', t: 'Família' }, { k: 'dap', t: 'DAP (cm)', tipo: 'decimal', dica: 'Diâmetro do tronco a 1,30 m do chão' }, { k: 'altura', t: 'Altura (m)', tipo: 'decimal' }, { k: 'corte', t: 'Precisa cortar?', op: ['SIM', 'NÃO'] }] } },
  { titulo: 'Plantações na faixa', anexo: '7.6 Benfeitoria reprodutiva', lista: { k: 'culturas', um: 'Plantação', artigo: 'a', dica: 'Uma ficha para cada cultura atingida. Se não houver, avance.', nome: 'especie', sugere: CULTURAS, fotos: [['foto', 'Foto da plantação']],
    campos: [{ k: 'especie', t: 'Cultura', req: 1 }, { k: 'popular', t: 'Nome popular na região' }, { k: 'cientifico', t: 'Nome científico' }, { k: 'estagio', t: 'Estágio de desenvolvimento', op: ['Inicial', 'Intermediário', 'Avançado'] }, { k: 'ciclo', t: 'Ciclo', op: ['Anual', 'Semiperene', 'Perene'] },
      { k: 'area', t: 'Área atingida (m²)', tipo: 'decimal' }, { k: 'qtd', t: 'Quantidade de plantas', tipo: 'numeric' }, { k: 'prod', t: 'Produtividade estimada (kg/ha)', tipo: 'numeric' }, { k: 'obs', t: 'Observações', tipo: 'area' }] },
    campos: [{ k: 'irrigacao', t: 'Atinge sistema de irrigação?', op: SN, sec: 'Impactos na propriedade' }, { k: 'acessoAfetado', t: 'Afeta o acesso à área?', op: SN }, { k: 'outrosImpactos', t: 'Outros impactos', tipo: 'area', dica: 'Ex.: cerca interna a remanejar' }] }
];
export const TENTATIVA = [
  { titulo: 'Tentativa', campos: [
    { k: 'resultado', t: 'O que aconteceu?', req: 1, op: ['Proprietário/ocupante ausente', 'Proprietário/ocupante não localizado', 'Recusa de atendimento/conversa', 'Recusa de entrada na propriedade', 'Acesso físico inviável', 'Imóvel fechado / sem ocupante aparente', 'Terceiro impediu ou restringiu o acesso', 'Proprietário solicitou reagendamento', 'Aguardando autorização ou documento', 'Condição climática / risco à equipe', 'Acesso realizado parcialmente', 'Outro'] },
    { k: 'resultadoOutro', t: 'Qual?', se: se('resultado', 'Outro') }, { k: 'narrativa', t: 'Narrativa dos fatos', req: 1, tipo: 'area', dica: 'Só fatos observados: abordagem, pessoas contatadas, condições e motivo' }, ...TESTEMUNHAS] },
  { titulo: 'Propriedade e providências', campos: [
    { k: 'proprietario', t: 'Proprietário ou ocupante' }, { k: 'contato', t: 'Telefone', tipo: 'tel' }, { k: 'municipio', t: 'Município', op: MUNICIPIOS }, { k: 'comunidade', t: 'Localidade ou comunidade' }, { k: 'endereco', t: 'Endereço ou referência', tipo: 'area' }, { k: 'integrantes', t: 'Demais integrantes da equipe' },
    { k: 'providencias', t: 'Providências', sec: 'Encaminhamento', multi: ['Nova tentativa', 'Contato telefônico', 'Reagendamento', 'Comunicar à Âmbar', 'Solicitar apoio da contratante'] },
    { k: 'providenciaDetalhe', t: 'Providência adotada ou contato realizado', tipo: 'area' }, { k: 'dataRetorno', t: 'Data prevista para retorno', tipo: 'date' }, { k: 'responsavelAcao', t: 'Responsável pela próxima ação' }, { k: 'prazoDependencia', t: 'Prazo ou dependência' }] }
];
/** Listas do levantamento florestal: edificações, árvores e plantações. */
export const LISTAS = FLORESTAL.filter(p => p.lista).map(p => p.lista);
// Cadastro começado no app 1.10 ou antes, com fichas de benfeitoria: continua mostrando tudo, para nada sumir.
const antigo = d => LISTAS.some(l => d[l.k]?.length) || FLORESTAL.some(p => p.campos.some(c => d[c.k]?.length));
export const etapas = v => (v.tipo === 'tentativa' ? TENTATIVA : v.tipo === 'florestal' ? FLORESTAL : [...(v.novo ? [NOVO] : v.base ? [LOCAL] : []), ...CADASTRO, ...(antigo(v.dados) ? FLORESTAL : [])]);
export const nomeItem = (l, i, n) => `${l.um} ${n + 1}${i[l.nome] ? ' - ' + i[l.nome] : ''}`;
/** Nomes dos arquivos das fotos de cada ficha: { id do arquivo: 'Edificação 1 - Frente' }. */
export const rotulos = d => Object.fromEntries(LISTAS.flatMap(l => (d[l.k] || []).flatMap((i, n) => l.fotos.filter(f => i.fotos?.[f[0]]).map(f => [i.fotos[f[0]], l.fotos.length > 1 ? `${l.um} ${n + 1} - ${f[1]}` : nomeItem(l, i, n).slice(0, 80)]))));
/* ───── Áudio das descrições ─────
   v.falas = { id do arquivo: { k, e, s } }. k: campo, ou lista.uid.campo quando é de uma ficha. s: segundos.
   e: 'falta' (ainda sem texto), 'vazio' (não deu para entender), 'auto' (texto feito do áudio, a conferir), 'ok' (conferido). */
export function alvoDe(v, k) {
  const p = k.split('.');
  if (p.length === 1) { const c = etapas(v).flatMap(e => e.campos).find(c => c.k === k); return c && { d: v.dados, k, c, t: c.t.replace('*', ''), n: k }; }
  const l = LISTAS.find(l => l.k === p[0]), n = (v.dados[p[0]] || []).findIndex(x => x.uid === p[1]), c = l?.campos.find(c => c.k === p[2]);
  return n >= 0 && c ? { d: v.dados[p[0]][n], k: p[2], c, t: `${l.um} ${n + 1} - ${c.t}`, n: `${p[0]}.${n + 1}.${p[2]}` } : null;
}
/** Áudios cujo campo continua na visita. */
export const falasDe = v => Object.entries(v.falas || {}).map(([id, f]) => ({ ...f, id, a: alvoDe(v, f.k) })).filter(f => f.a && visivel(f.a.c, f.a.d));
export const temFala = (v, k) => Object.values(v.falas || {}).some(f => f.k === k);
export const nomesFalas = v => Object.fromEntries(falasDe(v).map(f => [f.id, ('Áudio - ' + f.a.t).slice(0, 80)]));
export const SEM_TEXTO = '[Áudio gravado, sem texto. Ouvir no painel.]';
/** As respostas e os áudios como vão para o Google. Campo que só tem áudio vai com um aviso no lugar do texto. */
export function paraEnvio(v) {
  const c = { ...v, dados: JSON.parse(JSON.stringify(v.dados)) }, l = falasDe(c);
  for (const f of l) if (!String(f.a.d[f.a.k] || '').trim()) f.a.d[f.a.k] = SEM_TEXTO;
  return { dados: c.dados, falas: l.map(f => ({ k: f.a.n, id: f.id, e: f.e === 'ok' || f.e === 'auto' ? f.e : 'falta' })) };
}
const etapaDe = (e, k) => Math.max(0, e.findIndex(p => p.campos.some(c => c.k === k)));
export const visivel = (c, d) => !c.se || c.se(d);
export function cpfValido(v) {
  const s = String(v).replace(/\D/g, '');
  if (s.length !== 11 || /^(\d)\1+$/.test(s)) return false;
  return [9, 10].every(n => { let t = 0; for (let i = 0; i < n; i++) t += s[i] * (n + 1 - i); return ((t * 10) % 11) % 10 === +s[n]; });
}
export function cnpjValido(v) {
  const s = String(v).replace(/\D/g, '');
  if (s.length !== 14 || /^(\d)\1+$/.test(s)) return false;
  return [12, 13].every(n => { let t = 0; for (let i = 0; i < n; i++) t += s[i] * ((n - 1 - i) % 8 + 2); return (t % 11 < 2 ? 0 : 11 - t % 11) === +s[n]; });
}
export const documentoValido = v => cpfValido(v) || cnpjValido(v);
/* ───── Dados da base, para confirmar ou substituir ─────
   v.base = { campo: [valor, fonte] } como estava na base quando a visita começou. v.conf = { campo: 'ok' | 'novo' | 'sem' }. */
export const daBase = (v, k) => v.tipo === 'cadastro' && Array.isArray(v.base?.[k]);
export const aConferir = (v, c) => daBase(v, c.k) && !v.conf?.[c.k] && visivel(c, v.dados);
/** Valor da base no formato do campo: lista vira opções marcadas. */
export const valorBase = (v, c) => (c.multi ? v.base[c.k][0].split(', ').filter(o => c.multi.includes(o)) : v.base[c.k][0]);
/** CPF, CNPJ e telefone ganham pontos e traços quando a pessoa sai do campo. Fora do tamanho certo, fica como foi digitado. */
export function mascara(k, v) {
  const s = String(v ?? '').replace(/\D/g, ''), m = (t, r) => s.replace(t, r);
  if (/[a-z]/i.test(v ?? '')) return v;
  if (k === 'cpf' && s.length === 14) return m(/(..)(...)(...)(....)(..)/, '$1.$2.$3/$4-$5');
  if (/cpf$/i.test(k)) return s.length === 11 ? m(/(...)(...)(...)(..)/, '$1.$2.$3-$4') : v;
  return s.length === 11 ? m(/(..)(.....)(....)/, '($1) $2-$3') : s.length === 10 ? m(/(..)(....)(....)/, '($1) $2-$3') : v;
}
const igualBase = (k, a, b) => a === b || (['cpf', 'telefone'].includes(k) && a.replace(/\D/g, '') === b.replace(/\D/g, '') && /\d/.test(a));
/** Substituído pelo mesmo valor é conferido. */
export function acertarConf(v) { for (const c of etapas(v).flatMap(p => p.campos)) if (v.conf?.[c.k] === 'novo' && daBase(v, c.k) && igualBase(c.k, [].concat(v.dados[c.k] ?? '').join(', ').trim(), v.base[c.k][0])) v.conf[c.k] = 'ok'; }
/** O que impede concluir. Retorna [{etapa, texto}]. */
export function impedimentos(v, arqs) {
  const d = v.dados, e = etapas(v), out = [];
  e.forEach((p, i) => p.campos.forEach(c => { if (aConferir(v, c)) out.push({ etapa: i, texto: 'Confirme ou substitua: ' + c.t.replace('*', '') }); else if ((c.req || v.conf?.[c.k] === 'novo') && visivel(c, d) && !String(d[c.k] || '').trim() && !temFala(v, c.k)) out.push({ etapa: i, texto: 'Preencha: ' + c.t.replace('*', '') }); }));
  e.forEach((p, i) => p.lista && (d[p.lista.k] || []).forEach((it, n) => { if (!String(it[p.lista.nome] || '').trim()) out.push({ etapa: i, item: n, texto: `${p.lista.um} ${n + 1}: preencha ${p.lista.campos.find(c => c.req).t.toLowerCase()} ou remova a ficha` }); }));
  if (d.cpf && !documentoValido(d.cpf)) out.push({ etapa: etapaDe(e, 'cpf'), texto: 'O CPF ou CNPJ não confere' });
  if ((d.autorizacao === 'Recusada' || /^Recusa/.test(d.resultado || '')) && !(d.test1Nome?.trim() && d.test2Nome?.trim())) out.push({ etapa: etapaDe(e, 'test1Nome'), texto: 'Na recusa, informe duas testemunhas' });
  if (d.autorizacao === 'Assinada' && !arqs.some(a => a.tipo === DOC_AUTORIZACAO)) out.push({ etapa: e.length, texto: 'Anexe a autorização de passagem assinada' });
  if (!arqs.some(a => a.classe === 'foto')) out.push({ etapa: e.length, texto: 'Tire pelo menos uma foto' });
  if (!v.geo && !(v.semGps && v.motivoGps)) out.push({ etapa: e.length, texto: v.semGps ? 'Diga por que a visita ficou sem GPS' : 'Capture o GPS ou marque que não há sinal' });
  return out;
}
/** Obrigatórios do modelo que ficaram em branco: não impedem, mas aparecem na revisão. */
export const emBranco = v => (v.so == null ? etapas(v) : [etapas(v)[v.so]]).flatMap(p => p.campos).filter(c => c.t.endsWith('*') && visivel(c, v.dados) && !(Array.isArray(v.dados[c.k]) ? v.dados[c.k].length : String(v.dados[c.k] || '').trim() || temFala(v, c.k))).map(c => c.t.slice(0, -1));

/** O que deixa os documentos da Âmbar incompletos. Só lembra, não impede. */
export function lembretes(v, arqs) {
  const d = v.dados, b = d.benfeitorias || [], out = [], n = k => (d[k] || []).length, auto = falasDe(v).filter(f => f.e === 'auto');
  if (auto.length) out.push(`Texto feito do áudio, sem conferir: ${auto.map(f => f.a.t).join(', ')}. Se puder, leia antes de concluir. Senão, a coordenação confere.`);
  if (v.tipo === 'tentativa') return out;
  if (v.tipo === 'cadastro' && !arqs.some(a => a.tipo === FOTOS[0])) out.push('Falta a foto “Frente do imóvel”, que vai nos documentos da Âmbar.');
  if (b.includes('Edificação') && !n('edificacoes')) out.push('Você marcou edificação na faixa, mas não fez a ficha dela.');
  if (b.includes('Plantação') && !n('culturas')) out.push('Você marcou plantação na faixa, mas não fez a ficha dela.');
  if (b.includes('Frutíferas') && !n('arvores') && !n('culturas')) out.push('Você marcou frutíferas na faixa, mas não fez a ficha delas.');
  const sem = (d.arvores || []).filter(a => a.lat == null).length;
  if (sem) out.push(`${sem} árvore(s) sem GPS não aparecem no mapa.`);
  return out;
}
