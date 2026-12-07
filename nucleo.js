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
    for (const k of ['contas', 'regras', 'fixasOcultas', 'pessoas', 'metas']) {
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
    for (const m of data.metas || []) {
      if (!ehObjeto(m) || typeof m.id !== 'string' || !m.id || typeof m.nome !== 'string' || !(Number(m.alvo) > 0)) {
        return { ok: false, erro: 'Cópia corrompida: meta sem nome ou valor' };
      }
      if (m.prazo && !/^\d{4}-(0[1-9]|1[0-2])$/.test(m.prazo)) delete m.prazo;
    }
    return { ok: true };
  }


  /**
   * A mesma conta, venha o extrato em OFX ou em PDF: primeiro pela chave do arquivo, depois pelo
   * código do banco + número da conta (só os dígitos, sem zeros à esquerda; com ou sem o dígito
   * verificador; o OFX do Itaú, por exemplo, pode trazer agência e conta juntas).
   */
  function digitosConta(s) {
    return String(s || '').replace(/\D/g, '').replace(/^0+/, '');
  }
  function mesmoNumeroConta(a, b) {
    a = digitosConta(a);
    b = digitosConta(b);
    const pares = [[a, b], [a.slice(0, -1), b], [a, b.slice(0, -1)]];
    return pares.some(([x, y]) => x.length >= 4 && y.length >= 4 && (x.endsWith(y) || y.endsWith(x)));
  }
  function bancoENumero(conta) {
    if (conta.codBanco || conta.numeroConta) return { banco: conta.codBanco, numero: conta.numeroConta };
    const m = /^(?:ofx|pdf):([^:]*):([^:]*):/.exec(conta.chaveOfx || ''); // contas criadas antes da 2.3
    return m ? { banco: m[1], numero: m[2] === 'principal' ? '' : m[2] } : { banco: '', numero: '' };
  }

  /**
   * Junta a cópia de outro aparelho com os dados deste, sem duplicar. O que já está aqui vale mais:
   * conta, categoria, pessoa e regra iguais (pelo id, pelo banco e número da conta ou pelo nome) ficam
   * como estão; só entra o que falta. Lançamento repetido é o de mesmo id, mesmo FITID, mesma data,
   * valor e descrição, ou (vindo de outro formato de arquivo) mesmo valor com até 4 dias de diferença
   * e uma palavra em comum. Não altera `atual` nem `copia`.
   */
  function juntarCopia(atual, copia) {
    const clone = o => JSON.parse(JSON.stringify(o ?? null));
    const d = {
      contas: clone(atual.contas || []),
      categorias: clone(atual.categorias || []),
      regras: clone(atual.regras || []),
      orcamentos: clone(atual.orcamentos || {}),
      fixasOcultas: [...(atual.fixasOcultas || [])],
      pessoas: clone(atual.pessoas || []),
      metas: clone(atual.metas || []),
      lancamentos: clone(atual.lancamentos || [])
    };
    const c = clone(copia);
    const resumo = { novos: 0, repetidos: 0, contasNovas: 0, categoriasNovas: 0, pessoasNovas: 0, regrasNovas: 0, metasNovas: 0 };
    const cent = v => Math.round(v * 100);

    // Contas
    const mapaConta = {};
    for (const ct of c.contas || []) {
      const cartao = x => (x.tipo === 'cartao') === (ct.tipo === 'cartao');
      const bn = bancoENumero(ct);
      const daCopia = (c.lancamentos || []).filter(tx => tx.contaId === ct.id);
      const chaves = new Set(daCopia.map(tx => `${tx.data}|${cent(tx.valor)}`));
      const mesmosLanc = x => {
        if (chaves.size < 3) return false;
        const n = new Set(d.lancamentos.filter(tx => tx.contaId === x.id && chaves.has(`${tx.data}|${cent(tx.valor)}`))
          .map(tx => `${tx.data}|${cent(tx.valor)}`)).size;
        return n >= 3 && n >= chaves.size * 0.3;
      };
      const igual = d.contas.find(x => x.id === ct.id)
        || (ct.chaveOfx && d.contas.find(x => x.chaveOfx === ct.chaveOfx))
        || (bn.banco && bn.numero && d.contas.find(x => {
          const b = bancoENumero(x);
          return cartao(x) && b.banco && Number(b.banco) === Number(bn.banco) && mesmoNumeroConta(b.numero, bn.numero);
        }))
        // Sem banco e número dos dois lados (conta de CSV numa cópia, de OFX na outra): pelos lançamentos em comum
        || d.contas.find(x => cartao(x) && !(bn.banco && bn.numero && bancoENumero(x).banco && bancoENumero(x).numero) && mesmosLanc(x));
      if (igual) {
        mapaConta[ct.id] = igual.id;
        if (!igual.codBanco && ct.codBanco) igual.codBanco = ct.codBanco;
        if (!igual.numeroConta && ct.numeroConta) igual.numeroConta = ct.numeroConta;
        if (ct.saldos) igual.saldos = { ...ct.saldos, ...(igual.saldos || {}) };
        if (typeof ct.saldoExtrato === 'number' && (!igual.saldoExtratoData || (ct.saldoExtratoData || '') > igual.saldoExtratoData)) {
          igual.saldoExtrato = ct.saldoExtrato;
          igual.saldoExtratoData = ct.saldoExtratoData;
        }
      } else {
        mapaConta[ct.id] = ct.id;
        d.contas.push(ct);
        resumo.contasNovas++;
      }
    }

    // Categorias e subcategorias
    const mapaCat = {};
    const mapaSub = {};
    for (const cat of c.categorias || []) {
      const igual = d.categorias.find(x => x.id === cat.id) || d.categorias.find(x => norm(x.nome) === norm(cat.nome));
      if (!igual) {
        mapaCat[cat.id] = cat.id;
        for (const s of cat.subs || []) mapaSub[`${cat.id}|${s.id}`] = s.id;
        d.categorias.push(cat);
        resumo.categoriasNovas++;
        continue;
      }
      mapaCat[cat.id] = igual.id;
      for (const s of cat.subs || []) {
        const subs = igual.subs || (igual.subs = []);
        const sIgual = subs.find(x => x.id === s.id) || subs.find(x => norm(x.nome) === norm(s.nome));
        if (sIgual) mapaSub[`${cat.id}|${s.id}`] = sIgual.id;
        else {
          const id = subs.some(x => x.id === s.id) ? `${s.id}-${subs.length}` : s.id;
          subs.push({ ...s, id });
          mapaSub[`${cat.id}|${s.id}`] = id;
          resumo.categoriasNovas++;
        }
      }
    }
    const catDe = id => (id ? mapaCat[id] ?? id : id);
    const subDe = (catId, subId) => (subId ? mapaSub[`${catId}|${subId}`] ?? subId : subId);

    // Pessoas
    const mapaPes = {};
    for (const p of c.pessoas || []) {
      const igual = d.pessoas.find(x => x.id === p.id) || d.pessoas.find(x => norm(x.nome) === norm(p.nome));
      if (igual) mapaPes[p.id] = igual.id;
      else {
        mapaPes[p.id] = p.id;
        d.pessoas.push(p);
        resumo.pessoasNovas++;
      }
    }
    const comPessoas = o => {
      if (Array.isArray(o.pessoas)) o.pessoas = [...new Set(o.pessoas.map(id => mapaPes[id] ?? id))];
      if (o.partes && typeof o.partes === 'object') {
        o.partes = Object.fromEntries(Object.entries(o.partes).map(([id, v]) => [mapaPes[id] ?? id, v]));
      }
      return o;
    };

    // Regras: as daqui têm prioridade; as novas entram no fim
    const textos = new Set(d.regras.map(r => norm(r.texto)));
    for (const r of c.regras || []) {
      if (!r || textos.has(norm(r.texto))) continue;
      textos.add(norm(r.texto));
      d.regras.push(comPessoas({ ...r, catId: catDe(r.catId), subId: subDe(r.catId, r.subId) }));
      resumo.regrasNovas++;
    }

    for (const [cid, v] of Object.entries(c.orcamentos || {})) {
      const id = catDe(cid);
      if (!(id in d.orcamentos)) d.orcamentos[id] = v;
    }
    for (const k of c.fixasOcultas || []) if (!d.fixasOcultas.includes(k)) d.fixasOcultas.push(k);

    // Metas: a daqui vale (o progresso guardado à mão é deste aparelho); só entram as que faltam
    // Só as metas daqui barram pelo nome: duas metas da cópia com o mesmo nome entram as duas
    const nomesMeta = new Set(d.metas.map(m => norm(m.nome)));
    const idsMeta = new Set(d.metas.map(m => m.id));
    for (const m of c.metas || []) {
      if (!m || idsMeta.has(m.id) || nomesMeta.has(norm(m.nome))) continue;
      idsMeta.add(m.id);
      d.metas.push({ ...m, contaId: m.contaId ? (mapaConta[m.contaId] ?? m.contaId) : '' });
      resumo.metasNovas++;
    }

    // Lançamentos
    const porId = new Map(d.lancamentos.map(tx => [tx.id, tx]));
    const porFitid = new Map();
    const porConteudo = new Map();
    const porValor = new Map();
    const usados = new Set();
    const empilha = (m, k, tx) => { if (!m.has(k)) m.set(k, []); m.get(k).push(tx); };
    for (const tx of d.lancamentos) {
      if (tx.fitid) porFitid.set(`${tx.contaId}|${tx.fitid}|${tx.data}|${cent(tx.valor)}`, tx);
      empilha(porConteudo, `${tx.contaId}|${tx.data}|${cent(tx.valor)}|${norm(tx.descHash || tx.desc)}`, tx);
      empilha(porValor, `${tx.contaId}|${cent(tx.valor)}`, tx);
    }
    // Palavras que todo Pix ou compra tem não dizem que é o mesmo lançamento (Pix para João × Pix para Maria)
    const GENERICAS = new Set('PIX ENVIADO ENVIADA RECEBIDO RECEBIDA TRANSFERENCIA TRANSF TED DOC TEV COMPRA COMPRAS COM CARTAO DEBITO CREDITO PAGAMENTO PAGTO PGTO BOLETO PARA DAS DOS DEB CRED'.split(' '));
    const palavras = s => new Set(norm(s).split(' ').filter(w => w.length >= 3 && !/^\d+$/.test(w) && !GENERICAS.has(w)));
    const dias = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
    const fonteDe = tx => tx.fonte || (tx.fitid ? 'ofx' : 'csv');
    const importado = tx => !!(tx.fitid || tx.hashImport);
    // Duas compras iguais no mesmo dia, cada uma com seu FITID, não são a mesma
    const livre = (lista, tx) => (lista || []).find(x => !usados.has(x) && !(x.fitid && tx.fitid && x.fitid !== tx.fitid));
    const mapaTx = {};
    const novos = [];
    for (const orig of c.lancamentos || []) {
      const tx = comPessoas({ ...orig });
      tx.contaId = mapaConta[tx.contaId] ?? tx.contaId;
      // A chave de importação começa pela conta: com a conta daqui, reimportar o mesmo CSV não repete
      if (tx.hashImport && orig.contaId !== tx.contaId && tx.hashImport.startsWith(`${orig.contaId}|`)) {
        tx.hashImport = tx.contaId + tx.hashImport.slice(orig.contaId.length);
      }
      tx.subId = subDe(tx.catId, tx.subId);
      tx.catId = catDe(tx.catId);
      let igual = porId.get(tx.id)
        || (tx.fitid && porFitid.get(`${tx.contaId}|${tx.fitid}|${tx.data}|${cent(tx.valor)}`))
        || livre(porConteudo.get(`${tx.contaId}|${tx.data}|${cent(tx.valor)}|${norm(tx.descHash || tx.desc)}`), tx);
      if (igual && usados.has(igual) && igual !== porId.get(tx.id)) igual = null;
      if (!igual && importado(tx)) {
        const pw = palavras(tx.desc);
        let nota = Infinity;
        for (const x of porValor.get(`${tx.contaId}|${cent(tx.valor)}`) || []) {
          if (usados.has(x) || !importado(x) || fonteDe(x) === fonteDe(tx)) continue;
          const dd = dias(x.data, tx.data);
          if (dd > 4 || (norm(x.desc) !== norm(tx.desc) && ![...palavras(x.desc)].some(w => pw.has(w)))) continue;
          if (dd < nota) { nota = dd; igual = x; }
        }
      }
      if (igual) {
        usados.add(igual);
        mapaTx[orig.id] = igual.id;
        resumo.repetidos++;
        continue;
      }
      mapaTx[orig.id] = tx.id;
      novos.push(tx);
    }
    // Estorno e vaquinha apontam para outro lançamento: segue para o equivalente daqui ou some
    const ids = new Set([...d.lancamentos.map(tx => tx.id), ...novos.map(tx => tx.id)]);
    for (const tx of novos) {
      for (const k of ['estornoPor', 'estornoDe', 'vaquinhaDe']) {
        if (!tx[k]) continue;
        const alvo = mapaTx[tx[k]] ?? tx[k];
        if (ids.has(alvo)) tx[k] = alvo;
        else delete tx[k];
      }
    }
    d.lancamentos.push(...novos);
    resumo.novos = novos.length;
    return { dados: d, resumo };
  }

  /**
   * Quanto falta para uma meta e quanto guardar por mês até o prazo (mês "AAAA-MM", contando o atual).
   * Sem prazo, não há valor por mês; com o prazo vencido, `vencida`.
   */
  function planoMeta(meta, guardado, hoje) {
    const alvo = Number(meta.alvo) || 0;
    guardado = round2(Number(guardado) || 0);
    const falta = round2(Math.max(0, alvo - guardado));
    const pct = alvo > 0 ? Math.max(0, Math.min(100, Math.round((guardado / alvo) * 100))) : 0;
    const ym = hoje.slice(0, 7);
    let meses = 0;
    if (meta.prazo && meta.prazo >= ym) {
      const [a1, m1] = ym.split('-').map(Number);
      const [a2, m2] = meta.prazo.split('-').map(Number);
      meses = (a2 - a1) * 12 + (m2 - m1) + 1;
    }
    return {
      guardado, falta, pct, meses,
      porMes: meses ? round2(falta / meses) : 0,
      concluida: alvo > 0 && falta === 0,
      vencida: !!meta.prazo && meta.prazo < ym && falta > 0
    };
  }

  const api = { norm, parseValor, parseData, round2, limparDescricao, parseOFX, splitCSVLine, parseCSVBruto, campoCSV, validarBackup, digitosConta, mesmoNumeroConta, bancoENumero, juntarCopia, planoMeta };
  g.BolsoNucleo = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
