/* Bolso — funções puras de importação e de cópia de segurança, separadas do app para poder ser testadas
   (npm test). Não mexem na tela nem no IndexedDB. */
(function (g) {
  'use strict';

  function norm(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9\s*]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseValor(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
    let s = String(raw || '').trim().replace(/[R$\s]/g, '');
    if (!s) return NaN;
    const negParen = /^\(.*\)$/.test(s);
    if (negParen) s = s.slice(1, -1);
    const hasComma = s.includes(',');
    const hasDot = s.includes('.');
    if (hasComma && hasDot) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
        s = s.replace(/\./g, '').replace(',', '.');
      } else {
        s = s.replace(/,/g, '');
      }
    } else if (hasComma) {
      s = s.replace(',', '.');
    }
    const n = parseFloat(s);
    if (!Number.isFinite(n)) return NaN;
    return negParen ? -Math.abs(n) : n;
  }

  function parseData(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    let m = s.match(/^(\d{4})[-/]?(\d{2})[-/]?(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
    if (m) {
      const y = m[3].length === 2 ? `20${m[3]}` : m[3];
      return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }
    return null;
  }

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  // No OFX do BB, NAME é o tipo ("Compra com Cartão") e MEMO a loja ou pessoa, com data, hora e CPF/CNPJ na frente.
  const RE_TIPO_BANCO = /^(COMPRA COM CARTAO|COMPRA NO DEBITO|PIX ENVIADO|PIX RECEBIDO|PIX|PAGAMENTO DE BOLETO|PAGAMENTO|TED|DOC|TRANSFERENCIA|SAQUE|DEPOSITO)\b/;

  function limparContraparte(s) {
    return String(s || '')
      .replace(/^\s*\d{2}\/\d{2}(\/\d{2,4})?\s+\d{2}:\d{2}\s*/, '')
      .replace(/^\s*[\d.\/-]{8,}\s+/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function limparDescOFX(name, memo) {
    const n = limparContraparte(name);
    const m = limparContraparte(memo);
    if (!n && !m) return 'Lançamento OFX';
    if (!n) return m;
    if (!m || norm(n) === norm(m)) return n;
    return RE_TIPO_BANCO.test(norm(n)) ? `${m} · ${n}` : `${n} · ${m}`;
  }

  /** Mesma limpeza para descrições salvas por versões anteriores ("Pix - Enviado · 04/09 00:14 50.085.213 NOME"). */
  function limparDescricao(desc) {
    const partes = String(desc || '').split(' · ');
    return partes.length === 2 ? limparDescOFX(partes[0], partes[1]) : (limparContraparte(desc) || desc);
  }

  function parseOFX(txt, fileName) {
    const tagVal = (block, tag) => {
      const m = block.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i'));
      return m ? m[1].trim() : '';
    };

    const org = tagVal(txt, 'ORG') || fileName.replace(/\.ofx$/i, '');
    const bankId = tagVal(txt, 'BANKID');
    const acctId = tagVal(txt, 'ACCTID') || 'principal';
    const acctType = tagVal(txt, 'ACCTTYPE').toUpperCase();
    const isCard = acctType === 'CREDITCARD' || /CREDITCARDMSGSRSV1/i.test(txt);

    const ledgerBlock = (txt.match(/<LEDGERBAL>[\s\S]*?<\/LEDGERBAL>/i) || [txt])[0];
    const balAmtRaw = tagVal(ledgerBlock, 'BALAMT') || tagVal(txt, 'BALAMT');
    const dtAsofRaw = tagVal(ledgerBlock, 'DTASOF') || tagVal(txt, 'DTASOF');
    const balAmt = balAmtRaw ? parseValor(balAmtRaw) : NaN;
    const dtAsof = dtAsofRaw ? parseData(dtAsofRaw) : null;

    const chaveConta = `ofx:${bankId}:${acctId}:${isCard ? 'cc' : 'ck'}`;
    const nomeConta = isCard
      ? `Cartão ${org}${acctId !== 'principal' ? ` (${acctId.slice(-4)})` : ''}`
      : `${org}${acctId !== 'principal' ? ` (${acctId})` : ''}`;

    const blocos = txt.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) || [];
    const itens = [];

    for (const b of blocos) {
      const dt = parseData(tagVal(b, 'DTPOSTED'));
      let val = parseValor(tagVal(b, 'TRNAMT'));
      if (!dt || !Number.isFinite(val) || val === 0) continue;
      val = round2(val);

      const fitid = tagVal(b, 'FITID');
      const name = tagVal(b, 'NAME');
      const memo = tagVal(b, 'MEMO');
      const bruta = limparDescOFX(name, memo);
      const desc = Number(bankId) === 260 && g.BolsoPDF ? g.BolsoPDF.limparNubank(bruta) : bruta;

      itens.push({
        data: dt,
        desc,
        descHash: bruta,
        valor: val,
        fitid: fitid || '',
        parcela: ''
      });
    }

    return {
      chaveConta,
      nomeConta,
      codBanco: bankId,
      numeroConta: acctId === 'principal' ? '' : acctId,
      tipoConta: isCard ? 'cartao' : 'corrente',
      saldoExtrato: Number.isFinite(balAmt) ? round2(balAmt) : null,
      saldoExtratoData: dtAsof,
      itens
    };
  }

  function splitCSVLine(line, delim) {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delim && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  function parseCSVBruto(txt) {
    const linhas = txt.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (linhas.length < 2) return null;

    const candDelims = [';', ',', '\t'];
    let delim = ';';
    let maxCols = 0;
    for (const d of candDelims) {
      const cols = splitCSVLine(linhas[0], d).length;
      if (cols > maxCols) {
        maxCols = cols;
        delim = d;
      }
    }
    if (maxCols < 2) return null;

    const rows = linhas.map(l => splitCSVLine(l, delim));
    const firstRow = rows[0];
    const hasHeader = firstRow.some(c => /data|date|desc|estab|hist|lanc|valor|amount|parcela/i.test(norm(c)));
    const headers = hasHeader ? firstRow : firstRow.map((_, idx) => `Coluna ${idx + 1}`);
    const dataRows = hasHeader ? rows.slice(1) : rows;

    return { headers, rows: dataRows };
  }

  /** Campo de texto para o CSV exportado: entre aspas, com aspas dobradas e sem virar fórmula no Excel. */
  function campoCSV(v) {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  }

  const RE_COR = /^#[0-9a-f]{6}$/i;
  const RE_DIA = /^\d{4}-\d{2}-\d{2}$/;
  const ehObjeto = x => Boolean(x) && typeof x === 'object' && !Array.isArray(x);

  /**
   * Confere uma cópia de segurança antes de ela trocar os dados do app.
   * Devolve { ok: true } ou { ok: false, erro }. Cor inválida de categoria é descartada (volta a cor padrão).
   */
  function validarBackup(data) {
    if (!ehObjeto(data) || !Array.isArray(data.lancamentos) || !Array.isArray(data.categorias)) {
      return { ok: false, erro: 'Arquivo de cópia inválido' };
    }
    for (const k of ['contas', 'regras', 'fixasOcultas', 'pessoas']) {
      if (data[k] != null && !Array.isArray(data[k])) return { ok: false, erro: `Cópia inválida: "${k}" não é uma lista` };
    }
    if (data.orcamentos != null && !ehObjeto(data.orcamentos)) return { ok: false, erro: 'Cópia inválida: orçamento corrompido' };

    const ids = new Set();
    const ruins = data.lancamentos.filter(tx => {
      const ok = ehObjeto(tx) && typeof tx.id === 'string' && tx.id && !ids.has(tx.id) &&
        typeof tx.data === 'string' && RE_DIA.test(tx.data) && Number.isFinite(tx.valor);
      if (ok) ids.add(tx.id);
      return !ok;
    });
    if (ruins.length) {
      return { ok: false, erro: `Cópia corrompida: ${ruins.length} ${ruins.length === 1 ? 'lançamento sem' : 'lançamentos sem'} id, data ou valor válidos` };
    }
    for (const c of data.categorias) {
      if (!ehObjeto(c) || typeof c.id !== 'string' || !c.id || typeof c.nome !== 'string') {
        return { ok: false, erro: 'Cópia corrompida: categoria sem id ou nome' };
      }
      if (c.subs != null && !Array.isArray(c.subs)) return { ok: false, erro: `Cópia corrompida: subcategorias de "${c.nome}"` };
      if (c.cor != null && !RE_COR.test(c.cor)) delete c.cor;
    }
    return { ok: true };
  }

  const addMes = (ym, d) => {
    const [a, m] = ym.split('-').map(Number);
    const t = a * 12 + m - 1 + d;
    return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`;
  };

  /**
   * Assinaturas e contas fixas: gastos com o mesmo nome (chave) que saem no máximo 2 vezes por mês,
   * em pelo menos 2 dos últimos 4 meses (contando o atual), ainda ativos (saíram este mês ou no
   * anterior) e com valor parecido (até 25% ou R$ 2 da mediana). Parcelas ficam de fora: acabam.
   *   aumento: nos últimos 1 ou 2 meses passou a ser cobrado mais do que o valor estável de antes (Netflix 39,90 → 44,90)
   *   nova:    só apareceu este mês e no anterior, num histórico que já tinha meses antes
   * `ate` é o último dia considerado; `chave(tx)` agrupa; `ignorar(tx)` tira transferências etc.
   */
  function recorrentes(lancamentos, { ate, chave, ignorar = () => false }) {
    const ym = ate.slice(0, 7);
    const janela = [0, 1, 2, 3, 4, 5, 6].map(i => addMes(ym, -i));
    const recentes = janela.slice(0, 4);
    const grupos = new Map();
    let temHistorico = false;
    for (const tx of lancamentos) {
      const m = (tx.data || '').slice(0, 7);
      if (tx.data > ate) continue;
      if (m <= janela[3]) temHistorico = true;
      if (tx.valor >= 0 || tx.parcela || !janela.includes(m) || ignorar(tx)) continue;
      const k = chave(tx);
      if (!k) continue;
      if (!grupos.has(k)) grupos.set(k, new Map());
      const g = grupos.get(k);
      if (!g.has(m)) g.set(m, []);
      g.get(m).push(tx);
    }

    const itens = [];
    for (const [k, g] of grupos) {
      const todos = janela.filter(m => g.has(m));
      let meses = todos;
      if (!g.has(janela[0]) && !g.has(janela[1])) continue;
      const noMes = g.has(ym);
      // Paga duas vezes por mês e só a primeira saiu: o mês atual ainda não está completo, vale o anterior
      const [ano, mes] = ym.split('-').map(Number);
      const mesAberto = ate.slice(0, 10) < `${ym}-${String(new Date(ano, mes, 0).getDate()).padStart(2, '0')}`;
      if (mesAberto && noMes && meses.length > 1 && g.get(ym).length < g.get(meses[1]).length) meses = meses.slice(1);
      if (recentes.filter(m => g.has(m)).length < 2 || meses.some(m => g.get(m).length > 2)) continue;
      const totais = meses.map(m => -round2(g.get(m).reduce((a, tx) => a + tx.valor, 0)));
      const ref = totais.slice(0, 4);
      const ord = [...ref].sort((a, b) => a - b);
      const h = ord.length >> 1;
      const med = ord.length % 2 ? ord[h] : (ord[h - 1] + ord[h]) / 2;
      if (totais[0] < 1 || ref.some(t => Math.abs(t - med) > Math.max(2, med * 0.25))) continue;

      const ultimo = g.get(noMes ? ym : meses[0]).reduce((a, tx) => (tx.data > a.data ? tx : a));
      // Mesma régua do aviso de aumento (3% sobre o menor e R$ 1): oscilação menor não esconde o reajuste
      const perto = (a, b) => Math.abs(a - b) < Math.max(1, Math.min(a, b) * 0.03);
      const i = totais.findIndex(t => !perto(t, totais[0]));
      const antes = i > 0 ? totais.slice(i) : [];
      const subiu = i > 0 && i <= 2 && totais.slice(0, i).every(t => perto(t, totais[0])) &&
        perto(Math.max(...antes), Math.min(...antes)) && totais[0] - antes[0] >= Math.max(1, antes[0] * 0.03);
      itens.push({
        chave: k,
        desc: ultimo.desc,
        catId: ultimo.catId || '',
        subId: ultimo.subId || '',
        contaId: ultimo.contaId,
        txId: ultimo.id,
        valor: totais[0],
        dia: Number(ultimo.data.slice(8, 10)),
        noMes,
        meses: todos.length,
        aumento: subiu ? { de: antes[0], para: totais[0] } : null,
        nova: temHistorico && todos.length === 2 && g.has(janela[0]) && g.has(janela[1])
      });
    }
    itens.sort((a, b) => b.valor - a.valor);
    return { itens, total: round2(itens.reduce((a, x) => a + x.valor, 0)) };
  }

  const api = { norm, parseValor, parseData, round2, limparDescricao, parseOFX, splitCSVLine, parseCSVBruto, campoCSV, validarBackup, addMes, recorrentes };
  g.BolsoNucleo = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
