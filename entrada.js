// Exemplo da abertura: sobe/desce o tom da cifra do Glória, como o app faz.
// nome do tom como os músicos falam; os acordes seguem o tom: tons com bemol (F, Bb, Eb, Ab) escrevem bemóis, os outros sustenidos
const TONS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const SUSTENIDOS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const BEMOIS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
let NOTAS = SUSTENIDOS;
const INDICE = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const cifra = document.getElementById('cifra');
const tomAtual = document.getElementById('tom-atual');
let deslocamento = 0;

const transpor = (acorde, passo) => {
  const m = acorde.match(/^([A-G][#b]?)(.*)$/);
  if (!m) return acorde;
  return NOTAS[(INDICE[m[1]] + passo + 120) % 12] + m[2];
};

const desenhar = () => {
  const tom = TONS[((deslocamento % 12) + 12) % 12];
  NOTAS = ['F', 'Bb', 'Eb', 'Ab'].includes(tom) ? BEMOIS : SUSTENIDOS;
  cifra.querySelectorAll('.c').forEach(c => { c.textContent = transpor(c.dataset.n, deslocamento); });
  tomAtual.textContent = tom;
};

const reduzir = matchMedia('(prefers-reduced-motion: reduce)');
document.querySelectorAll('.transpor button').forEach(b => b.addEventListener('click', () => {
  deslocamento += Number(b.dataset.passo);
  if (reduzir.matches) { desenhar(); return; }
  // troca curta: os acordes somem, mudam e voltam (mostra o que mudou)
  cifra.classList.add('trocando');
  setTimeout(() => { desenhar(); cifra.classList.remove('trocando'); }, 180);
}));
