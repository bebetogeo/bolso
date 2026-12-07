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

test('recorrentes: acha assinaturas e contas fixas, aumento e assinatura nova', () => {
  const ms = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
  const tx = [];
  let n = 0;
  const add = (m, dia, desc, valor, extra = {}) => tx.push({ id: `t${n++}`, contaId: 'c1', data: `${m}-${dia}`, desc, valor, ...extra });
  ms.forEach((m, i) => add(m, '05', 'NETFLIX.COM', i >= 5 ? -44.9 : -39.9, { catId: 'assinaturas' }));
  ms.forEach((m, i) => add(m, '10', 'CEMIG LUZ', -[180, 210, 195, 220, 185, 200, 205][i]));
  add('2026-11', '15', 'CLAUDE AI', -110);
  add('2026-12', '03', 'CLAUDE AI', -110);
  ms.forEach(m => ['02', '09', '16'].forEach(d => add(m, d, 'UBER TRIP', -20)));
  ms.forEach(m => add(m, '20', 'LOJA X', -300, { parcela: '2/10' }));
  add('2026-09', '12', 'ACADEMIA FIT', -99);
  add('2026-10', '12', 'ACADEMIA FIT', -99);
  ms.forEach(m => add(m, '01', 'TRANSF PARA POUPANCA', -500, { catId: 'transf' }));
  add('2026-12', '04', 'SALARIO', 5000);

  const r = N.recorrentes(tx, { ate: '2026-12-07', chave: t => t.desc, ignorar: t => t.catId === 'transf' });
  const nomes = r.itens.map(x => x.desc);
  assert.deepEqual(nomes, ['CEMIG LUZ', 'CLAUDE AI', 'NETFLIX.COM']);
  const net = r.itens.find(x => x.desc === 'NETFLIX.COM');
  assert.deepEqual(net.aumento, { de: 39.9, para: 44.9 });
  assert.equal(net.nova, false);
  assert.equal(net.noMes, true);
  assert.equal(net.dia, 5);
  const luz = r.itens.find(x => x.desc === 'CEMIG LUZ');
  assert.equal(luz.aumento, null);
  assert.equal(luz.noMes, false);
  assert.equal(r.itens.find(x => x.desc === 'CLAUDE AI').nova, true);
  assert.equal(luz.valor, 200);
  assert.equal(r.total, 354.9);
});

test('recorrentes: sem histórico antigo nada é "nova"; mês anterior olha só até o fim dele', () => {
  const tx = [
    { id: 'a', data: '2026-11-05', desc: 'SPOTIFY', valor: -21.9 },
    { id: 'b', data: '2026-12-05', desc: 'SPOTIFY', valor: -21.9 }
  ];
  const r = N.recorrentes(tx, { ate: '2026-12-31', chave: t => t.desc });
  assert.equal(r.itens.length, 1);
  assert.equal(r.itens[0].nova, false);
  assert.equal(N.recorrentes(tx, { ate: '2026-11-30', chave: t => t.desc }).itens.length, 0);
});

test('recorrentes: casos da revisão (mediana, reajuste de 3%, duas vezes por mês)', () => {
  const mk = (desc, pares) => pares.map(([data, valor], i) => ({ id: `${desc}${i}`, desc, data, valor }));
  const tx = [
    ...mk('Academia', [['2026-09-05', -50], ['2026-10-05', -50], ['2026-11-05', -75], ['2026-12-05', -75]]),
    ...mk('Spotify', [['2026-09-10', -40], ['2026-10-10', -40], ['2026-11-10', -40], ['2026-12-03', -41.21]]),
    ...mk('Diarista', [['2026-09-02', -200], ['2026-09-16', -200], ['2026-10-02', -200], ['2026-10-16', -200],
      ['2026-11-02', -200], ['2026-11-16', -200], ['2026-12-02', -200]])
  ];
  const r = N.recorrentes(tx, { ate: '2026-12-07', chave: t => t.desc });
  const por = Object.fromEntries(r.itens.map(x => [x.desc, x]));
  assert.ok(por.Academia);
  assert.deepEqual(por.Spotify.aumento, { de: 40, para: 41.21 });
  assert.equal(por.Diarista.valor, 400);
  assert.equal(por.Diarista.noMes, true);
  assert.equal(por.Diarista.txId, 'Diarista6');
});

test('recorrentes: mês fechado, nova com mês incompleto, oscilação pequena', () => {
  const mk = (desc, pares) => pares.map(([data, valor], i) => ({ id: `${desc}${i}`, desc, data, valor }));
  const velho = { id: 'v', desc: 'Velho', data: '2026-06-01', valor: -1 };
  const tx = [velho,
    ...mk('Diarista', [['2026-09-02', -200], ['2026-09-16', -200], ['2026-10-02', -200], ['2026-10-16', -200], ['2026-11-02', -200]]),
    ...mk('Aula', [['2026-11-03', -100], ['2026-11-17', -100], ['2026-12-03', -100]]),
    ...mk('Jornal', [['2026-09-08', -27], ['2026-10-08', -27], ['2026-11-08', -30], ['2026-12-08', -30.9]])
  ];
  const nov = N.recorrentes(tx, { ate: '2026-11-30', chave: t => t.desc });
  assert.equal(nov.itens.find(x => x.desc === 'Diarista'), undefined);
  const dez = N.recorrentes(tx, { ate: '2026-12-10', chave: t => t.desc });
  const aula = dez.itens.find(x => x.desc === 'Aula');
  assert.equal(aula.nova, true);
  assert.equal(aula.valor, 200);
  assert.deepEqual(dez.itens.find(x => x.desc === 'Jornal').aumento, { de: 27, para: 30.9 });
  // Histórico que já varia mais que 3% entre os extremos não é preço estável
  const gas = mk('Gas', [['2026-09-08', -97.5], ['2026-10-08', -100], ['2026-11-08', -102.6], ['2026-12-08', -110]]);
  assert.equal(N.recorrentes([velho, ...gas], { ate: '2026-12-10', chave: t => t.desc }).itens[0].aumento, null);
});
