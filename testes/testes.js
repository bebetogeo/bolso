/*
 * Testes do Bolso. Só dados inventados (DECISOES.md, item 4).
 * Cada erro que já aconteceu vira um caso aqui, para não voltar.
 */
(async () => {
  const B = window.BolsoTeste;
  const saida = document.getElementById('saida');
  let ok = 0, falhas = 0, grupo = null;

  const secao = nome => {
    const h = document.createElement('h2'); h.textContent = nome; saida.appendChild(h);
    grupo = document.createElement('ul'); saida.appendChild(grupo);
  };
  const conferir = (nome, cond, detalhe = '') => {
    const li = document.createElement('li');
    li.className = cond ? 'ok' : 'erro';
    li.textContent = nome + (cond || !detalhe ? '' : ` — ${detalhe}`);
    grupo.appendChild(li);
    if (cond) ok++; else falhas++;
  };
  const igual = (nome, obtido, esperado) =>
    conferir(nome, JSON.stringify(obtido) === JSON.stringify(esperado), `esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(obtido)}`);
  const perto = (nome, obtido, esperado) =>
    conferir(nome, Math.abs(obtido - esperado) < 0.005, `esperado ${esperado}, veio ${obtido}`);

  let n = 0;
  const tx = (data, valor, desc, extra = {}) => ({ id: `t${++n}`, contaId: 'cc', data, valor, desc, catId: '', subId: '', catOrigem: '', ...extra });
  const zerar = () => {
    Object.assign(B.state, {
      categorias: JSON.parse(JSON.stringify(B.CATS_PADRAO)), regras: [], pessoas: [], vaqNao: [], lancamentos: [],
      contas: [{ id: 'cc', nome: 'Conta', tipo: 'corrente', saldoInicial: 0 }, { id: 'cart', nome: 'Cartão', tipo: 'cartao', saldoInicial: 0 }]
    });
  };

  if (!B) {
    document.getElementById('placar').textContent = 'O app não carregou em modo de teste.';
    document.getElementById('placar').className = 'erro';
    return;
  }

  /* ---------- Valores ---------- */
  secao('Leitura de valores');
  perto('"1.234,56" vira 1234,56', B.parseValor('1.234,56'), 1234.56);
  perto('"12,5" vira 12,5 (vírgula de teclado em inglês também)', B.parseValor('12,5'), 12.5);
  perto('"(30,00)" é negativo', B.parseValor('(30,00)'), -30);
  perto('"R$ 1.900,00" ignora o símbolo', B.parseValor('R$ 1.900,00'), 1900);
  perto('"1,234.56" no formato americano', B.parseValor('1,234.56'), 1234.56);

  /* ---------- O que conta nos totais ---------- */
  secao('Totais do mês (DECISOES 5 a 7)');
  zerar();
  const mercado = tx('2026-03-05', -100, 'MERCADO BOM PRECO', { catId: 'alimentacao' });
  const fatura = tx('2026-03-10', -50, 'PAGAMENTO FATURA', { catId: 'transf' });
  const salario = tx('2026-03-01', 200, 'SALARIO EMPRESA X', { catId: 'salario' });
  const comVaquinha = tx('2026-03-12', -80, 'BUFFET FESTA', { catId: 'lazer', abatido: 30 });
  B.state.lancamentos.push(mercado, fatura, salario, comVaquinha);
  const r = B.resumoMes('2026-03');
  conferir('Transferência/fatura não é gasto', !B.ehGasto(fatura));
  conferir('Salário é entrada', B.ehEntrada(salario));
  perto('Gasto com vaquinha conta só a parte dela (80 − 30)', B.valorNoTotal(comVaquinha), 50);
  perto('Gastos do mês = 100 + 50', r.gastos, 150);
  perto('Alimentação = 100', r.porCat.alimentacao, 100);
  perto('Entrou = 200', r.entrou, 200);

  /* ---------- Regras ---------- */
  secao('Regras (DECISOES 8 e 9)');
  zerar();
  B.state.regras = [{ id: 'r1', texto: 'PAO', catId: 'alimentacao', subId: '' }];
  const paolo = B.classificarPorRegra('PIX ENVIADO PAOLO SOUZA', -40);
  conferir('Regra "PAO" não pega "PAOLO" (palavra curta casa inteira)', !paolo || paolo.catId !== 'alimentacao', JSON.stringify(paolo));
  const padaria = B.classificarPorRegra('PADARIA PAO QUENTE', -12);
  igual('Regra "PAO" pega "PADARIA PAO QUENTE"', padaria && padaria.catId, 'alimentacao');
  const entrada = B.classificarPorRegra('PADARIA PAO QUENTE', 12);
  conferir('Regra feita num gasto não classifica uma entrada', !entrada || entrada.catId !== 'alimentacao', JSON.stringify(entrada));
  B.state.regras = [{ id: 'r2', texto: 'CARLOS EDU', catId: 'pix', subId: '' }];
  const cortado = B.classificarPorRegra('PIX ENVIADO CARLOS EDUARDO', -10);
  igual('Nome cortado pelo banco ("CARLOS EDU") ainda casa', cortado && cortado.catId, 'pix');

  /* ---------- Nomes ---------- */
  secao('Nomes de quem mandou');
  conferir('"JOSEFINA N" e "JOSEFINA NUNE" são a mesma pessoa', B.nomesBatem('JOSEFINA N', 'JOSEFINA NUNE'));
  conferir('"PAO X" e "PAOLO X" não são', !B.nomesBatem('PAO X', 'PAOLO X'));
  igual('Nome tirado do Pix', B.nomeDaTransf('JOANA LIMA · Pix enviado'), 'JOANA LIMA');

  /* ---------- Vaquinha ---------- */
  secao('Vaquinha (DECISOES 13)');
  zerar();
  const festa = tx('2026-04-10', -600, 'BUFFET ALEGRIA');
  B.state.lancamentos.push(festa,
    tx('2026-04-10', 100, 'BIA PEREIRA · Pix recebido'),
    tx('2026-04-11', 100, 'BIA COSTA · Pix recebido'),
    tx('2026-04-11', 100, 'CAIO DIAS · Pix recebido'),
    tx('2026-04-12', 100, 'DUDA REIS · Pix recebido'));
  let vq = B.sugestoesVaquinha();
  igual('4 amigas mandam R$ 100 por um gasto de R$ 600: sugere vaquinha', vq.map(v => [v.g.id, v.es.length]), [[festa.id, 4]]);

  zerar();
  B.state.lancamentos.push(tx('2026-04-10', -600, 'CONTADORA SERVICOS'),
    tx('2026-04-10', 150, 'PACIENTE UM · Pix recebido', { catId: 'salario' }),
    tx('2026-04-11', 150, 'PACIENTE DOIS · Pix recebido', { catId: 'salario' }),
    tx('2026-04-11', 150, 'PACIENTE TRES · Pix recebido', { catId: 'salario' }));
  igual('Pagamentos de pacientes (salário) perto de um gasto não viram vaquinha', B.sugestoesVaquinha().length, 0);

  zerar();
  B.state.lancamentos.push(tx('2026-04-10', -600, 'BUFFET ALEGRIA'),
    tx('2026-04-10', 300, 'BIA PEREIRA · Pix recebido'),
    tx('2026-04-11', 100, 'BIA COSTA · Pix recebido'),
    tx('2026-04-11', 100, 'CAIO DIAS · Pix recebido'));
  igual('Pix acima de 40% do gasto fica de fora (sobram 2 pessoas: não sugere)', B.sugestoesVaquinha().length, 0);

  /* ---------- Devolução ---------- */
  secao('Devolução (DECISOES 14)');
  zerar();
  const enviado = tx('2026-05-03', -150, 'JOANA LIMA · Pix enviado');
  B.state.lancamentos.push(enviado, tx('2026-05-06', 150, 'JOANA LIMA · Pix recebido'));
  igual('Mesmo nome e mesmo valor em 3 dias: devolução', B.sugestoesDevolucao().map(d => d.g.id), [enviado.id]);

  zerar();
  const pelaIrma = tx('2026-05-10', -1923.19, 'MARIA SOUZA · Pix enviado');
  B.state.lancamentos.push(pelaIrma,
    tx('2026-05-12', 1100, 'MARIA SOUZA · Pix recebido'),
    tx('2026-05-12', 823.19, 'MARIA SOUZA · Pix recebido'));
  const dv = B.sugestoesDevolucao();
  igual('Reembolso exato com centavos em 2 Pix: devolução', dv.map(d => [d.g.id, d.es.length]), [[pelaIrma.id, 2]]);

  zerar();
  B.state.lancamentos.push(tx('2026-05-10', -500, 'LOJA X · Pix enviado'), tx('2026-05-12', 500, 'OUTRA PESSOA · Pix recebido'));
  igual('Valor redondo de pessoas diferentes não é devolução', B.sugestoesDevolucao().length, 0);
  perto('somaExata acha 1100 + 823,19', (B.somaExata([{ valor: 50 }, { valor: 1100 }, { valor: 823.19 }], 1923.19) || []).reduce((a, e) => a + e.valor, 0), 1923.19);

  /* ---------- Mudança de preço ---------- */
  secao('Conta fixa que mudou de preço');
  zerar();
  B.state.lancamentos.push(
    tx('2026-06-10', -497.88, 'UNIMED BH BOLETO', { catId: 'saude' }),
    tx('2026-07-10', -497.88, 'UNIMED BH BOLETO', { catId: 'saude' }),
    tx('2026-08-10', -545.00, 'UNIMED BH BOLETO', { catId: 'saude' }),
    tx('2026-06-15', -120, 'CEMIG DISTRIBUICAO', { catId: 'moradia' }),
    tx('2026-07-15', -131, 'CEMIG DISTRIBUICAO', { catId: 'moradia' }),
    tx('2026-08-15', -142, 'CEMIG DISTRIBUICAO', { catId: 'moradia' }),
    tx('2026-06-20', -100, 'LOJA PARCELADA', { parcela: '1/3' }),
    tx('2026-07-20', -100, 'LOJA PARCELADA', { parcela: '2/3' }),
    tx('2026-08-20', -90, 'LOJA PARCELADA', { parcela: '3/3' }));
  const mp = B.mudancasDePreco('2026-08');
  igual('Só a Unimed aparece (luz varia todo mês; parcela fica de fora)', mp.map(m => m.tx.desc), ['UNIMED BH BOLETO']);
  perto('Diferença da Unimed = 47,12', mp[0] ? mp[0].dif : NaN, 47.12);
  igual('Nada no mês anterior', B.mudancasDePreco('2026-07').length, 0);

  /* ---------- Centavos ---------- */
  secao('Dinheiro em centavos');
  igual('0,10 + 0,20 = 0,30 exatos', B.somaR([0.1, 0.2]), 0.3);
  igual('Mil vezes 0,01 = 10,00 exatos', B.somaR(Array(1000).fill(0.01)), 10);
  igual('Soma de um campo', B.somaR([{ v: 165.4 }, { v: 119.9 }, { v: 0.1 }], x => x.v), 285.4);
  igual('cent(1,005) arredonda para 101 centavos (não 100)', B.cent(1.005 + 1e-9), 101);
  zerar();
  B.state.lancamentos.push(
    tx('2026-03-01', -0.1, 'TARIFA A', { catId: 'outros' }), tx('2026-03-02', -0.2, 'TARIFA B', { catId: 'outros' }),
    tx('2026-03-03', 0.7, 'RENDIMENTO', { catId: 'rendimentos' }));
  const rc = B.resumoMes('2026-03');
  igual('Resumo: gastos 0,30 exatos', rc.gastos, 0.3);
  igual('Resumo: sobra 0,40 exatos', rc.sobra, 0.4);
  zerar();
  B.state.lancamentos.push(tx('2026-03-01', -165.39999999, 'CONTA ANTIGA', { abatido: 10.000000001 }), tx('2026-03-02', -50, 'CERTA'));
  B.state.contas[0].saldoInicial = 100.1 + 0.2;
  const rmc = B.migrarCentavos();
  igual('Passo 5: valores com sobra de casas ficam com 2 casas', [B.state.lancamentos[0].valor, B.state.lancamentos[0].abatido, B.state.contas[0].saldoInicial], [-165.4, 10, 100.3]);
  igual('Passo 5: só regrava o lançamento que mudou', rmc.lancamentos.map(t => t.desc), ['CONTA ANTIGA']);

  /* ---------- Migrações ---------- */
  secao('Migrações numeradas e cópia de segurança');
  igual('Passos em ordem, sem número repetido', B.MIGRACOES.map(m => m.n), B.MIGRACOES.map((_, i) => i + 1));
  igual('MIGRACAO é o último passo', B.MIGRACAO, B.MIGRACOES[B.MIGRACOES.length - 1].n);
  igual('Cópia nova diz o próprio número', B.migracaoDaCopia({ migracao: 5, versao: '2.11.0', lancamentos: [] }), 5);
  igual('Cópia sem origem da categoria (1.7) volta ao passo 0', B.migracaoDaCopia({ versao: '1.7.0', lancamentos: [{ catId: 'x' }] }), 0);
  igual('Cópia da 2.5 ainda recebe Pensão e Seguros', B.migracaoDaCopia({ versao: '2.5.3', lancamentos: [] }), 2);
  igual('Cópia da 2.6.2 já teve Pensão (se ela apagou, não volta)', B.migracaoDaCopia({ versao: '2.6.2', lancamentos: [] }), 3);
  igual('Cópia da 2.10 já teve Seguros', B.migracaoDaCopia({ versao: '2.10.0', lancamentos: [] }), 4);
  zerar();
  B.state.categorias = B.state.categorias.filter(c => c.id !== 'pensao' && c.id !== 'seguros');
  for (const m of B.MIGRACOES.filter(m => m.n === 3 || m.n === 4)) await m.fn();
  conferir('Passos 3 e 4 devolvem Pensão e Seguros a quem não tinha', !!B.state.categorias.find(c => c.id === 'pensao') && !!B.state.categorias.find(c => c.id === 'seguros'));
  const nCats = B.state.categorias.length;
  for (const m of B.MIGRACOES.filter(m => m.n === 3 || m.n === 4)) await m.fn();
  igual('Rodar de novo não duplica categoria', B.state.categorias.length, nCats);

  /* ---------- &amp; do OFX ---------- */
  secao('Caracteres especiais do OFX (&amp;)');
  igual('"SABOR &amp; ARTE" vira "SABOR & ARTE"', B.decodificarXML('SABOR &amp; ARTE'), 'SABOR & ARTE');
  igual('&lt; &gt; &quot; &apos; e números (&#38; &#x26;)', B.decodificarXML('&lt;a&gt; &quot;b&quot; d&apos;c &#38; &#x26;'), '<a> "b" d\'c & &');
  igual('"&amp;amp;" (escrito duas vezes) também', B.decodificarXML('M&amp;amp;M'), 'M&M');
  igual('"&" sozinho e texto comum ficam como estão', B.decodificarXML('A & B; C&D'), 'A & B; C&D');
  zerar();
  B.state.lancamentos.push(tx('2026-03-01', -92, 'RESTAURANTE SABOR &amp; ARTE'), tx('2026-03-02', -10, 'PADARIA'));
  B.state.regras = [{ texto: 'RESTAURANTE SABOR AMP ARTE', catId: 'alimentacao', subId: '' }, { texto: 'PADARIA', catId: 'alimentacao', subId: '' }];
  const rx = B.migrarEntidadesXML();
  igual('Passo 6: descrição gravada é consertada', B.state.lancamentos[0].desc, 'RESTAURANTE SABOR & ARTE');
  igual('Passo 6: só regrava o que mudou', rx.lancamentos.length, 1);
  igual('Passo 6: regra feita com "AMP" perde a palavra solta', B.state.regras[0].texto, 'RESTAURANTE SABOR ARTE');
  conferir('Regra consertada casa com a descrição consertada', B.classificarPorRegra('RESTAURANTE SABOR & ARTE', -92)?.catId === 'alimentacao');

  /* ---------- Regra com faixa de valor e nome ---------- */
  secao('Regra com faixa de valor e nome (DECISOES 25)');
  zerar();
  B.state.regras = [
    { texto: 'PIX ENVIADO MARIA TESTE', catId: 'pix', subId: '' },
    { texto: 'PIX ENVIADO MARIA TESTE', catId: 'moradia', subId: 'aluguel', min: 1000, max: 2000, nome: 'Aluguel' }
  ];
  igual('R$ 1.500 cai na regra com faixa (Moradia), mesmo ela estando depois na lista', B.classificarPorRegra('PIX ENVIADO MARIA TESTE', -1500)?.catId, 'moradia');
  igual('R$ 50 cai na regra sem faixa (Pix)', B.classificarPorRegra('PIX ENVIADO MARIA TESTE', -50)?.catId, 'pix');
  igual('Limites entram: R$ 2.000,00 ainda é aluguel', B.classificarPorRegra('PIX ENVIADO MARIA TESTE', -2000)?.catId, 'moradia');
  igual('Nome na lista vem da regra que pega', B.nomeExibido(tx('2026-03-05', -1500, 'PIX ENVIADO MARIA TESTE')), 'Aluguel');
  igual('Fora da faixa, fica a descrição do banco', B.nomeExibido(tx('2026-03-05', -50, 'PIX ENVIADO MARIA TESTE')), 'PIX ENVIADO MARIA TESTE');
  conferir('casaFaixa sem limites aceita qualquer valor', B.casaFaixa({}, -99999) && B.casaFaixa({ min: 10 }, -10) && !B.casaFaixa({ max: 10 }, -10.01));

  /* ---------- Competência ---------- */
  secao('Mês de competência (DECISOES 26)');
  zerar();
  B.state.lancamentos.push(
    tx('2026-12-05', -200, 'CEMIG CONTA DE NOVEMBRO', { catId: 'moradia', competencia: '2026-11' }),
    tx('2026-12-10', -50, 'PADARIA', { catId: 'alimentacao' }));
  const rNov = B.resumoMes('2026-11'), rDez = B.resumoMes('2026-12');
  igual('Novembro: a conta paga em dezembro conta nos gastos de novembro', rNov.gastos, 200);
  igual('Novembro: mas não passou no banco em novembro (Saiu 0)', rNov.saiu, 0);
  igual('Dezembro: gastos só a padaria', rDez.gastos, 50);
  igual('Dezembro: Saiu do banco tem os dois (igual ao extrato)', rDez.saiu, 250);
  igual('mesDe usa a competência', B.mesDe(B.state.lancamentos[0]), '2026-11');
  const ano = B.resumoAno('2026');
  igual('Ano: gastos somam os dois meses', ano.gastos, 250);
  igual('Ano: maior categoria é Moradia', ano.cats[0]?.[0], 'moradia');

  // Parte de cada pessoa na categoria do ano (cartão "Onde mais gastou"): inteira, ou só a parte marcada
  zerar();
  B.state.lancamentos.push(
    tx('2026-03-10', -1000, 'CLINICA SORRISO', { catId: 'saude', pessoas: ['pX'] }),
    tx('2026-07-15', -600, 'PLANO SAUDE ALFA', { catId: 'saude', pessoas: ['pX'], partes: { pX: 50 } }),
    tx('2026-11-02', -400, 'FARMACIA BEM', { catId: 'saude' }));
  const anoP = B.resumoAno('2026');
  igual('Ano: parte da pessoa em Saúde = 1.000 + metade de 600', anoP.porCatPes.saude?.pX, 1300);
  igual('Ano: Saúde inteira continua 2.000', anoP.cats.find(c => c[0] === 'saude')?.[1], 2000);

  /* ---------- Sobra do reembolso ---------- */
  secao('Reembolso maior que o gasto (DECISOES 27)');
  zerar();
  B.state.exemplo = true; // não grava no banco
  const gasto = tx('2026-04-10', -100, 'PIZZARIA', { catId: 'alimentacao' });
  const pixA = tx('2026-04-11', 80, 'PIX RECEBIDO AMIGA A');
  const pixB = tx('2026-04-11', 70, 'PIX RECEBIDO AMIGA B');
  B.state.lancamentos.push(gasto, pixA, pixB);
  await B.aplicarVaquinha(gasto, [pixA, pixB]);
  igual('O gasto fica zerado (sua parte 0)', B.valorNoTotal(gasto), 0);
  igual('O Pix usado inteiro vira "não conta"', pixA.catId, 'transf');
  igual('O Pix com sobra não vira "não conta"', pixB.catId, '');
  igual('Sobram R$ 50 desse Pix', B.valorLiquidoEntrada(pixB), 50);
  igual('Entrou do mês = só a sobra (R$ 50)', B.resumoMes('2026-04').entrou, 50);
  B.state.exemplo = false;

  /* ---------- CSV com cabeçalho do banco ---------- */
  secao('CSV do BB (linhas de título antes do cabeçalho)');
  try {
    const blob = await (await fetch('bb_conta.csv')).blob();
    const txt = await B.lerArquivoTexto(new File([blob], 'bb_conta.csv'));
    const p = window.BolsoNucleo.parseCSVBruto(txt);
    igual('Acha o cabeçalho na 4ª linha', p.headers.slice(0, 2), ['Data', 'Histórico']);
    conferir('Colunas de crédito e débito separadas', p.headers.some(h => /Cr[ée]dito/.test(h)) && p.headers.some(h => /D[ée]bito/.test(h)));
    conferir('Linhas de título e agência ficam de fora', !p.rows.some(r => /Ag[êe]ncia|Extrato de Conta/.test(r.join(' '))));
  } catch (e) {
    conferir('bb_conta.csv lido', false, e.message);
  }
  const p2 = window.BolsoNucleo.parseCSVBruto('Data;Lançamento;Detalhes;Valor;Tipo Lançamento\n01/05/2026;Pix - Enviado;Fulana;100,00;Saída\n02/05/2026;Pix - Recebido;Ciclano;30,00;Entrada');
  igual('CSV com cabeçalho na 1ª linha continua igual', p2.headers, ['Data', 'Lançamento', 'Detalhes', 'Valor', 'Tipo Lançamento']);

  /* ---------- Arquivos de exemplo ---------- */
  secao('Leitura de OFX (arquivos em testes/)');
  for (const nome of ['bradesco_conta_sgml_1252.ofx', 'santander_conta_sgml.ofx', 'santander_cartao_xml_utf8.ofx']) {
    try {
      const blob = await (await fetch(nome)).blob();
      const txt = await B.lerArquivoTexto(new File([blob], nome));
      const res = B.parseOFX(txt, nome);
      const itens = res.itens || [];
      conferir(`${nome}: ${itens.length} lançamentos, datas e valores válidos`,
        itens.length > 0 && itens.every(i => /^\d{4}-\d{2}-\d{2}$/.test(i.data) && Number.isFinite(i.valor)));
      conferir(`${nome}: acentos lidos certo (sem �)`, !itens.some(i => i.desc.includes('�')));
      conferir(`${nome}: sem "&amp;" nas descrições`, !itens.some(i => /&(amp|lt|gt|quot|apos|#\d+);/.test(i.desc)));
    } catch (e) {
      conferir(`${nome}: leu sem erro`, false, e.message);
    }
  }

  /* ---------- Segurança ---------- */
  secao('Classificar sozinho o que se repete (DECISOES 29)');
  {
    zerar();
    const restaurante = (d, v) => tx(d, v, 'ESTRELA DO ZECA · Compra com Cartão', { catId: 'alimentacao', subId: 'restaurante', catOrigem: 'usuario' });
    B.state.lancamentos.push(restaurante('2026-01-03', -40), restaurante('2026-01-10', -52));
    const novo = { desc: 'ESTRELA DO ZECA · Compra com Cartão', valor: -47 };
    igual('2 vezes ainda não basta', B.classificarNaImportacao(novo.desc, novo.valor, B.indiceRepeticao()), null);
    B.state.lancamentos.push(restaurante('2026-01-17', -38));
    igual('3 vezes na mesma categoria: classifica, marcado como repetição',
      B.classificarNaImportacao(novo.desc, novo.valor, B.indiceRepeticao()), { catId: 'alimentacao', subId: 'restaurante', origem: 'repeticao' });
    igual('Não vale para entrada com o mesmo nome', B.classificarNaImportacao(novo.desc, 47, B.indiceRepeticao()), null);
    B.state.lancamentos.push(tx('2026-01-20', -60, 'ESTRELA DO ZECA · Compra com Cartão', { catId: 'lazer', subId: '', catOrigem: 'usuario' }));
    igual('Uma vez em outra categoria: não arrisca', B.classificarNaImportacao(novo.desc, novo.valor, B.indiceRepeticao()), null);

    zerar();
    const pix = (d, v) => tx(d, v, 'PAOLO SOUZA · Pix - Enviado', { catId: 'moradia', subId: '', catOrigem: 'usuario' });
    B.state.lancamentos.push(pix('2026-01-05', -150), pix('2026-02-05', -160), pix('2026-03-05', -150));
    igual('Pix para a mesma pessoa com valor parecido: classifica',
      B.classificarNaImportacao('PAOLO SOUZA · Pix - Enviado', -155, B.indiceRepeticao()), { catId: 'moradia', subId: '', origem: 'repeticao' });
    const outroValor = B.classificarNaImportacao('PAOLO SOUZA · Pix - Enviado', -900, B.indiceRepeticao());
    conferir('Pix para a mesma pessoa com valor bem diferente: não usa a repetição', !outroValor || outroValor.origem !== 'repeticao', JSON.stringify(outroValor));

    zerar();
    B.state.lancamentos.push(...['01', '08', '15'].map(dd => tx(`2026-01-${dd}`, -20, 'ESTRELA DO ZECA · Compra com Cartão', { catId: 'alimentacao', subId: 'restaurante', catOrigem: 'repeticao' })));
    igual('O que a repetição classificou não conta como repetição (não se reforça sozinha)',
      B.classificarNaImportacao('ESTRELA DO ZECA · Compra com Cartão', -20, B.indiceRepeticao()), null);

    zerar();
    B.state.lancamentos.push(...['01', '08', '15'].map(dd => tx(`2026-01-${dd}`, -20, 'ESTRELA DO ZECA · Compra com Cartão', { catId: 'alimentacao', subId: 'restaurante', catOrigem: 'usuario' })));
    B.state.regras = [{ id: 'r1', texto: 'ESTRELA DO ZECA', catId: 'lazer', subId: '' }];
    igual('Regra dela vem antes da repetição', B.classificarNaImportacao('ESTRELA DO ZECA · Compra com Cartão', -20, B.indiceRepeticao()).origem, 'regra');
    localStorage.setItem('bolso-auto-repeticao', '0');
    B.state.regras = [];
    igual('Desligado em Ajustes: não classifica pela repetição', B.indiceRepeticao(), null);
    localStorage.removeItem('bolso-auto-repeticao');
  }

  secao('Menos toques: Pix genérico, botões com subcategoria, grupo de Pix (DECISOES 30)');
  {
    zerar();
    igual('Pix para pessoa sem regra não entra sozinho em "Pix e transferências"',
      B.classificarNaImportacao('JOSEFINA SOUZA · Pix - Enviado', -80, B.indiceRepeticao()), null);
    const chipsPix = B.sugerirChipsTriagem(tx('2026-02-01', -80, 'JOSEFINA SOUZA · Pix - Enviado'));
    conferir('…mas "Pix e transferências" continua como sugestão nos botões', chipsPix.some(c => c.catId === 'pix'), JSON.stringify(chipsPix));
    igual('OMINT SEGUROS é seguro de vida, não plano de saúde', B.classificarPorRegra('OMINT SEGUROS S A PAGAMENTO DE BOLETO', -300)?.subId, 'vida');
    igual('OMINT sozinho continua plano de saúde', B.classificarPorRegra('OMINT SAUDE PAGAMENTO DE BOLETO', -900)?.subId, 'plano');

    zerar();
    B.state.lancamentos.push(...['03', '10', '17', '24'].map((dd, i) =>
      tx(`2026-01-${dd}`, -30 - i, `LUGAR ${i} · Compra com Cartão`, { catId: 'alimentacao', subId: 'restaurante', catOrigem: 'usuario' })));
    B.treinarIA();
    const chips = B.sugerirChipsTriagem(tx('2026-02-01', -35, 'LUGAR NOVO · Compra com Cartão'));
    conferir('Botão já vem com a subcategoria mais usada (Restaurante)', chips.some(c => c.catId === 'alimentacao' && c.subId === 'restaurante'), JSON.stringify(chips));

    zerar();
    const p1 = tx('2026-03-01', -100, 'PAOLO SOUZA · Pix - Enviado', { catId: 'lazer', subId: '', catOrigem: 'usuario' });
    const p2 = tx('2026-03-08', -110, 'PAOLO SOUZA · Pix - Enviado');
    const p3 = tx('2026-03-15', -600, 'PAOLO SOUZA · Pix - Enviado');
    const p4 = tx('2026-03-20', -100, 'CARLOS EDU · Pix - Enviado');
    B.state.lancamentos.push(p1, p2, p3, p4);
    const g = B.grupoPix(p1).map(x => x.id);
    igual('Classificar um Pix leva junto só o da mesma pessoa com valor parecido', g, [p2.id]);
  }

  secao('Segurança e organização');
  conferir('Limites da vaquinha não podem ser mudados por engano (POLITICA congelada)', Object.isFrozen(B.POLITICA) && Object.isFrozen(B.POLITICA.vaquinha));
  try {
    const html = await (await fetch('../index.html', { cache: 'no-store' })).text();
    conferir('index.html tem a trava connect-src \'self\'', /Content-Security-Policy[^>]*connect-src 'self'/.test(html));
    conferir('index.html não tem script embutido', !/<script>(?!\s*<\/script>)/.test(html));
    // DECISOES 32: arquivos com a versão no endereço, todos iguais a VERSAO e ao sw.js
    const locais = [...html.matchAll(/(?:src|href)="([^":]+\.(?:js|css))(\?v=([^"]*))?"/g)];
    const semVersao = locais.filter(m => m[3] !== B.VERSAO).map(m => m[1]);
    igual('Todo .js e .css do index.html tem ?v= igual a VERSAO', semVersao, []);
    const sw = await (await fetch('../sw.js', { cache: 'no-store' })).text();
    igual('sw.js tem a mesma versão do app', (sw.match(/const V = '([^']+)'/) || [])[1], B.VERSAO);
    const doApp = [...html.matchAll(/(?:src|href)="([^":?]+\.(?:js|css))\?v=/g)].map(m => m[1]).sort();
    const noSw = JSON.parse((sw.match(/const DO_APP = (\[[^\]]+\])/) || [, '[]'])[1].replace(/'/g, '"')).sort();
    igual('O sw.js guarda os mesmos arquivos que o index.html carrega', noSw, doApp);
  } catch (e) {
    conferir('index.html lido', false, e.message);
  }

  const placar = document.getElementById('placar');
  placar.textContent = falhas ? `${falhas} ${falhas === 1 ? 'falhou' : 'falharam'}, ${ok} passaram` : `Todos os ${ok} testes passaram`;
  placar.className = falhas ? 'erro' : 'ok';
  document.title = `${falhas ? '✗' : '✓'} Bolso · testes`;
})();
