// Bolso · leitura de extratos: texto do arquivo (UTF-8 ou windows-1252), OFX e CSV.
// Devolvem itens { data, desc, valor, ... }; quem decide conta e categoria é o app.
(() => {
  'use strict';

  const { norm, parseValor, parseData, round2, decodificarXML } = BolsoUtil;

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
      const desc = Number(bankId) === 260 && typeof BolsoPDF !== 'undefined' ? BolsoPDF.limparNubank(bruta) : bruta;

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

  window.BolsoLeitor = Object.freeze({
    lerArquivoTexto, RE_TIPO_BANCO, limparContraparte, limparDescOFX, limparDescricao, parseOFX,
    splitCSVLine, parseCSVBruto
  });
})();
