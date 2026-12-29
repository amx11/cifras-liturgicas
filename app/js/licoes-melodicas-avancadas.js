// Flauta doce, flauta transversal e violino: níveis intermediário, avançado e profissional. Importado por melodicos.js,
// que junta estas lições às do começo. midi é sempre o som (a flauta doce se escreve uma oitava abaixo).
const int = 'Intermediário', adv = 'Avançado', pro = 'Profissional';
const sobeDesce = v => [...v, ...v.slice(0, -1).reverse()];
const escala = tonica => [0, 2, 4, 5, 7, 9, 11, 12].map(i => tonica + i);
// escala em terças: 1-3, 2-4, 3-5…
const tercas = tonica => { const e = [...escala(tonica), tonica + 14, tonica + 16]; return escala(tonica).flatMap((_, i) => [e[i], e[i + 2]]); };

// violino: onde cada nota fica numa posição alta [midi, corda (0 = Sol), dedo]
const CORDA_SOLTA = [55, 62, 69, 76];
const posicao = (nome, notas) => Object.fromEntries(notas.map(([m, corda, dedo]) => [m, { corda, casa: m - CORDA_SOLTA[corda], nome: ['Sol', 'Ré', 'Lá', 'Mi'][corda], dedo: `${dedo}º dedo, ${nome}` }]));
const TERCEIRA = posicao('3ª posição', [[60, 0, 1], [62, 0, 2], [64, 0, 3], [65, 0, 4], [67, 1, 1], [69, 1, 2], [71, 1, 3], [72, 1, 4],
  [74, 2, 1], [76, 2, 2], [78, 2, 3], [79, 2, 4], [81, 3, 1], [83, 3, 2], [85, 3, 3], [86, 3, 4]]);
const QUINTA = posicao('5ª posição', [[77, 2, 1], [79, 2, 2], [81, 2, 3], [82, 2, 4], [84, 3, 1], [86, 3, 2], [88, 3, 3], [89, 3, 4]]);

const flautaDoce = [
  { id: 'cromaticas', nivel: int, titulo: 'As notas cromáticas', resumo: 'Dó♯, Mi♭, Sol♯ e o Dó♯ agudo.',
    texto: '<p>Com estas quatro, a escala fica completa: dá para tocar em qualquer tom. No <b>Dó♯</b> e no <b>Mi♭</b> graves, só <b>metade</b> do furo de baixo é tapada: deslize o dedo, sem levantar.</p>',
    notas: [73, 75, 80, 85], frase: sobeDesce(Array.from({ length: 15 }, (_, i) => 72 + i)) },
  { id: 'articulacao', nivel: int, titulo: 'Articulação e fraseado', resumo: '“tu”, “du”, ligadura e onde respirar.',
    texto: '<p><b>Tu</b> para a nota destacada; <b>du</b> para a nota macia; na <b>ligadura</b>, só a primeira leva a língua. Em passagens rápidas, alterne <b>tu-ru</b>.</p><p>Respire no fim da frase do texto, nunca no meio da palavra. Treine a escala três vezes: toda destacada, toda macia e ligando de duas em duas.</p>',
    frase: sobeDesce(escala(74)) },
  { id: 'agudos', nivel: adv, titulo: 'Os agudos: Mi♭, Mi, Fá e Fá♯', resumo: 'O meio furo do polegar.',
    texto: '<p>No Mi, no Fá e no Fá♯ agudos o polegar <b>não sai</b>: dobre a junta e abra só uma frestinha na borda de cima do furo, como um beliscão. Sopro rápido e estreito, sem força. No <b>Mi♭</b> agudo, o polegar e o 1º dedo ficam abertos.</p><p>Se guinchar, a fresta está grande; se cair para o grave, está fechada. Algumas flautas pedem um pequeno ajuste.</p>',
    notas: [87, 88, 89, 90], frase: [83, 86, 88, 86, 84, 86, 88, 89, 88, 86, 90, 88, 86] },
  { id: 'mais-agudos', nivel: adv, titulo: 'Sol, Sol♯ e Lá agudos', resumo: 'O limite de cima da flauta soprano.',
    texto: '<p>Mesmo polegar beliscado, menos dedos. Estude sozinho e baixo antes de usar na igreja: no agudo a flauta aparece muito.</p>',
    notas: [91, 92, 93], frase: [86, 88, 90, 91, 90, 88, 91, 93, 91, 88, 86] },
  { id: 'escalas', nivel: pro, titulo: 'Escalas nos tons dos cantos', resumo: 'Dó, Ré, Fá, Sol e Lá.',
    texto: '<p>Uma escala por dia, ligada e destacada, com o <a href="#/aprender/metronomo">metrônomo</a>. Suba a velocidade só depois de três vezes limpas. A meta é semicolcheias a 80.</p>',
    frase: [72, 74, 77, 79, 81].flatMap(t => sobeDesce(escala(t))) },
  { id: 'interpretacao', nivel: pro, titulo: 'Terças, ornamentos e a flauta na missa', resumo: 'Agilidade, trinado, apojatura, vibrato e contracanto.',
    texto: `<p><b>Apojatura:</b> uma nota vizinha, muito curta, antes da principal. <b>Trinado:</b> alternância rápida com a nota de cima. <b>Vibrato:</b> ondular o sopro com o diafragma, só nas notas longas.</p>
    <p>Na liturgia: firme o povo tocando a melodia; no contracanto, toque quando a voz segura a nota e cale quando ela anda. Na introdução, os últimos compassos do canto, no tempo que a assembleia vai cantar.</p>`,
    frase: [...tercas(72), ...tercas(72).reverse()] },
];

const transversal = [
  { id: 'cromaticas', nivel: int, titulo: 'As notas cromáticas', resumo: 'Dó♯, Mi♭, Sol♯ e o Dó♯ do meio.',
    texto: '<p>O <b>Sol♯</b> usa o mindinho esquerdo; o <b>Dó♯</b> do meio é quase todo aberto: segure a flauta pelos três apoios, sem prender com os dedos.</p>',
    notas: [61, 63, 68, 73], frase: sobeDesce(Array.from({ length: 16 }, (_, i) => 60 + i)) },
  { id: 'articulacao', nivel: int, titulo: 'Articulação e notas longas', resumo: 'Sonoridade, “tu”, “du” e ligadura.',
    texto: '<p>Comece o estudo com <b>notas longas</b>: 8 tempos cada, som igual do começo ao fim. Depois a escala destacada (“tu”), macia (“du”) e ligada de duas em duas.</p>',
    frase: [...sobeDesce(escala(67)), ...sobeDesce(escala(62))] },
  { id: 'terceira-oitava', nivel: adv, titulo: 'A terceira oitava: Ré, Mi e Fá', resumo: 'Ar rápido e lábios firmes.',
    texto: '<p>As posições <b>mudam</b> na terceira oitava. O ar vai mais rápido e um pouco para cima, com o furo dos lábios pequeno. Não aperte a flauta contra o queixo e não grite.</p>',
    notas: [86, 88, 89], frase: [74, 86, 84, 86, 88, 86, 84, 86, 88, 89, 88, 86] },
  { id: 'mais-agudos', nivel: adv, titulo: 'Sol e Lá agudos', resumo: 'Sem o polegar no Sol.',
    texto: '<p>No <b>Sol</b> agudo o polegar sai. Estude ligando a partir da nota de baixo, com apoio de ar, antes de atacar direto.</p>',
    notas: [91, 93], frase: [86, 88, 89, 91, 89, 88, 91, 93, 91, 89, 88, 86] },
  { id: 'escalas', nivel: pro, titulo: 'Escalas longas', resumo: 'Dó em duas oitavas e Sol até o Ré agudo.',
    texto: '<p>Atravesse as oitavas sem quebrar o som. Com o <a href="#/aprender/metronomo">metrônomo</a>, suba só depois de três vezes limpas: a meta é semicolcheias a 96.</p>',
    frase: [...sobeDesce([...escala(60), ...escala(72).slice(1)]), ...sobeDesce([...escala(67), 81, 83, 84, 86])] },
  { id: 'interpretacao', nivel: pro, titulo: 'Terças, vibrato e a flauta na missa', resumo: 'Agilidade, ornamentos e contracanto.',
    texto: `<p><b>Vibrato:</b> ondas regulares feitas pelo ar, nas notas longas; comece medindo quatro por tempo. <b>Apojatura</b> e <b>trinado</b> com parcimônia: o canto do povo vem primeiro.</p>
    <p>Na liturgia: introdução curta no tempo certo, melodia uma oitava acima para firmar e contracanto só onde a voz descansa. A flauta lê no tom real: não precisa transpor a partitura do canto.</p>`,
    frase: [...tercas(72), ...tercas(72).reverse()] },
];

const violino = [
  { id: 'arcadas', nivel: int, titulo: 'Arcadas', resumo: 'Destacado, ligado e curto, com distribuição do arco.',
    texto: '<p><b>Destacado</b>: uma nota por arcada. <b>Ligado</b>: várias na mesma arcada, repartindo o arco. <b>Staccato</b>: a arcada para entre as notas. Nota longa usa o arco inteiro; nota curta, o meio.</p><p>Toque a escala de Ré três vezes, uma de cada jeito.</p>',
    frase: sobeDesce(escala(62)) },
  { id: 'sol-duas-oitavas', nivel: int, titulo: 'Sol maior em duas oitavas', resumo: 'As quatro cordas, do Sol grave ao Sol agudo.',
    texto: '<p>Atenção ao <b>2º dedo</b>: junto do 1º para o Dó (corda Lá) e o Sol (corda Mi), afastado para o Si (corda Sol) e o Fá♯ (corda Ré).</p>',
    frase: sobeDesce([...escala(55), ...escala(67).slice(1)]) },
  { id: 'terceira', nivel: adv, titulo: 'A 3ª posição', resumo: 'A mão sobe e o 1º dedo vai para onde estava o 3º.',
    texto: '<p>Deslize a mão inteira, polegar junto, até o <b>1º dedo</b> cair onde ficava o 3º. O punho não dobra. Na troca, alivie a pressão do dedo, deslize e só então aperte.</p><p>Os desenhos abaixo mostram as notas <b>nesta posição</b>.</p>',
    mapa: TERCEIRA, notas: [74, 76, 78, 79, 81, 83, 85, 86], frase: [74, 76, 78, 79, 81, 83, 85, 86, 85, 83, 81, 79, 78, 76, 74] },
  { id: 'vibrato', nivel: adv, titulo: 'Vibrato', resumo: 'O dedo balança, o som ganha vida.',
    texto: '<p>Sem arco: encoste o dedo na corda e balance a mão para trás e para a frente a partir do punho, deslizando a polpa. Depois com arco, devagar e regular: duas ondas por tempo, depois três, depois quatro.</p><p>A nota parte do lugar certo e balança <b>para baixo</b> dela.</p>',
    mapa: TERCEIRA, frase: [69, 71, 72, 74, 76, 74, 72, 71, 69] },
  { id: 'quinta', nivel: pro, titulo: 'A 5ª posição', resumo: 'Os agudos das cordas Lá e Mi.',
    texto: '<p>O polegar acompanha até a curva do braço. Os dedos ficam mais próximos uns dos outros quanto mais alto. Confira cada nota no microfone antes de tocar em conjunto.</p>',
    mapa: QUINTA, notas: [77, 79, 81, 82, 84, 86, 88, 89], frase: [77, 79, 81, 82, 84, 86, 88, 89, 88, 86, 84, 82, 81, 79, 77] },
  { id: 'mestria', nivel: pro, titulo: 'Terças, cordas duplas e o violino na missa', resumo: 'Afinação fina, duas notas juntas e contracanto.',
    texto: `<p><b>Cordas duplas:</b> o arco apoia em duas cordas vizinhas com o mesmo peso. Comece com o Ré solto embaixo e o Dó♯ na corda Lá; afine cada nota sozinha e depois junte. O microfone do app confere só uma nota por vez.</p>
    <p>Na liturgia: introdução no tempo do canto, melodia com o povo, contracanto em notas longas na estrofe e vibrato contido. O violino lê no tom real.</p>`,
    frase: [...tercas(62), ...tercas(62).reverse()] },
];

export const LICOES_AVANCADAS = { flauta: flautaDoce, transversal, violino };
