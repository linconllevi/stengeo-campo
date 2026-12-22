// Perguntas do formulário. As chaves (k) têm de ser as mesmas de CAMPOS_CADASTRO e CAMPOS_TENTATIVA em Codigo.gs.
const SN = ['Sim', 'Não'];
const se = (k, ...v) => d => v.includes(d[k]);
const recusou = d => d.autorizacao === 'Recusada' || /^(Recusa|Terceiro)/.test(d.resultado || '');
const TESTEMUNHAS = [1, 2].flatMap(n => [
  { k: `test${n}Nome`, t: `Testemunha ${n}: nome`, se: recusou, sec: n === 1 ? 'Testemunhas da recusa' : '' },
  { k: `test${n}Doc`, t: 'Documento (tipo e nº)', se: recusou }, { k: `test${n}Contato`, t: 'Contato', se: recusou, tipo: 'tel' }]);
export const FUNCOES = ['Cadastrador', 'Topógrafo', 'Florestal / botânico', 'Engenheiro', 'Coordenação', 'Outro'];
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
  { titulo: 'Visita e autorização', campos: [
    { k: 'confere', t: 'Os dados da empresa anterior continuam iguais?', op: ['Sim', 'Não, algo mudou'], se: se('anterior', 'Sim'), dica: 'Este lote já foi visitado antes. Confira com o ocupante o nome, os documentos e o que existe na faixa.' }, { k: 'confereObs', t: 'O que mudou?', tipo: 'area', se: se('confere', 'Não, algo mudou') },
    { k: 'autorizacao', t: 'Autorização de passagem', req: 1, op: ['Assinada', 'Pendente', 'Recusada'], dica: 'Só vale assinada. Se foi assinada, anexe o documento na próxima etapa. Autorização verbal é pendente.' }, ...TESTEMUNHAS,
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
  if (d.cpf && !cpfValido(d.cpf)) out.push({ etapa: 0, texto: 'O CPF não confere' });
  if ((d.autorizacao === 'Recusada' || /^Recusa/.test(d.resultado || '')) && !(d.test1Nome?.trim() && d.test2Nome?.trim())) out.push({ etapa: v.tipo === 'cadastro' ? 2 : 0, texto: 'Na recusa, informe duas testemunhas' });
  if (d.autorizacao === 'Assinada' && !arqs.some(a => a.tipo === DOC_AUTORIZACAO)) out.push({ etapa: e.length, texto: 'Anexe a autorização de passagem assinada' });
  if (!arqs.some(a => a.classe === 'foto')) out.push({ etapa: e.length, texto: 'Tire pelo menos uma foto' });
  if (!v.geo && !v.semGps) out.push({ etapa: e.length, texto: 'Capture o GPS ou marque que não há sinal' });
  return out;
}
/** Obrigatórios do modelo que ficaram em branco: não impedem, mas aparecem na revisão. */
export const emBranco = v => etapas(v.tipo).flatMap(p => p.campos).filter(c => c.t.endsWith('*') && visivel(c, v.dados) && !(Array.isArray(v.dados[c.k]) ? v.dados[c.k].length : String(v.dados[c.k] || '').trim())).map(c => c.t.slice(0, -1));
