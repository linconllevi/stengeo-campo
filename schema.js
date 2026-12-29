// Perguntas do formulário. As chaves (k) têm de ser as mesmas de CAMPOS_CADASTRO, CAMPOS_TENTATIVA e ITENS em Codigo.gs.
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
export const FUNCOES = ['Cadastrador', 'Topógrafo', 'Florestal / botânico', 'Engenheiro', 'Geólogo', 'Coordenação', 'Outro'];
export const MUNICIPIOS = ['Porto Velho/RO', 'Canutama/AM', 'Humaitá/AM'];
export const DOC_AUTORIZACAO = 'Autorização de passagem assinada';
export const FOTOS = ['Frente do imóvel', 'Acesso', 'Placa ou identificação', 'Benfeitoria', 'Plantação ou vegetação', 'Divisa ou marco', 'Evidência da tentativa', 'Outra'];
export const DOCS = [DOC_AUTORIZACAO, 'Ficha de cadastro assinada', 'Relatório de visita assinado', 'RAI assinado', 'RG / CPF', 'Documento do imóvel', 'CCIR / ITR / CAR', 'Inventário ou óbito', 'Documento de herdeiro', 'Outro documento'];
// * = obrigatório no modelo da Âmbar. O app deixa concluir sem ele, mas a ficha fica como incompleta. req = o app não conclui sem.
export const CADASTRO = [
  { titulo: 'Ocupante', campos: [
    { k: 'nome', t: 'Nome completo*', req: 1 }, { k: 'nascimento', t: 'Data de nascimento*', tipo: 'date' }, { k: 'nacionalidade', t: 'Nacionalidade' },
    { k: 'docIdentidade', t: 'Documento de identidade*' }, { k: 'cpf', t: 'CPF*', tipo: 'numeric' }, { k: 'telefone', t: 'Telefone*', tipo: 'tel' },
    { k: 'estadoCivil', t: 'Estado civil*', op: ['Solteiro(a)', 'Casado(a)', 'União estável', 'Divorciado(a)', 'Viúvo(a)'] },
    { k: 'regime', t: 'Regime*', op: ['Comunhão de bens', 'Separação de bens', 'União estável'], se: se('estadoCivil', 'Casado(a)', 'União estável') },
    { k: 'conjuge', t: 'Nome do cônjuge*', se: se('estadoCivil', 'Casado(a)', 'União estável') },
    { k: 'relacao', t: 'Relação com o imóvel*', op: ['Proprietário', 'Posseiro', 'Foreiro', 'Arrendatário', 'Inventariante', 'Outros'] }, { k: 'relacaoOutros', t: 'Qual relação?', se: se('relacao', 'Outros') },
    { k: 'heranca', t: 'É caso de herança?', op: SN }, { k: 'inventario', t: 'Há inventário?', op: SN, se: se('heranca', 'Sim') }, { k: 'herdeiros', t: 'Quantidade de herdeiros diretos', tipo: 'numeric', se: se('heranca', 'Sim') }] },
  { titulo: 'Imóvel', campos: [
    { k: 'denominacao', t: 'Nome da propriedade' }, { k: 'endereco', t: 'Endereço*', tipo: 'area', dica: 'Rodovia, km, ponto de referência, comunidade' },
    { k: 'municipio', t: 'Município', op: MUNICIPIOS }, { k: 'comunidade', t: 'Localidade ou comunidade' }, { k: 'situacao', t: 'Situação do imóvel*', op: ['Zona rural', 'Zona urbana', 'Urbano/rural', 'Área urbana', 'Outros'] },
    { k: 'docsImovel', t: 'Documentos do imóvel*', multi: ['Matrícula', 'Escritura', 'Título ou contrato INCRA', 'ITR', 'CCIR', 'CAR', 'Recibo de compra e venda', 'Declaração de posse', 'Outros', 'Nenhum'] },
    { k: 'cartorio', t: 'Cartório' }, { k: 'comarca', t: 'Comarca' }, { k: 'registro', t: 'Registro / matrícula nº' }, { k: 'livro', t: 'Livro' }, { k: 'folhas', t: 'Folhas' },
    { k: 'areaTotal', t: 'Área total do imóvel (ha)*', tipo: 'decimal', dica: 'Conforme o documento' }, { k: 'possuiCar', t: 'Possui CAR?', op: SN }, { k: 'numeroCar', t: 'Número do CAR', se: se('possuiCar', 'Sim') },
    { k: 'confFrente', t: 'Frente', sec: 'Confrontantes' }, { k: 'confFundos', t: 'Fundos' }, { k: 'confDireita', t: 'Lado direito' }, { k: 'confEsquerda', t: 'Lado esquerdo' },
    { k: 'benfeitorias', t: 'O que existe na faixa?', sec: 'Benfeitorias', multi: ['Edificação', 'Cerca', 'Curral', 'Poço', 'Plantação', 'Frutíferas', 'Nenhuma'] }, { k: 'benfeitoriasObs', t: 'Descrição das benfeitorias', tipo: 'area' }] },
  { titulo: 'Acesso e terreno', campos: [
    { k: 'referencia', t: 'Ponto de referência', dica: 'Ex.: ao lado da escola, depois da ponte' }, { k: 'acesso', t: 'Como se chega ao imóvel', tipo: 'area', dica: 'Estrada ou ramal, distância, condição da via e vegetação na chegada' },
    { k: 'terrenoFormato', t: 'Formato e relevo', sec: 'Terreno', dica: 'Ex.: terreno retangular e plano' }, { k: 'terrenoCerca', t: 'Cercas e muros', dica: 'Ex.: cercado com arame liso' },
    { k: 'terrenoCriacao', t: 'Criação e plantio', dica: 'Ex.: criação de gado e plantio de mandioca' }, { k: 'terrenoLazer', t: 'Lazer', dica: 'Quadra, campo, piscina. Se não houver, escreva que não há' }] },
  { titulo: 'Edificações na faixa', campos: [], lista: { k: 'edificacoes', um: 'Edificação', artigo: 'a', dica: 'Casa, casa de farinha, galpão, curral, poço. Uma ficha para cada construção. Se não houver, avance.', nome: 'tipo', cantos: true,
    fotos: [['frente', 'Frente'], ['fundo', 'Fundo'], ['direita', 'Lateral direita'], ['esquerda', 'Lateral esquerda'], ['superior', 'Vista superior (drone)'], ['interna1', 'Interna 1'], ['interna2', 'Interna 2'], ['interna3', 'Interna 3']],
    campos: [{ k: 'tipo', t: 'O que é', req: 1, dica: 'Ex.: casa residencial, casa de farinha, galpão' }, { k: 'uso', t: 'Uso', op: ['Residencial', 'Comercial', 'Outros'] }, { k: 'usoOutros', t: 'Qual uso?', se: se('uso', 'Outros') },
      { k: 'material', t: 'Material', op: ['Alvenaria', 'Madeira', 'Mista', 'Outro'] }, { k: 'materialOutro', t: 'Qual material?', se: se('material', 'Outro') },
      { k: 'padrao', t: 'Padrão de acabamento', op: ['Baixo', 'Médio', 'Alto'] }, { k: 'idade', t: 'Idade', dica: 'Ex.: 10 anos' }, { k: 'estado', t: 'Estado de conservação', op: ['Novo', 'Regular', 'Reparos simples', 'Reparos importantes', 'Sem valor'] },
      { k: 'area', t: 'Área construída (m²)', tipo: 'decimal', sec: 'Medidas' }, { k: 'frente', t: 'Frente (m)', tipo: 'decimal' }, { k: 'fundo', t: 'Fundo (m)', tipo: 'decimal' },
      { k: 'parteMadeira', t: 'Parte em madeira (m²)', tipo: 'decimal', se: se('material', 'Mista') }, { k: 'parteAlvenaria', t: 'Parte em alvenaria (m²)', tipo: 'decimal', se: se('material', 'Mista') }, { k: 'obs', t: 'Observações', tipo: 'area' }] } },
  { titulo: 'Árvores na faixa', campos: [], lista: { k: 'arvores', um: 'Árvore', artigo: 'a', dica: 'Uma ficha por árvore. Fique ao lado do tronco ao marcar o GPS. Se não houver, avance.', nome: 'vulgar', gps: true, sugere: ARVORES, fotos: [['foto', 'Foto da árvore']],
    campos: [{ k: 'vulgar', t: 'Nome comum', req: 1 }, { k: 'cientifico', t: 'Nome científico' }, { k: 'familia', t: 'Família' }, { k: 'dap', t: 'DAP (cm)', tipo: 'decimal', dica: 'Diâmetro do tronco a 1,30 m do chão' }, { k: 'altura', t: 'Altura (m)', tipo: 'decimal' }, { k: 'corte', t: 'Precisa cortar?', op: ['SIM', 'NÃO'] }] } },
  { titulo: 'Plantações na faixa', lista: { k: 'culturas', um: 'Plantação', artigo: 'a', dica: 'Uma ficha para cada cultura atingida. Se não houver, avance.', nome: 'especie', sugere: CULTURAS, fotos: [['foto', 'Foto da plantação']],
    campos: [{ k: 'especie', t: 'Cultura', req: 1 }, { k: 'popular', t: 'Nome popular na região' }, { k: 'cientifico', t: 'Nome científico' }, { k: 'estagio', t: 'Estágio de desenvolvimento', op: ['Inicial', 'Intermediário', 'Avançado'] }, { k: 'ciclo', t: 'Ciclo', op: ['Anual', 'Semiperene', 'Perene'] },
      { k: 'area', t: 'Área atingida (m²)', tipo: 'decimal' }, { k: 'qtd', t: 'Quantidade de plantas', tipo: 'numeric' }, { k: 'prod', t: 'Produtividade estimada (kg/ha)', tipo: 'numeric' }, { k: 'obs', t: 'Observações', tipo: 'area' }] },
    campos: [{ k: 'irrigacao', t: 'Atinge sistema de irrigação?', op: SN, sec: 'Impactos na propriedade' }, { k: 'acessoAfetado', t: 'Afeta o acesso à área?', op: SN }, { k: 'outrosImpactos', t: 'Outros impactos', tipo: 'area', dica: 'Ex.: cerca interna a remanejar' }] },
  { titulo: 'Visita e autorização', campos: [
    { k: 'confere', t: 'Os dados da empresa anterior continuam iguais?', op: ['Sim', 'Não, algo mudou'], se: se('anterior', 'Sim'), dica: 'Este lote já foi visitado antes. Confira com o ocupante o nome, os documentos e o que existe na faixa.' }, { k: 'confereObs', t: 'O que mudou?', tipo: 'area', se: se('confere', 'Não, algo mudou') },
    { k: 'autorizacao', t: 'Autorização de passagem', req: 1, op: ['Assinada', 'Pendente', 'Recusada'], dica: 'Só vale assinada. Se foi assinada, anexe o documento na próxima etapa. Autorização verbal é pendente.' }, ...TEST_CPF, ...TEST_AUT,
    { k: 'situacaoDocumental', t: 'Situação dos documentos', op: ['Completa', 'Parcial', 'Não apresentada'] }, { k: 'docsPendentes', t: 'Quais documentos faltam?', tipo: 'area', se: se('situacaoDocumental', 'Parcial', 'Não apresentada') },
    { k: 'relato', t: 'Relato da visita', req: 1, tipo: 'area', dica: 'Como foi, da recepção até a assinatura' }, { k: 'duvidas', t: 'Dúvidas que não pôde responder', tipo: 'area' },
    { k: 'resistencia', t: 'Houve resistência ou ameaça?', op: SN }, { k: 'resistenciaObs', t: 'O que aconteceu?', tipo: 'area', se: se('resistencia', 'Sim') },
    { k: 'ciencia', t: 'O ocupante foi informado sobre o uso dos dados?', op: SN, dica: 'LGPD: os dados servem só à constituição da servidão da linha' }] }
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
export const etapas = tipo => (tipo === 'cadastro' ? CADASTRO : TENTATIVA);
/** Listas do cadastro: edificações, árvores e plantações. */
export const LISTAS = CADASTRO.filter(p => p.lista).map(p => p.lista);
export const nomeItem = (l, i, n) => `${l.um} ${n + 1}${i[l.nome] ? ' - ' + i[l.nome] : ''}`;
/** Nomes dos arquivos das fotos de cada ficha: { id do arquivo: 'Edificação 1 - Frente' }. */
export const rotulos = d => Object.fromEntries(LISTAS.flatMap(l => (d[l.k] || []).flatMap((i, n) => l.fotos.filter(f => i.fotos?.[f[0]]).map(f => [i.fotos[f[0]], l.fotos.length > 1 ? `${l.um} ${n + 1} - ${f[1]}` : nomeItem(l, i, n).slice(0, 80)]))));
const etapaDe = (e, k) => Math.max(0, e.findIndex(p => p.campos.some(c => c.k === k)));
export const visivel = (c, d) => !c.se || c.se(d);
export function cpfValido(v) {
  const s = String(v).replace(/\D/g, '');
  if (s.length !== 11 || /^(\d)\1+$/.test(s)) return false;
  return [9, 10].every(n => { let t = 0; for (let i = 0; i < n; i++) t += s[i] * (n + 1 - i); return ((t * 10) % 11) % 10 === +s[n]; });
}
/** O que impede concluir. Retorna [{etapa, texto}]. */
export function impedimentos(v, arqs) {
  const d = v.dados, e = etapas(v.tipo), out = [];
  e.forEach((p, i) => p.campos.forEach(c => { if (c.req && visivel(c, d) && !String(d[c.k] || '').trim()) out.push({ etapa: i, texto: 'Preencha: ' + c.t.replace('*', '') }); }));
  e.forEach((p, i) => p.lista && (d[p.lista.k] || []).forEach((it, n) => { if (!String(it[p.lista.nome] || '').trim()) out.push({ etapa: i, item: n, texto: `${p.lista.um} ${n + 1}: preencha ${p.lista.campos.find(c => c.req).t.toLowerCase()} ou remova a ficha` }); }));
  if (d.cpf && !cpfValido(d.cpf)) out.push({ etapa: etapaDe(e, 'cpf'), texto: 'O CPF não confere' });
  if ((d.autorizacao === 'Recusada' || /^Recusa/.test(d.resultado || '')) && !(d.test1Nome?.trim() && d.test2Nome?.trim())) out.push({ etapa: etapaDe(e, 'test1Nome'), texto: 'Na recusa, informe duas testemunhas' });
  if (d.autorizacao === 'Assinada' && !arqs.some(a => a.tipo === DOC_AUTORIZACAO)) out.push({ etapa: e.length, texto: 'Anexe a autorização de passagem assinada' });
  if (!arqs.some(a => a.classe === 'foto')) out.push({ etapa: e.length, texto: 'Tire pelo menos uma foto' });
  if (!v.geo && !v.semGps) out.push({ etapa: e.length, texto: 'Capture o GPS ou marque que não há sinal' });
  return out;
}
/** Obrigatórios do modelo que ficaram em branco: não impedem, mas aparecem na revisão. */
export const emBranco = v => (v.so == null ? etapas(v.tipo) : [etapas(v.tipo)[v.so]]).flatMap(p => p.campos).filter(c => c.t.endsWith('*') && visivel(c, v.dados) && !(Array.isArray(v.dados[c.k]) ? v.dados[c.k].length : String(v.dados[c.k] || '').trim())).map(c => c.t.slice(0, -1));

/** O que deixa os documentos da Âmbar incompletos. Só lembra, não impede. */
export function lembretes(v, arqs) {
  if (v.tipo !== 'cadastro') return [];
  const d = v.dados, b = d.benfeitorias || [], out = [], n = k => (d[k] || []).length;
  if (!arqs.some(a => a.tipo === FOTOS[0])) out.push('Falta a foto “Frente do imóvel”, que abre as fichas de benfeitorias.');
  if (b.includes('Edificação') && !n('edificacoes')) out.push('Você marcou edificação na faixa, mas não fez a ficha dela.');
  if (b.includes('Plantação') && !n('culturas')) out.push('Você marcou plantação na faixa, mas não fez a ficha dela.');
  if (b.includes('Frutíferas') && !n('arvores') && !n('culturas')) out.push('Você marcou frutíferas na faixa, mas não fez a ficha delas.');
  const sem = (d.arvores || []).filter(a => a.lat == null).length;
  if (sem) out.push(`${sem} árvore(s) sem GPS não aparecem no mapa.`);
  return out;
}
