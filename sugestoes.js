// Bolso · sugestões de vaquinha e devolução (DECISOES.md, itens 13 a 15).
// Só encontram os casos; quem aplica, desfaz e mostra é o app.js. Os limites ficam em POLITICA (dados-padrao.js).
// O app entrega o que estas funções precisam dele (estado e algumas funções) ao chamar BolsoSugestoes({...}).
(() => {
  'use strict';

  const { norm, round2, somaR } = BolsoUtil;
  const { POLITICA } = BolsoPadrao;

  window.BolsoSugestoes = ({ state, RE_ESTORNO, ehCartao, ehMov, limparPrefixos, nomeDaTransf, pareceMesmaTitularidade, valorLiquidoGasto }) => {
    const diaNum = tx => Date.parse(`${tx.data}T12:00:00Z`) / 86400000;
    /** Quem mandou: 1ª palavra + 2 letras da 2ª (o banco corta: "CAROLINA SC" e "CAROLINA SCHUC" são a mesma pessoa). */
    function chaveRemetente(tx) {
      const nome = norm(limparPrefixos(tx.desc).split(' · ')[0]).replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(Boolean);
      return nome.length ? `${nome[0]} ${(nome[1] || '').slice(0, 2)}`.trim() : '';
    }
    /** Quem manda dinheiro em vários meses (salário, pensão, alguém da família) não entra em vaquinha. */
    function remetentesRecorrentes() {
      const meses = {};
      for (const e of state.lancamentos) {
        if (e.valor <= 0) continue;
        const k = chaveRemetente(e);
        if (!k) continue;
        (meses[k] = meses[k] || new Set()).add(e.data.slice(0, 7));
      }
      return new Set(Object.keys(meses).filter(k => meses[k].size >= 3));
    }
    /** Entrada que pode ser parte de vaquinha (de pessoa ou empresa), ainda não usada. */
    function entradaLivre(e, recorrentes) {
      if (e.valor <= 0 || e.vaquinhaDe || e.usadoAbate > 0 || e.estornoDe) return false;
      if (e.pessoas && e.pessoas.length) return false;
      if (['salario', 'pensao'].includes(e.catId)) return false; // pagamento de paciente, salário e pensão não são vaquinha
      if (ehMov(e) && e.catOrigem !== 'regra') return false;
      const t = norm(e.desc);
      // rendimento do banco e cashback não são de vaquinha (mas "Rendimentos > Divisão de gastos" pode ser)
      if (/RENDIMENTO|REND PAGO|JUROS|DIVIDENDO|CASHBACK|COR JURS/.test(t)) return false;
      if (RE_ESTORNO.test(t) || pareceMesmaTitularidade(t)) return false;
      return !recorrentes.has(chaveRemetente(e));
    }

    /**
     * Procura vaquinhas: gasto de R$ 100 ou mais e, de 3 dias antes a 7 depois, Pix recebidos de pelo
     * menos 3 remetentes diferentes, cada um até 40% do gasto, somando de 30% a 120% dele.
     * Também acha quem completa depois: Pix novo de quem já mandou para uma vaquinha, até 30 dias.
     */
    function sugestoesVaquinha() {
      const P = POLITICA.vaquinha;
      const nao = new Set(state.vaqNao || []);
      const recorrentes = remetentesRecorrentes();
      const livres = state.lancamentos.filter(e => entradaLivre(e, recorrentes));
      const usadas = new Set();
      const novas = [];
      const gastos = state.lancamentos.filter(g => g.valor <= -P.gastoMin && !ehMov(g) && !g.vaquinha && !nao.has(g.id)
        && !ehCartao(g.contaId) && valorLiquidoGasto(g) >= P.gastoMin);
      const cands = [];
      for (const g of gastos) {
        const v = Math.abs(g.valor);
        const dg = diaNum(g);
        const es = livres.filter(e => diaNum(e) >= dg - P.diasAntes && diaNum(e) <= dg + P.diasDepois && e.valor <= v * P.maxPorPessoa);
        const quem = new Set(es.map(chaveRemetente));
        const soma = somaR(es, e => e.valor);
        if (quem.size < P.minPessoas || soma < v * P.somaMin || soma > v * P.somaMax) continue;
        const mesmoDia = es.filter(e => e.data === g.data).length;
        cands.push({ g, es, soma: round2(soma), pessoas: quem.size, nota: mesmoDia * 10 - Math.abs(soma - v) / v });
      }
      for (const c of cands.sort((a, b) => b.nota - a.nota)) {
        const es = c.es.filter(e => !usadas.has(e.id));
        if (es.length < P.minPessoas) continue;
        es.forEach(e => usadas.add(e.id));
        novas.push({ tipo: 'nova', g: c.g, es, soma: somaR(es, e => e.valor), pessoas: new Set(es.map(chaveRemetente)).size });
      }
      // quem completa depois
      const atrasadas = [];
      for (const g of state.lancamentos.filter(x => x.vaquinha && x.vaquinha.tipo !== 'devolucao')) {
        const quem = new Set(state.lancamentos.filter(e => e.vaquinhaDe === g.id).map(chaveRemetente));
        const dg = diaNum(g);
        for (const e of livres) {
          if (usadas.has(e.id) || nao.has(`${g.id}:${e.id}`)) continue;
          if (diaNum(e) < dg - P.diasAntes || diaNum(e) > dg + P.diasCompletar || e.valor > Math.abs(g.valor) * P.maxPorPessoa) continue;
          if (!quem.has(chaveRemetente(e))) continue;
          usadas.add(e.id);
          atrasadas.push({ tipo: 'atrasada', g, es: [e], soma: e.valor, pessoas: 1 });
        }
      }
      return [...novas, ...atrasadas];
    }

    /** "JOSEFINA N" e "JOSEFINA NUNE" são a mesma pessoa (o banco corta o nome de jeitos diferentes). */
    const nomesBatem = (a, b) => {
      const x = a.split(' '), y = b.split(' ');
      return x.length >= 2 && y.length >= 2 && x[0] === y[0] && (x[1].startsWith(y[1]) || y[1].startsWith(x[1]));
    };
    /** Até 4 lançamentos que somam exatamente o valor (ou null). */
    function somaExata(es, alvo) {
      const n = Math.min(es.length, 10);
      for (let m = 1; m < (1 << n); m++) {
        let soma = 0, k = 0;
        const c = [];
        for (let i = 0; i < n; i++) if (m & (1 << i)) { soma += es[i].valor; c.push(es[i]); k++; }
        if (k <= POLITICA.devolucao.maxPix && Math.abs(soma - alvo) < 0.005) return c;
      }
      return null;
    }

    /**
     * Dinheiro que saiu e voltou, e não é dela: nem gasto, nem entrada.
     * 1) Mesmo nome e mesmo valor, nos dois sentidos, em até 10 dias: paciente pagou na conta errada e ela
     *    devolveu (entrou e saiu), ou ela mandou e a pessoa devolveu (saiu e entrou).
     * 2) Valor com centavos devolvido exato pela mesma pessoa, em até 4 Pix, de 3 dias antes a 10 depois
     *    (pagou R$ 1.923,19 pela irmã e a irmã mandou R$ 1.100 + R$ 823,19). Valor redondo fica de fora:
     *    R$ 500 que sai e R$ 500 que entra é coincidência demais.
     */
    function sugestoesDevolucao() {
      const P = POLITICA.devolucao;
      const nao = new Set(state.vaqNao || []);
      const livre = tx => !ehMov(tx) && !tx.vaquinha && !tx.vaquinhaDe && !(tx.abatido > 0) && !(tx.usadoAbate > 0)
        && !tx.estornoDe && !tx.estornoPor;
      const nome = tx => nomeDaTransf(tx.desc);
      const redondo = v => Math.abs(v - Math.round(v / 10) * 10) < 0.005;
      const ents = state.lancamentos.filter(e => e.valor > 0 && livre(e) && !(e.pessoas && e.pessoas.length)
        && !RE_ESTORNO.test(norm(e.desc)) && !pareceMesmaTitularidade(norm(e.desc)) && !/RENDIMENTO|JUROS|CASHBACK/.test(norm(e.desc)));
      const usados = new Set();
      const out = [];
      const gastos = state.lancamentos.filter(g => g.valor <= -P.gastoMin && livre(g) && !ehCartao(g.contaId) && !nao.has(`dev:${g.id}`))
        .sort((a, b) => a.data.localeCompare(b.data));
      for (const g of gastos) {
        const v = round2(-g.valor);
        const dg = diaNum(g);
        const ng = nome(g);
        const par = ents.find(e => !usados.has(e.id) && Math.abs(e.valor - v) < 0.005 && Math.abs(diaNum(e) - dg) <= P.diasMesmoValor && nomesBatem(nome(e), ng));
        if (par) {
          usados.add(par.id);
          out.push({ tipo: 'devolucao', g, es: [par], soma: v, mesmoNome: true, pessoas: 1 });
          continue;
        }
        if (v < P.exatoMin || redondo(v)) continue;
        const cand = ents.filter(e => !usados.has(e.id) && diaNum(e) >= dg - P.diasAntes && diaNum(e) <= dg + P.diasDepois && e.valor <= v + 0.005);
        const grupos = [];
        for (const e of cand) {
          const gr = grupos.find(x => nomesBatem(nome(x[0]), nome(e)));
          if (gr) gr.push(e); else grupos.push([e]);
        }
        for (const es of grupos) {
          const comb = somaExata(es, v);
          if (!comb) continue;
          comb.forEach(e => usados.add(e.id));
          out.push({ tipo: 'devolucao', g, es: comb, soma: v, mesmoNome: false, pessoas: 1 });
          break;
        }
      }
      return out;
    }

    return { chaveRemetente, nomesBatem, somaExata, sugestoesVaquinha, sugestoesDevolucao };
  };
})();
