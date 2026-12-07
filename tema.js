// Se um arquivo do app não carregar (internet caiu no meio de uma atualização), recarrega uma vez:
// a página volta inteira a uma versão só (DECISOES.md, item 32). Se falhar de novo, avisa em vez de ficar em branco.
window.addEventListener('error', function (e) {
  var el = e.target;
  if (!el || (el.tagName !== 'SCRIPT' && el.tagName !== 'LINK')) return;
  try {
    if (!sessionStorage.getItem('bolso-recarregou')) { sessionStorage.setItem('bolso-recarregou', '1'); location.reload(); return; }
  } catch (x) {}
  if (document.body && !document.getElementById('falhaCarga')) {
    var p = document.createElement('p');
    p.id = 'falhaCarga';
    p.style.cssText = 'margin:16px;padding:12px;border-radius:10px;background:#fde8e8;color:#7a1d1d;font:15px system-ui';
    p.textContent = 'Não foi possível abrir o Bolso agora. Conecte-se à internet e abra de novo; seus dados continuam guardados.';
    document.body.prepend(p);
  }
}, true);
// Aplica tema e contraste antes da primeira pintura (fica fora do HTML por causa da trava de segurança, CSP)
try{var t=localStorage.getItem('bolso-tema');if(t==='claro'||t==='escuro')document.documentElement.dataset.theme=t==='claro'?'light':'dark';var k=localStorage.getItem('bolso-contraste')||'auto';if(k==='alto'||(k==='auto'&&matchMedia('(prefers-contrast: more)').matches))document.documentElement.dataset.contraste='alto'}catch(e){}
