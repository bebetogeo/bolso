// Roda testes/nucleo.test.js (feito para node:test) no navegador: imita o require dos módulos que ele usa.
(async () => {
  'use strict';
  const saida = document.getElementById('saida');
  const placar = document.getElementById('placar');
  const baixar = async (url, comoBytes) => {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return comoBytes ? new Uint8Array(await r.arrayBuffer()) : r.text();
  };

  const fonteTeste = await baixar('nucleo.test.js');
  const fonteNucleo = await baixar('../nucleo.js');
  // Arquivos de exemplo que o teste lê (ler('nome.ofx'))
  const nomes = [...new Set([...fonteTeste.matchAll(/ler\('([^']+)'/g)].map(m => m[1]))];
  const arquivos = {};
  for (const n of nomes) arquivos[n] = await baixar(n, true);

  const modulo = { exports: {} };
  new Function('module', 'globalThis', fonteNucleo)(modulo, {});

  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const falha = (msg, a, b) => { throw new Error(`${msg}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); };
  const assert = {
    equal: (a, b, m) => { if (!Object.is(a, b) && a !== b) falha(m || 'equal', a, b); },
    deepEqual: (a, b, m) => { if (!igual(a, b)) falha(m || 'deepEqual', a, b); },
    ok: (v, m) => { if (!v) throw new Error(m || `ok: ${JSON.stringify(v)}`); },
    match: (s, re, m) => { if (!re.test(s)) falha(m || 'match', s, String(re)); }
  };
  const testes = [];
  const req = nome => ({
    'node:test': (titulo, fn) => testes.push([titulo, fn]),
    'node:assert/strict': assert,
    'node:fs': { readFileSync: p => arquivos[p] },
    'node:path': { join: (_, n) => n },
    '../nucleo.js': modulo.exports
  })[nome];
  new Function('require', '__dirname', fonteTeste)(req, '');

  let erros = 0;
  for (const [titulo, fn] of testes) {
    const li = document.createElement('li');
    try { await fn(); li.className = 'ok'; li.textContent = titulo; } catch (e) {
      erros++; li.className = 'erro'; li.textContent = `${titulo} — ${e.message}`;
    }
    saida.append(li);
  }
  placar.textContent = erros ? `${erros} de ${testes.length} falharam` : `${testes.length} de ${testes.length} passaram`;
  placar.className = erros ? 'erro' : 'ok';
})().catch(e => { document.getElementById('placar').textContent = `Erro: ${e.message}`; });
