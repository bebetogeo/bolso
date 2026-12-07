/* Bolso — funções puras: números, datas e texto, leitura de extratos (OFX, CSV) e conferência da cópia de
   segurança. Não mexem na tela nem no IndexedDB; rodam no navegador e no Node (npm test). */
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

  /*
   * Dinheiro em centavos inteiros (DECISOES.md, item 22). O valor de cada lançamento fica guardado em reais
   * com 2 casas exatas; as somas são feitas em centavos, para 0,10 + 0,20 dar 0,30 e não 0,30000000000000004.
   */
  const cent = v => Math.round((Number(v) || 0) * 100);
  /** Soma em centavos: somaR(lista) soma os números; somaR(lista, tx => tx.valor) soma um campo. */
  const somaR = (lista, f = x => x) => lista.reduce((a, x) => a + cent(f(x)), 0) / 100;

  // Arquivos que dizem ser windows-1252 mas vêm em UTF-8 (o OFX da XP) ficavam com "automÃ¡tico".
  const BYTE_1252 = (() => {
    const dec = new TextDecoder('windows-1252');
    const m = new Map();
    for (let b = 0; b < 256; b++) m.set(dec.decode(Uint8Array.of(b)), b);
    return m;
  })();
  function consertarAcentos(s) {
    if (!/[ÃÂ][\u0080-ÿ‘-›€ŒœŠšŸŽžƒˆ˜]/.test(s)) return s;
    try {
      const bytes = Uint8Array.from([...s].map(ch => {
        if (!BYTE_1252.has(ch)) throw new Error('fora do 1252');
        return BYTE_1252.get(ch);
      }));
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return s;
    }
  }

  /**
   * Texto de arquivo XML (OFX novo) vem com & < > " ' escritos como &amp; &lt; &gt; &quot; &apos;
   * ou &#38;. Sem traduzir, "SABOR & ARTE" aparecia como "SABOR &amp; ARTE".
   */
  const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  const RE_ENTIDADE = /&(?:(amp|lt|gt|quot|apos|nbsp)|#(\d{1,6})|#x([0-9a-f]{1,6}));/gi;
  function decodificarXML(s) {
    let txt = String(s ?? '');
    // até 2 voltas: alguns bancos escrevem "&amp;amp;"
    for (let i = 0; i < 2 && RE_ENTIDADE.test(txt); i++) {
      RE_ENTIDADE.lastIndex = 0;
      txt = txt.replace(RE_ENTIDADE, (m, nome, dec, hex) => {
        if (nome) return ENTIDADES[nome.toLowerCase()];
        const cp = dec ? Number(dec) : parseInt(hex, 16);
        return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
      });
    }
    RE_ENTIDADE.lastIndex = 0;
    return txt;
  }

  async function lerArquivoTexto(file) {
    const buf = await file.arrayBuffer();
    let txt;
    try {
      txt = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
      txt = new TextDecoder('windows-1252').decode(buf);
    }
    return txt.replace(/^﻿/, '');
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
      return m ? decodificarXML(m[1]).trim() : '';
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

    // Separador: o que dá mais colunas na maioria das linhas (a 1ª linha pode ser um título do banco,
    // como "Extrato de Conta Corrente;;;;;" no BB).
    const amostra = linhas.slice(0, 20);
    let delim = ';';
    let maxCols = 0;
    for (const d of [';', ',', '\t']) {
      const cont = {};
      for (const l of amostra) { const n = splitCSVLine(l, d).length; cont[n] = (cont[n] || 0) + 1; }
      const [cols] = Object.entries(cont).filter(([n]) => n > 1).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0] || [1];
      if (Number(cols) > maxCols) {
        maxCols = Number(cols);
        delim = d;
      }
    }
    if (maxCols < 2) return null;

    const rows = linhas.map(l => splitCSVLine(l, delim)).filter(r => r.some(c => c !== ''));
    // Cabeçalho: a 1ª linha (entre as 15 primeiras) com uma coluna de data e uma de valor/descrição.
    // Linhas antes dela (agência, conta, título) ficam de fora.
    const RE_DATA = /^(DATA|DATE|DT)\b/;
    const RE_OUTRA = /VALOR|AMOUNT|CREDITO|DEBITO|HISTORICO|DESCRICAO|ESTABELECIMENTO|LANCAMENTO|TITULO|MEMO/;
    let iCab = rows.slice(0, 15).findIndex(r => r.some(c => RE_DATA.test(norm(c))) && r.some(c => RE_OUTRA.test(norm(c))));
    if (iCab < 0) {
      const primeira = rows[0];
      iCab = primeira.some(c => /data|date|desc|estab|hist|lanc|valor|amount|parcela/i.test(norm(c))) ? 0 : -1;
    }
    const headers = iCab >= 0 ? rows[iCab] : rows[0].map((_, idx) => `Coluna ${idx + 1}`);
    const dataRows = rows.slice(iCab + 1);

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

  const api = {
    norm, parseValor, parseData, round2, cent, somaR, BYTE_1252, consertarAcentos, decodificarXML,
    lerArquivoTexto, RE_TIPO_BANCO, limparContraparte, limparDescOFX, limparDescricao, parseOFX,
    splitCSVLine, parseCSVBruto, campoCSV, validarBackup
  };
  g.BolsoNucleo = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
