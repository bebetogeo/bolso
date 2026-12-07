// Versão do app: a mesma de VERSAO (app.js) e dos ?v= do index.html (DECISOES.md, item 32).
const V = '2.16.0';
const CACHE = `bolso-v${V}`;
// Arquivos do app com a versão no endereço; bibliotecas e ícones quase nunca mudam e vão sem.
const DO_APP = ['tema.js', 'app.css', 'dados-padrao.js', 'nucleo.js', 'util.js', 'classificador.js', 'sugestoes.js', 'extrato-pdf.js', 'app.js'].map(a => `./${a}?v=${V}`);
const ATIVOS = [
  './',
  './index.html',
  ...DO_APP,
  './vendor/pdf.min.js',
  './vendor/pdf.worker.min.js',
  './vendor/xlsx.full.min.js',
  './manifest.webmanifest',
  './icons/mask.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ATIVOS.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== CACHE).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Rede primeiro para sempre pegar atualizações; cai no cache se estiver offline.
  // 'no-cache' faz o navegador confirmar com o servidor (o GitHub Pages manda max-age=600, e sem isso
  // uma versão nova só aparecia depois de até 10 minutos).
  const naRede = req.mode === 'navigate'
    ? new Request(req.url, { cache: 'no-cache' })
    : new Request(req, { cache: 'no-cache' });
  event.respondWith(
    fetch(naRede)
      .then(res => {
        if (res && res.status === 200) {
          const copia = res.clone();
          caches.open(CACHE).then(cache => cache.put(req, copia));
        }
        return res;
      })
      .catch(async () => {
        // Sem internet: o arquivo exato. Arquivo do app (com ?v=) nunca é trocado por outra versão: se a versão
        // pedida não estiver guardada, falha, e o tema.js recarrega a página (que volta inteira a uma versão só).
        const exato = await caches.match(req);
        if (exato) return exato;
        if (req.mode === 'navigate') return caches.match('./index.html');
        if (url.searchParams.has('v')) return Response.error();
        return (await caches.match(req, { ignoreSearch: true })) || Response.error();
      })
  );
});
