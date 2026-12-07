// Bolso · formatação (dinheiro, meses), datas de hoje e ids. As funções puras de número, texto e extrato
// moram em nucleo.js (carregado antes) e são repassadas aqui, para quem já usa BolsoUtil.
(() => {
  'use strict';

  const { norm, parseValor, parseData, round2, cent, somaR, BYTE_1252, consertarAcentos, decodificarXML } = window.BolsoNucleo;

  const fmtBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const fmtBRL0 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  const fmtMes = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const fmtMesCurto = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' });

  function moed(v, zero = false) {
    const n = Number(v) || 0;
    return (zero ? fmtBRL0 : fmtBRL).format(n);
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function mesAtualStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function hojeStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function addMes(ym, delta) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  }

  function labelMes(ym) {
    const [y, m] = ym.split('-').map(Number);
    return fmtMes.format(new Date(Date.UTC(y, m - 1, 1))).replace(' de ', ' ');
  }

  function labelMesCurto(ym) {
    const [y, m] = ym.split('-').map(Number);
    return fmtMesCurto.format(new Date(Date.UTC(y, m - 1, 1))).replace('.', '');
  }

  // Campos de valor são texto com teclado numérico (type="number" recusa a vírgula quando o celular está
  // em inglês). Mostram "1234,56" e são lidos por parseValor, que aceita vírgula ou ponto.
  const campoValor = v => (Number.isFinite(Number(v)) ? Number(v).toFixed(2).replace('.', ',') : '');

  window.BolsoUtil = Object.freeze({
    fmtBRL, fmtBRL0, fmtMes, fmtMesCurto, moed, esc,
    uid, mesAtualStr, hojeStr, addMes, labelMes, labelMesCurto,
    norm, campoValor, parseValor, parseData, round2, cent,
    somaR, BYTE_1252, consertarAcentos, decodificarXML
  });
})();
