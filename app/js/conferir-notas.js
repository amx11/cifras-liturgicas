// Conferir pelo microfone um acorde tocado em instrumento de teclas (ou qualquer um): quais NOTAS soaram.
// e[i] = raiz da amplitude do semitom MIDI 36+i (a mesma medida de conferir-acorde.js).
// Um pico só vale como nota se for forte demais para ser apenas harmônico de outra mais grave: sem isso, um Dó sozinho
// "soaria" como Dó maior (o Mi e o Sol estão nos harmônicos dele), e com limite único o baixo da mão esquerda engoliria
// a 5ª do acorde.
const MIN = 36;
const NOMES = ['Dó', 'Dó#', 'Ré', 'Ré#', 'Mi', 'Fá', 'Fá#', 'Sol', 'Sol#', 'Lá', 'Lá#', 'Si'];
// intervalo acima → até quantas vezes a amplitude da nota de baixo um harmônico costuma chegar
const HARMONICOS = [[12, 1.7], [19, 0.75], [24, 0.5], [28, 0.4], [31, 0.3]];

export function notasSoando(e) {
  const amp = Array.from(e, v => v * v), maior = Math.max(...amp, 0);
  if (!maior) return [];
  const out = [];
  amp.forEach((a, i) => {
    if (a < 0.12 * maior) return;
    if (HARMONICOS.some(([d, k]) => i - d >= 0 && a <= k * amp[i - d])) return;
    out.push({ midi: i + MIN, forca: a / maior });
  });
  return out;
}

// alvo: classes de altura (0 = Dó) que o acorde precisa ter; baixo: classe que deve ser a nota mais grave (inversões)
export function avaliarNotas(e, alvo, baixo = null) {
  const soando = notasSoando(e), ouvidas = new Set(soando.map(n => n.midi % 12));
  const faltam = alvo.filter(p => !ouvidas.has(p));
  const sobram = [...new Set(soando.filter(n => n.forca >= 0.3 && !alvo.includes(n.midi % 12)).map(n => n.midi % 12))];
  const problemas = [
    ...sobram.map(p => ({ tipo: 'sobrando', texto: `ouvi ${NOMES[p]}, que não é do acorde` })),
    ...faltam.map(p => ({ tipo: 'faltando', texto: `não ouvi o ${NOMES[p]}` })),
  ];
  if (!problemas.length && baixo != null && soando[0].midi % 12 !== baixo) problemas.push({ tipo: 'baixo', texto: `a nota mais grave tem de ser ${NOMES[baixo]}` });
  return { ok: !problemas.length, problemas, problema: problemas[0] || null };
}
