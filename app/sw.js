// Service worker: guarda o app e o acervo para funcionar sem internet
const VERSAO = 'cl-v171';
// acervo guardado pelo botão "Usar sem internet" (js/acervo-offline.js): não é apagado quando a versão muda
const ACERVO = 'cl-acervo';
// arquivos grandes que não mudam de conteúdo com frequência: do aparelho primeiro (abrem na hora, mesmo offline)
const PESADO = /\/data\/(partitura|pdf|musicxml)\//;
const ARQUIVOS = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/ui.js', 'js/dados.js', 'js/cifra.js', 'js/pdf.js',
  'js/missas.js', 'js/calendario.js', 'js/calendario-liturgico.js', 'js/importar.js', 'js/ouvir.js', 'js/tocar.js', 'js/painel.js', 'js/exportar.js', 'js/pdf-missa.js', 'js/visualizar-pdf.js', 'js/ocr.js', 'js/ocr-cifra.js', 'js/partitura.js', 'js/partitura-imagem.js', 'js/conferir.js', 'js/musicxml.js', 'vendor/fflate.mjs', 'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs', 'js/acervo-offline.js', 'js/partitura-viva.js', 'js/partitura-modelo.js', 'js/editor-partitura.js', 'js/mscx-musicxml.js', 'js/arranjo.js', 'js/melodia-audio.js', 'js/melodia-tocar.js', 'js/reconhecer-melodia.js', 'js/gravacoes.js', 'js/escalas.js', 'vendor/jspdf.umd.min.js', 'js/acordes-audio.js', 'js/afinador.js', 'js/afinador-nucleo.js', 'js/sumario.js', 'js/classificar.js', 'js/mscx.js', 'js/folheto.js', 'js/oracoes.js', 'js/instrumentos.js', 'js/som-acorde.js', 'js/aprender.js', 'js/aprender-comum.js', 'js/levada.js', 'js/licoes-violao.js', 'js/licoes-teclado.js', 'js/conferir-notas.js', 'js/treino-extra.js', 'js/teoria.js', 'js/licoes-musica.js', 'js/licoes-partitura.js', 'js/estudo.js', 'js/tocar-junto.js', 'js/melodicos.js', 'js/metas.js', 'js/progresso.js', 'js/licoes-melodicas-avancadas.js', 'js/licoes-violao-avancado.js', 'js/licoes-teclado-avancado.js', 'js/conferir-acorde.js', 'js/treino.js', 'js/apresentacao.js', 'js/capas.js', 'js/nuvem.js', 'js/firebase-config.js', 'vendor/firebase/firebase-app.js', 'vendor/firebase/firebase-auth.js', 'vendor/firebase/firebase-firestore.js', 'vendor/pptxgen.bundle.js', 'vendor/jsQR.js', 'manifest.webmanifest', 'icone.svg',
  'js/hinarios.js', 'js/oracoes-texto.js', 'js/oracoes-ajustes.js', 'js/hinario-separar.js', 'js/afinador.js', 'js/afinador-nucleo.js', 'js/maria.js', 'js/maria-maos.js', 'assets/maria-rezando.webp', 'assets/maria-afinada.webp', 'assets/maria-mangas.webp',  'icone-192.png', 'icone-512.png', 'icone-maskable.png', 'data/musicas.json', 'data/pasta.json', 'data/repertorios.json', 'data/adicionadas.json', 'data/hinarios.json', 'data/canal.json', 'data/salmodiai.json', 'data/versoes.json'];

self.addEventListener('install', e => {
  // cache "reload": baixa da rede de verdade, sem a cópia que o navegador guardou (o servidor pode mandar cache de dias)
  e.waitUntil(caches.open(VERSAO).then(c => Promise.all(ARQUIVOS.map(a => c.add(new Request(a, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO && k !== 'cl-compartilhados' && k !== 'cl-repertorios' && k !== ACERVO).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// PDF do folheto compartilhado de outro app (WhatsApp → Compartilhar → Cifra Orante): guarda e abre Missas,
// que lê o folheto e liga à missa do fim de semana
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'POST' || !url.pathname.endsWith('/compartilhar-folheto')) return;
  e.respondWith((async () => {
    try {
      const dados = await e.request.formData();
      const cache = await caches.open('cl-compartilhados');
      let n = 0;
      for (const f of dados.getAll('folheto')) if (f && f.size) await cache.put(`compartilhado/${Date.now()}-${n++}`, new Response(f, { headers: { 'Content-Type': f.type || 'application/pdf', 'X-Nome': encodeURIComponent(f.name || 'folheto.pdf') } }));
    } catch { /* segue para o app mesmo assim */ }
    return Response.redirect(new URL('./#/missas', self.registration.scope).href, 303);
  })());
});
// O que foi guardado nesta VERSAO sai do aparelho na hora (cada publicação sobe a VERSAO e baixa tudo de novo).
// Rede primeiro só para o que muda sem versão nova: sugestões do robô, lista do acervo e correções.
const SEMPRE_DA_REDE = /\/(sw\.js|data\/(repertorios|acervo|correcoes)\.json)$/;
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  // o download do acervo pede cache "reload": vai direto à rede, e a página guarda a resposta no cl-acervo
  if (e.request.cache === 'reload') return;
  if (PESADO.test(url.pathname)) {
    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(c => c || fetch(e.request).then(r => {
      if (r.ok) { const copia = r.clone(); caches.open(ACERVO).then(k => k.put(e.request, copia)); }
      return r;
    })));
    return;
  }
  const daRede = () => fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then(c => c.put(e.request, copia)); }
    return r;
  });
  if (!SEMPRE_DA_REDE.test(url.pathname)) {
    e.respondWith(caches.open(VERSAO).then(c => c.match(e.request, { ignoreSearch: true })).then(g => g || daRede())
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
    return;
  }
  // "no-cache": confere com o servidor se o arquivo mudou (resposta curta 304 quando não mudou), em vez de usar a
  // cópia do navegador, que a Hostinger marca como válida por 7 dias — sem isso a versão nova demorava a chegar
  e.respondWith(daRede().catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
