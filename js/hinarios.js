// Ajustes → Hinários: a pessoa baixa o PDF do hinário e o escolhe aqui; o app separa os cantos e guarda no aparelho.
// O arquivo não sai do aparelho e o acervo publicado continua só com nome, autoria e partes.
import { estado, cantosTrazidos, guardarHinario, removerHinario } from './dados.js';
import { esc, aviso } from './ui.js';
import { carregarPdfjs } from './visualizar-pdf.js';

let lista = null;
async function carregarLista() {
  if (!lista) { const r = await fetch('data/hinarios.json', { cache: 'no-cache' }); if (!r.ok) throw new Error('lista'); lista = (await r.json()).hinarios; }
  return lista;
}

// palavras do acervo: decidem se "conver-/tei-vos" perde ou mantém o hífen ao juntar as linhas
function vocabulario() {
  const v = new Set();
  for (const m of estado.base || []) if (m.chordpro && !m.ocr && !m.trazida)
    for (const w of m.chordpro.replace(/\[[^\]]*\]/g, '').toLowerCase().match(/\p{L}+(?:-\p{L}+)*/gu) || []) v.add(w);
  return v;
}

export async function cartaoHinarios(el) {
  let hs;
  try { hs = await carregarLista(); } catch { el.innerHTML = '<p class="pequeno suave">Não consegui abrir a lista de hinários. Verifique a internet.</p>'; return; }
  const desenhar = () => {
    el.innerHTML = hs.map(h => {
      const n = cantosTrazidos(h.id), oQue = h.id === 'toledo' ? 'letra e cifra' : 'só a letra';
      return `<div class="hinario" data-h="${esc(h.id)}">
        <div><b>${esc(h.nome)}</b><div class="pequeno suave" data-estado aria-live="polite">${n ? `${n} cantos neste aparelho` : `${h.cantos.length} cantos novos`} · ${oQue}</div></div>
        <div class="barra-progresso" hidden><div></div></div>
        <div class="barra">${n ? '<button type="button" class="btn" data-remover>Remover do aparelho</button>'
          : `<a class="btn" href="${esc(h.url)}" target="_blank" rel="noopener noreferrer" download>Baixar (${(h.bytes / 1048576).toFixed(1).replace('.', ',')} MB)</a>
          <label class="btn primario">Escolher o arquivo<input type="file" accept="application/pdf,.pdf" hidden></label>`}</div>
      </div>`;
    }).join('');
    el.querySelectorAll('.hinario').forEach(linha => {
      const h = hs.find(x => x.id === linha.dataset.h), info = linha.querySelector('[data-estado]'), barra = linha.querySelector('.barra-progresso');
      linha.querySelector('[data-remover]')?.addEventListener('click', async () => { await removerHinario(h.id); aviso(`${h.nome} removido deste aparelho`); desenhar(); });
      linha.querySelector('input')?.addEventListener('change', async e => {
        const arq = e.target.files[0]; if (!arq) return;
        linha.querySelector('.barra').hidden = true; barra.hidden = false; info.textContent = 'Abrindo o arquivo...';
        try {
          const { separarHinario } = await import('./hinario-separar.js');
          const nomes = new Map((estado.base || []).filter(m => m.hinario === h.id).map(m => [m.id, m.nomeOriginal || m.nome]));
          const { feitos, faltam } = await separarHinario(await carregarPdfjs(), new Uint8Array(await arq.arrayBuffer()), h.id,
            h.cantos.filter(c => nomes.has(c.id)).map(c => ({ ...c, nome: nomes.get(c.id) })),
            { vocab: vocabulario(), aoProgresso: (n, t) => { info.textContent = `Separando os cantos: ${n} de ${t}`; barra.firstElementChild.style.width = `${100 * n / t}%`; } });
          if (!feitos.size) throw new Error(`Este arquivo não é o ${h.nome}. Escolha o PDF que você baixou no botão Baixar.`);
          await guardarHinario(h.id, feitos);
          aviso(`${feitos.size} cantos guardados${faltam.length ? `; ${faltam.length} não foram encontrados neste arquivo` : ''}`, 4000);
          desenhar();
        } catch (err) {
          desenhar();
          const novo = el.querySelector(`[data-h="${h.id}"] [data-estado]`);
          novo.textContent = /password|Invalid PDF/i.test(err.message) ? 'Não consegui abrir este arquivo. Escolha o PDF do hinário.' : err.message;
          novo.classList.add('erro');
        }
      });
    });
  };
  desenhar();
}
