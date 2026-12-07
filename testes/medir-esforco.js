/*
 * Medir o esforço: quantos toques por mês a pessoa precisaria para classificar tudo.
 * Refaz a história de uma cópia de segurança como se ela começasse do zero: importa mês a mês, deixa o app
 * classificar sozinho (regras, repetição) e "responde" o que sobrou com a categoria que está na cópia.
 * Conta 1 toque quando a categoria certa está entre os botões rápidos, 3 quando precisa abrir "Outra…",
 * e 3 para consertar cada lançamento que o app classificou errado. Roda só neste navegador.
 */
(() => {
  'use strict';
  const B = window.BolsoTeste;
  const chaveCat = tx => (tx.subId ? `${tx.catId}:${tx.subId}` : tx.catId || '');

  function medirEsforco(copia, opcoes = {}) {
    const cats = Object.fromEntries(copia.categorias.map(c => [c.id, c]));
    // Só o que conta como gasto ou entrada: transferências e faturas o app concilia por outro caminho.
    const verdade = copia.lancamentos
      .filter(t => t.catId && cats[t.catId] && cats[t.catId].tipo !== 'mov')
      .map(t => ({
        id: t.id, contaId: t.contaId, data: t.data, desc: t.desc, ...(t.descHash ? { descHash: t.descHash } : {}),
        valor: t.valor, certo: chaveCat(t), catId: '', subId: '', catOrigem: ''
      }))
      .sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));

    Object.assign(B.state, {
      categorias: JSON.parse(JSON.stringify(copia.categorias)), regras: [], pessoas: [], vaqNao: [], lancamentos: [],
      contas: JSON.parse(JSON.stringify(copia.contas || []))
    });
    B.treinarIA();

    const meses = [...new Set(verdade.map(t => t.data.slice(0, 7)))];
    const linhas = [];
    for (const mes of meses) {
      const lote = verdade.filter(t => t.data.slice(0, 7) === mes);
      const indice = B.indiceRepeticao();
      let sozinhos = 0;
      for (const tx of lote) {
        const sug = B.classificarNaImportacao(tx.descHash || tx.desc, tx.valor, indice);
        if (sug) {
          Object.assign(tx, { catId: sug.catId, subId: sug.subId || '', catOrigem: sug.origem === 'repeticao' ? 'repeticao' : 'regra' });
          sozinhos++;
        }
      }
      B.state.lancamentos.push(...lote);

      let toques = 0, perguntas = 0;
      const responder = tx => {
        const [catId, subId = ''] = tx.certo.split(':');
        const chips = B.sugerirChipsTriagem(tx);
        const acertou = chips.some(c => c.catId === catId && (c.subId || '') === subId);
        toques += acertou ? 1 : 3;
        perguntas++;
        if (opcoes.perguntas) {
          opcoes.perguntas.push({ mes, desc: tx.desc, valor: tx.valor, certo: tx.certo, acertou,
            chips: chips.map(c => (c.subId ? `${c.catId}:${c.subId}` : c.catId)),
            mesmaCatNosChips: chips.some(c => c.catId === catId) });
        }
        Object.assign(tx, { catId, subId, catOrigem: 'usuario' });
        // Como no app: Pix para pessoa leva junto os outros Pix sem categoria para ela com valor parecido;
        // o resto cria regra e aplica aos parecidos.
        if (B.ehPixParaPessoa(tx)) {
          for (const x of B.grupoPix(tx)) Object.assign(x, { catId, subId, catOrigem: 'usuario-grupo' });
        } else {
          const texto = B.sugerirTextoRegra(tx.desc, tx);
          if (texto && !B.state.regras.some(r => r.texto === texto && r.catId === catId && (r.subId || '') === subId)) {
            B.state.regras = B.state.regras.filter(r => r.texto !== texto);
            B.state.regras.unshift({ id: `r${B.state.regras.length}`, texto, catId, subId });
          }
          for (const x of B.parecidosComRegra(texto, tx)) {
            if (x.catOrigem !== 'usuario-grupo') Object.assign(x, { catId, subId, catOrigem: 'regra' });
          }
        }
        B.treinarIA();
      };
      for (const tx of lote) if (!tx.catId) responder(tx);

      // Conserta o que ficou errado (classificado sozinho, por regra ou pelo grupo)
      let erros = 0;
      for (const tx of B.state.lancamentos) {
        if (tx.catOrigem === 'usuario' || chaveCat(tx) === tx.certo) continue;
        erros++;
        toques += 3;
        if (opcoes.detalhes) {
          const salvas = B.state.regras;
          B.state.regras = [];
          const embutida = B.classificarPorRegra(tx.descHash || tx.desc, tx.valor);
          B.state.regras = salvas;
          const deQuem = tx.catOrigem !== 'regra' ? tx.catOrigem
            : embutida && chaveCat(embutida) === chaveCat(tx) ? 'regra embutida' : 'regra dela';
          opcoes.detalhes.push({ mes, deQuem, desc: tx.desc, valor: tx.valor, dado: chaveCat(tx), certo: tx.certo });
        }
        const [catId, subId = ''] = tx.certo.split(':');
        Object.assign(tx, { catId, subId, catOrigem: 'usuario' });
      }
      for (const tx of B.state.lancamentos) if (tx.catOrigem === 'usuario-grupo') tx.catOrigem = 'usuario';
      B.treinarIA();
      linhas.push({ mes, lancamentos: lote.length, sozinhos, perguntas, erros, toques });
    }
    const soma = k => linhas.reduce((a, l) => a + l[k], 0);
    // O primeiro mês é a "arrumação inicial": a média mensal olha os meses seguintes.
    const depois = linhas.slice(1);
    const media = k => (depois.length ? depois.reduce((a, l) => a + l[k], 0) / depois.length : 0);
    return {
      linhas,
      total: { lancamentos: soma('lancamentos'), sozinhos: soma('sozinhos'), perguntas: soma('perguntas'), erros: soma('erros'), toques: soma('toques') },
      porMesDepoisDoPrimeiro: { lancamentos: media('lancamentos'), toques: media('toques'), erros: media('erros') }
    };
  }

  window.medirEsforco = medirEsforco;

  const arq = document.getElementById('arq');
  if (!arq) return;
  arq.onchange = async e => {
    const copia = JSON.parse(await e.target.files[0].text());
    const r = medirEsforco(copia);
    const f = n => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
    document.getElementById('saida').innerHTML = `
      <p><b>${f(r.porMesDepoisDoPrimeiro.toques)} toques por mês</b> depois do primeiro mês
        (${f(r.porMesDepoisDoPrimeiro.lancamentos)} lançamentos por mês; ${f(r.porMesDepoisDoPrimeiro.erros)} consertos por mês).</p>
      <p class="mut">No total: ${r.total.lancamentos} lançamentos, ${r.total.sozinhos} classificados sozinhos na importação,
        ${r.total.perguntas} respondidos, ${r.total.erros} consertados, ${r.total.toques} toques.</p>
      <table><tr><th>Mês</th><th>Lançamentos</th><th>Sozinhos</th><th>Respondidos</th><th>Consertos</th><th>Toques</th></tr>
      ${r.linhas.map(l => `<tr><td>${l.mes}</td><td>${l.lancamentos}</td><td>${l.sozinhos}</td><td>${l.perguntas}</td><td>${l.erros}</td><td>${l.toques}</td></tr>`).join('')}
      </table>`;
  };
})();
