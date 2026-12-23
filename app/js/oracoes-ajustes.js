// Ajustes → Orações Eucarísticas: trazer o texto uma vez (arquivo da página salva ou texto colado)
import { ORACOES, URL_ORACOES, nomeOracao } from './oracoes.js';
import { separarOracoes, guardarOracoes, removerOracoes, oracoesTrazidas, textoDaOracao } from './oracoes-texto.js';
import { esc, aviso, modal, confirmar } from './ui.js';

export function cartaoOracoes(el) {
  const receber = texto => {
    const { feitas, incompletas } = separarOracoes(texto), n = Object.keys(feitas).length;
    if (!n) throw new Error(incompletas.length ? `O texto da ${nomeOracao(incompletas[0])} veio incompleto. Copie até o “Amém” do final.` : 'Não encontrei nenhuma Oração Eucarística aí. Confira se é a página certa.');
    guardarOracoes(feitas);
    aviso(n === 1 ? `${nomeOracao(Object.keys(feitas)[0])} guardada` : `${n} orações guardadas`, 4000);
    desenhar();
  };
  const desenhar = () => {
    const n = oracoesTrazidas(), faltam = ORACOES.filter(([k]) => !textoDaOracao(k)).map(([, v]) => v);
    el.innerHTML = `<div class="hinario"><div><b>${ORACOES.length} orações do Missal</b><div class="pequeno suave" data-estado aria-live="polite">${n ? `${n} de ${ORACOES.length} neste aparelho` : 'Ainda não estão neste aparelho'}</div></div>
      ${n && faltam.length ? `<p class="pequeno suave">Faltam: ${esc(faltam.join(', '))}.</p>` : ''}
      ${faltam.length ? `<ol class="pequeno passos"><li>Abra a página das orações.</li><li>Salve a página: no computador, Ctrl+S; no celular, menu do navegador e Baixar.</li><li>Volte aqui e escolha o arquivo. Se não der para salvar, copie o texto da oração e cole.</li></ol>` : ''}
      <div class="barra">${faltam.length ? `<a class="btn" href="${esc(URL_ORACOES)}" target="_blank" rel="noopener noreferrer">Abrir a página</a>
        <label class="btn primario">Escolher o arquivo<input type="file" hidden></label>
        <button type="button" class="btn" data-colar>Colar o texto</button>` : ''}
        ${n ? '<button type="button" class="btn" data-remover>Remover do aparelho</button>' : ''}</div></div>`;
    el.querySelector('input')?.addEventListener('change', async e => {
      const arq = e.target.files[0]; if (!arq) return;
      try { receber(await arq.text()); } catch (err) { const s = el.querySelector('[data-estado]'); s.textContent = err.message; s.classList.add('erro'); }
      e.target.value = '';
    });
    el.querySelector('[data-colar]')?.addEventListener('click', () => {
      const { el: m, fechar } = modal(`<h2 style="margin-top:0">Colar o texto</h2><p class="pequeno suave">Do título até o “Amém” do final. Pode ser uma oração ou várias.</p>
        <textarea rows="10" aria-label="Texto da oração" style="width:100%"></textarea><p class="pequeno erro" role="alert"></p>
        <div class="barra" style="justify-content:flex-end"><button class="btn" data-fechar>Cancelar</button><button class="btn primario" data-ok>Guardar</button></div>`);
      m.querySelector('[data-ok]').onclick = () => { try { receber(m.querySelector('textarea').value); fechar(); } catch (err) { m.querySelector('.erro').textContent = err.message; } };
    });
    el.querySelector('[data-remover]')?.addEventListener('click', async () => {
      if (!(await confirmar('Remover as orações deste aparelho?', 'Remover'))) return;
      removerOracoes(); aviso('Orações removidas deste aparelho'); desenhar();
    });
  };
  desenhar();
}
