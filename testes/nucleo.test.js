const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const N = require('../nucleo.js');

const ler = (nome, enc = 'utf-8') => new TextDecoder(enc).decode(fs.readFileSync(path.join(__dirname, nome)));

test('parseValor aceita vírgula, ponto, R$ e parênteses', () => {
  assert.equal(N.parseValor('1.234,56'), 1234.56);
  assert.equal(N.parseValor('1,234.56'), 1234.56);
  assert.equal(N.parseValor('-89.90'), -89.9);
  assert.equal(N.parseValor('R$ 5,00'), 5);
  assert.equal(N.parseValor('(10,00)'), -10);
  assert.equal(N.parseValor(12.5), 12.5);
  assert.ok(Number.isNaN(N.parseValor('')));
  assert.ok(Number.isNaN(N.parseValor('abc')));
});

test('parseData entende OFX, dd/mm/aaaa e ano com dois dígitos', () => {
  assert.equal(N.parseData('20261012120000[-3:BRT]'), '2026-10-12');
  assert.equal(N.parseData('2026-10-12'), '2026-10-12');
  assert.equal(N.parseData('05/10/2026'), '2026-10-05');
  assert.equal(N.parseData('5/1/26'), '2026-01-05');
  assert.equal(N.parseData(''), null);
  assert.equal(N.parseData('ontem'), null);
});

test('limparDescricao tira data, hora e CPF/CNPJ e põe a contraparte na frente', () => {
  assert.equal(N.limparDescricao('Pix - Enviado · 04/09 00:14 50.085.213 NOME'), 'NOME · Pix - Enviado');
});

test('parseOFX: conta corrente SGML do Santander', () => {
  const r = N.parseOFX(ler('santander_conta_sgml.ofx'), 'santander_conta_sgml.ofx');
  assert.equal(r.chaveConta, 'ofx:033:130012345:ck');
  assert.equal(r.tipoConta, 'corrente');
  assert.equal(r.numeroConta, '130012345');
  assert.deepEqual(r.itens.map(i => [i.data, i.valor, i.fitid]), [
    ['2026-10-12', 500, 'T0000'],
    ['2026-10-17', -89.9, 'T0001'],
    ['2026-10-30', -15, 'T0002']
  ]);
});

test('parseOFX: Bradesco em windows-1252 mantém acentos e saldo', () => {
  const r = N.parseOFX(ler('bradesco_conta_sgml_1252.ofx', 'windows-1252'), 'bradesco.ofx');
  assert.equal(r.chaveConta, 'ofx:0237:0048215:ck');
  assert.equal(r.itens.length, 14);
  assert.equal(r.saldoExtrato, 5231.18);
  assert.equal(r.itens[0].desc, 'CREDITO DE SALÁRIO EMPRESA XYZ');
  assert.ok(r.itens.every(i => !i.desc.includes('\uFFFD')));
});

test('parseOFX: fatura de cartão em XML', () => {
  const r = N.parseOFX(ler('santander_cartao_xml_utf8.ofx'), 'santander_cartao.ofx');
  assert.equal(r.tipoConta, 'cartao');
  assert.match(r.chaveConta, /:cc$/);
  assert.match(r.nomeConta, /^Cartão .*\(7730\)$/);
  assert.equal(r.itens.length, 12);
  assert.equal(r.saldoExtrato, -1207.73);
});

test('splitCSVLine respeita aspas, separador dentro de aspas e aspas dobradas', () => {
  assert.deepEqual(N.splitCSVLine('09/10/2026;"Compra; EPA";789', ';'), ['09/10/2026', 'Compra; EPA', '789']);
  assert.deepEqual(N.splitCSVLine('a,"diz ""oi""",c', ','), ['a', 'diz "oi"', 'c']);
});

test('parseCSVBruto detecta separador e cabeçalho (CSV do Nubank)', () => {
  const r = N.parseCSVBruto(ler('cartao_nubank.csv'));
  assert.deepEqual(r.headers, ['date', 'title', 'amount']);
  assert.equal(r.rows.length, 6);
  assert.deepEqual(r.rows[3], ['2026-10-12', 'Restaurante Dona Lucia, Savassi', '112.40']);
  assert.equal(N.parseValor(r.rows[5][2]), 1049);
});

test('parseCSVBruto recusa arquivo sem colunas', () => {
  assert.equal(N.parseCSVBruto('uma linha só'), null);
  assert.equal(N.parseCSVBruto('a\nb\nc'), null);
});

test('campoCSV põe aspas, dobra aspas e não deixa virar fórmula', () => {
  assert.equal(N.campoCSV('Padaria "Pão"'), '"Padaria ""Pão"""');
  assert.equal(N.campoCSV('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal(N.campoCSV('+55 31'), '"\'+55 31"');
  assert.equal(N.campoCSV('@SUM(A1)'), '"\'@SUM(A1)"');
  assert.equal(N.campoCSV(null), '""');
  assert.equal(N.campoCSV('Mercado'), '"Mercado"');
});

const copia = () => ({
  contas: [{ id: 'c1', nome: 'Conta' }],
  categorias: [{ id: 'alimentacao', nome: 'Alimentação', tipo: 'gasto', cor: '#0f5257', subs: [] }],
  regras: [],
  orcamentos: {},
  pessoas: [],
  lancamentos: [
    { id: 'l1', data: '2026-10-01', valor: -10, desc: 'PADARIA', contaId: 'c1' },
    { id: 'l2', data: '2026-10-02', valor: 100, desc: 'SALARIO', contaId: 'c1' }
  ]
});

test('validarBackup aceita uma cópia boa', () => {
  assert.deepEqual(N.validarBackup(copia()), { ok: true });
});

test('validarBackup recusa arquivo que não é cópia do Bolso', () => {
  assert.equal(N.validarBackup(null).ok, false);
  assert.equal(N.validarBackup([]).ok, false);
  assert.equal(N.validarBackup({ lancamentos: [] }).ok, false);
  assert.equal(N.validarBackup({ ...copia(), contas: 'x' }).ok, false);
  assert.equal(N.validarBackup({ ...copia(), orcamentos: [] }).ok, false);
});

test('validarBackup recusa lançamento sem id, com data ou valor inválidos e id repetido', () => {
  for (const mudar of [
    tx => { delete tx.id; },
    tx => { tx.data = '01/10/2026'; },
    tx => { tx.valor = '10,00'; },
    tx => { tx.valor = NaN; },
    tx => { tx.id = 'l2'; }
  ]) {
    const d = copia();
    mudar(d.lancamentos[0]);
    const r = N.validarBackup(d);
    assert.equal(r.ok, false);
    assert.match(r.erro, /1 lançamento sem/);
  }
});

test('validarBackup recusa categoria sem nome e descarta cor inválida', () => {
  const semNome = copia();
  delete semNome.categorias[0].nome;
  assert.equal(N.validarBackup(semNome).ok, false);

  const corRuim = copia();
  corRuim.categorias[0].cor = 'red" onclick="x';
  assert.equal(N.validarBackup(corRuim).ok, true);
  assert.equal(corRuim.categorias[0].cor, undefined);
});

test('juntarCopia: soma o que falta e não repete o que já está aqui', () => {
  const aqui = {
    contas: [{ id: 'ct1', nome: 'Itaú', tipo: 'corrente', codBanco: '341', numeroConta: '12345-6' }],
    categorias: [{ id: 'mercado', nome: 'Mercado', subs: [{ id: 's1', nome: 'Feira' }] }],
    regras: [{ texto: 'PADARIA', catId: 'mercado', subId: '' }],
    orcamentos: { mercado: 800 },
    fixasOcultas: ['a'],
    pessoas: [{ id: 'p1', nome: 'Léo' }],
    lancamentos: [
      { id: 't1', contaId: 'ct1', data: '2026-11-03', desc: 'PADARIA DO ZE', valor: -12.5, fitid: 'F1', fonte: 'ofx' },
      { id: 't2', contaId: 'ct1', data: '2026-11-05', desc: 'Café', valor: -8 }
    ]
  };
  const antes = JSON.stringify(aqui);
  const copia = {
    contas: [
      { id: 'ctA', nome: 'Itaú dela', tipo: 'corrente', codBanco: '0341', numeroConta: '000123456' },
      { id: 'ctB', nome: 'Nubank', tipo: 'cartao' }
    ],
    categorias: [
      { id: 'cX', nome: 'mercado', subs: [{ id: 'sX', nome: 'feira' }, { id: 'sY', nome: 'Açougue' }] },
      { id: 'pets', nome: 'Pets', subs: [] }
    ],
    regras: [{ texto: 'padaria', catId: 'cX', subId: '' }, { texto: 'PETZ', catId: 'pets', subId: '', pessoas: ['pA'] }],
    orcamentos: { cX: 500, pets: 200 },
    fixasOcultas: ['a', 'b'],
    pessoas: [{ id: 'pA', nome: 'leo' }, { id: 'pB', nome: 'Ana' }],
    lancamentos: [
      { id: 'x1', contaId: 'ctA', data: '2026-11-03', desc: 'PADARIA DO ZE', valor: -12.5, fitid: 'F1', fonte: 'ofx' },
      { id: 'x2', contaId: 'ctA', data: '2026-11-07', desc: 'PADARIA ZE LTDA', valor: -12.5, hashImport: 'h', fonte: 'pdf' },
      { id: 'x3', contaId: 'ctA', data: '2026-11-05', desc: 'café', valor: -8 },
      { id: 'x4', contaId: 'ctA', data: '2026-11-05', desc: 'Café', valor: -8 },
      { id: 'x5', contaId: 'ctB', data: '2026-11-10', desc: 'PETZ', valor: -90, catId: 'pets', pessoas: ['pA'], partes: { pA: 50 } },
      { id: 'x6', contaId: 'ctA', data: '2026-11-20', desc: 'Açougue', valor: -40, catId: 'cX', subId: 'sY', estornoPor: 'x1' }
    ]
  };
  const { dados, resumo } = N.juntarCopia(aqui, copia);
  assert.equal(JSON.stringify(aqui), antes, 'não altera os dados daqui');

  assert.deepEqual(resumo, { novos: 4, repetidos: 2, contasNovas: 1, categoriasNovas: 2, pessoasNovas: 1, regrasNovas: 1, metasNovas: 0 });
  assert.deepEqual(dados.contas.map(c => c.id), ['ct1', 'ctB']);
  assert.deepEqual(dados.pessoas.map(p => p.nome), ['Léo', 'Ana']);
  assert.deepEqual(dados.categorias.find(c => c.id === 'mercado').subs.map(s => s.nome), ['Feira', 'Açougue']);
  assert.deepEqual(dados.regras.map(r => [r.texto, r.catId, r.pessoas]), [['PADARIA', 'mercado', undefined], ['PETZ', 'pets', ['p1']]]);
  assert.deepEqual(dados.orcamentos, { mercado: 800, pets: 200 });
  assert.deepEqual(dados.fixasOcultas, ['a', 'b']);

  const novos = dados.lancamentos.slice(2);
  assert.deepEqual(novos.map(t => t.id), ['x2', 'x4', 'x5', 'x6']);
  assert.ok(novos.every(t => t.contaId !== 'ctA'), 'conta da cópia vira a conta daqui');
  const petz = novos.find(t => t.id === 'x5');
  assert.deepEqual([petz.contaId, petz.pessoas, petz.partes], ['ctB', ['p1'], { p1: 50 }]);
  const acougue = novos.find(t => t.id === 'x6');
  assert.deepEqual([acougue.catId, acougue.subId, acougue.estornoPor], ['mercado', 'sY', 't1']);
});

test('juntarCopia: mesmo valor de outro formato até 4 dias depois é o mesmo lançamento', () => {
  const aqui = {
    contas: [{ id: 'ct1', tipo: 'corrente', chaveOfx: 'ofx:341:123456:ck' }],
    categorias: [],
    lancamentos: [{ id: 't1', contaId: 'ct1', data: '2026-11-01', desc: 'PIX ENVIADO MARIA SILVA', valor: -100, fitid: 'A', fonte: 'ofx' }]
  };
  const copia = {
    contas: [{ id: 'ctZ', tipo: 'corrente', chaveOfx: 'ofx:341:123456:ck' }],
    categorias: [],
    lancamentos: [
      { id: 'z1', contaId: 'ctZ', data: '2026-11-03', desc: 'Maria Silva · Pix', valor: -100, hashImport: 'h1', fonte: 'pdf' },
      { id: 'z2', contaId: 'ctZ', data: '2026-11-09', desc: 'Maria Silva · Pix', valor: -100, hashImport: 'h2', fonte: 'pdf' }
    ]
  };
  const { dados, resumo } = N.juntarCopia(aqui, copia);
  assert.equal(resumo.repetidos, 1);
  assert.deepEqual(dados.lancamentos.map(t => t.id), ['t1', 'z2']);
});

test('juntarCopia: cópia do próprio aparelho não traz nada novo', () => {
  const aqui = {
    contas: [{ id: 'ct1', tipo: 'corrente' }],
    categorias: [{ id: 'c', nome: 'C' }],
    lancamentos: [{ id: 't1', contaId: 'ct1', data: '2026-11-01', desc: 'X', valor: 1 }]
  };
  const { dados, resumo } = N.juntarCopia(aqui, JSON.parse(JSON.stringify(aqui)));
  assert.deepEqual(resumo, { novos: 0, repetidos: 1, contasNovas: 0, categoriasNovas: 0, pessoasNovas: 0, regrasNovas: 0, metasNovas: 0 });
  assert.equal(dados.lancamentos.length, 1);
});

test('planoMeta: quanto falta e quanto guardar por mês até o prazo', () => {
  const p = N.planoMeta({ alvo: 5000, prazo: '2027-06' }, 1800, '2026-12-07');
  assert.deepEqual(p, { guardado: 1800, falta: 3200, pct: 36, meses: 7, porMes: 457.14, concluida: false, vencida: false });
  assert.equal(N.planoMeta({ alvo: 5000, prazo: '2026-12' }, 4000, '2026-12-31').porMes, 1000);
  assert.equal(N.planoMeta({ alvo: 5000, prazo: '2026-11' }, 4000, '2026-12-01').vencida, true);
  const ok = N.planoMeta({ alvo: 1000 }, 1200, '2026-12-01');
  assert.equal(ok.concluida, true);
  assert.equal(ok.pct, 100);
  assert.equal(ok.porMes, 0);
  assert.equal(N.planoMeta({ alvo: 1000, prazo: '' }, -50, '2026-12-01').pct, 0);
});

test('metas na cópia: validadas e juntadas sem repetir, com a conta remapeada', () => {
  assert.equal(N.validarBackup({ categorias: [], lancamentos: [], metas: [{ id: 'm', nome: 'X' }] }).ok, false);
  assert.equal(N.validarBackup({ categorias: [], lancamentos: [], metas: 'x' }).ok, false);
  assert.equal(N.validarBackup({ categorias: [], lancamentos: [], metas: [{ id: 'm', nome: 'X', alvo: 10 }] }).ok, true);
  const atual = { categorias: [], lancamentos: [], contas: [{ id: 'a1', nome: 'Poupança', codBanco: '33', numeroConta: '123456' }], metas: [{ id: 'm1', nome: 'Viagem', alvo: 5000, guardado: 100 }] };
  const copia = { categorias: [], lancamentos: [], contas: [{ id: 'b1', nome: 'Poupança', codBanco: '33', numeroConta: '123456' }],
    metas: [{ id: 'm9', nome: 'viagem', alvo: 9999 }, { id: 'm2', nome: 'Reserva', alvo: 10000, contaId: 'b1' }] };
  const { dados, resumo } = N.juntarCopia(atual, copia);
  assert.equal(resumo.metasNovas, 1);
  assert.deepEqual(dados.metas.map(m => [m.nome, m.alvo, m.contaId || '']), [['Viagem', 5000, ''], ['Reserva', 10000, 'a1']]);
  assert.equal(atual.metas.length, 1);
  const duas = N.juntarCopia({ categorias: [], lancamentos: [] }, { categorias: [], lancamentos: [],
    metas: [{ id: 'x1', nome: 'Viagem', alvo: 1 }, { id: 'x2', nome: 'Viagem', alvo: 2 }] });
  assert.equal(duas.dados.metas.length, 2);
  const ruim = { categorias: [], lancamentos: [], metas: [{ id: 'm', nome: 'X', alvo: 10, prazo: 'junho' }] };
  assert.equal(N.validarBackup(ruim).ok, true);
  assert.equal(ruim.metas[0].prazo, undefined);
});

test('juntarCopia: casos da revisão (conta de CSV, FITIDs, chave de importação, Pix)', () => {
  // Conta de OFX aqui, de CSV na cópia: casa pelos lançamentos em comum e corrige a chave de importação
  const aqui = { categorias: [], contas: [{ id: 'ofx1', nome: 'Itaú', tipo: 'corrente', codBanco: '341', numeroConta: '12345-6' }],
    lancamentos: ['01', '02', '03', '04'].map((d, i) => ({ id: `a${i}`, contaId: 'ofx1', data: `2026-11-${d}`, desc: `LOJA ${i}`, valor: -(10 + i), fitid: `F${i}` })) };
  const copia = { categorias: [], contas: [{ id: 'csv1', nome: 'Extrato', tipo: 'corrente' }],
    lancamentos: ['01', '02', '03', '04', '05'].map((d, i) => ({ id: `b${i}`, contaId: 'csv1', data: `2026-11-${d}`, desc: `LOJA ${i}`, valor: -(10 + i), fonte: 'csv',
      hashImport: `csv1|2026-11-${d}|LOJA ${i}|${-(1000 + i * 100)}#1` })) };
  let r = N.juntarCopia(aqui, copia);
  assert.equal(r.resumo.contasNovas, 0);
  assert.equal(r.resumo.novos, 1);
  const novo = r.dados.lancamentos.find(tx => tx.id === 'b4');
  assert.equal(novo.contaId, 'ofx1');
  assert.ok(novo.hashImport.startsWith('ofx1|2026-11-05|'));

  // Duas compras iguais no mesmo dia com FITIDs diferentes: a conhecida é repetida, a outra entra
  const base = { categorias: [], contas: [{ id: 'c', nome: 'C' }], lancamentos: [{ id: 'x1', contaId: 'c', data: '2026-11-10', desc: 'UBER', valor: -15, fitid: 'A' }] };
  r = N.juntarCopia(base, { categorias: [], contas: [{ id: 'c', nome: 'C' }], lancamentos: [
    { id: 'y2', contaId: 'c', data: '2026-11-10', desc: 'UBER', valor: -15, fitid: 'B' },
    { id: 'y1', contaId: 'c', data: '2026-11-10', desc: 'UBER', valor: -15, fitid: 'A' }
  ] });
  assert.deepEqual(r.dados.lancamentos.map(tx => tx.fitid).sort(), ['A', 'B']);

  // Pix de mesmo valor em outro formato, para outra pessoa: não é o mesmo
  const pix = { categorias: [], contas: [{ id: 'c', nome: 'C' }], lancamentos: [{ id: 'p1', contaId: 'c', data: '2026-11-10', desc: 'PIX ENVIADO MARIA SOUZA', valor: -100, fitid: 'P1' }] };
  r = N.juntarCopia(pix, { categorias: [], contas: [{ id: 'c', nome: 'C' }], lancamentos: [
    { id: 'q1', contaId: 'c', data: '2026-11-11', desc: 'Pix enviado João Lima', valor: -100, fonte: 'csv', hashImport: 'c|2026-11-11|PIX ENVIADO JOAO LIMA|-10000#1' },
    { id: 'q2', contaId: 'c', data: '2026-11-12', desc: 'Pix enviado Maria Souza', valor: -100, fonte: 'csv', hashImport: 'c|2026-11-12|PIX ENVIADO MARIA SOUZA|-10000#1' }
  ] });
  assert.deepEqual(r.dados.lancamentos.map(tx => tx.id).sort(), ['p1', 'q1']);

  // Descrição igual, só com palavras genéricas, em dias diferentes: é o mesmo
  const fat = { categorias: [], contas: [{ id: 'c', nome: 'C' }], lancamentos: [{ id: 'f1', contaId: 'c', data: '2026-11-10', desc: 'PAGAMENTO RECEBIDO', valor: 900, fitid: 'F1' }] };
  r = N.juntarCopia(fat, { categorias: [], contas: [{ id: 'c', nome: 'C' }], lancamentos: [
    { id: 'g1', contaId: 'c', data: '2026-11-11', desc: 'Pagamento recebido', valor: 900, fonte: 'csv', hashImport: 'c|2026-11-11|PAGAMENTO RECEBIDO|90000#1' }
  ] });
  assert.equal(r.resumo.repetidos, 1);
});
