// Calendário litúrgico católico (rito romano, com o próprio do Brasil), calculado no aparelho, sem internet.
// Tempos e domingos saem da data da Páscoa; os santos vêm da tabela abaixo. Regras de precedência simplificadas
// das Normas Universais do Ano Litúrgico: domingo do Advento/Quaresma/Páscoa vence solenidade (que passa para a
// segunda-feira), festa do Senhor substitui o domingo do Tempo Comum, memórias não aparecem em domingos, na
// Semana Santa nem na oitava da Páscoa, e na Quaresma e de 17 a 31/12 viram comemoração.

// grau: S solenidade, F festa, M memória, m memória facultativa · cor: b branco, v vermelho, r roxo
// br: próprio do Brasil · senhor: festa do Senhor · antes: se impedida, vai para a véspera
// domingoBr: [mês, dia] — no Brasil é celebrada no domingo dos 7 dias que começam nessa data (ex.: Pedro e Paulo, entre 28/6 e 4/7)
const SANTOS = [
  [1, 2, 'M', 'b', 'São Basílio Magno e São Gregório Nazianzeno, bispos e doutores'],
  [1, 3, 'm', 'b', 'Santíssimo Nome de Jesus'],
  [1, 7, 'm', 'b', 'São Raimundo de Penyafort, presbítero'],
  [1, 13, 'm', 'b', 'Santo Hilário, bispo e doutor'],
  [1, 17, 'M', 'b', 'Santo Antão, abade'],
  [1, 20, 'm', 'v', 'São Fabiano, papa e mártir'],
  [1, 20, 'm', 'v', 'São Sebastião, mártir'],
  [1, 21, 'M', 'v', 'Santa Inês, virgem e mártir'],
  [1, 22, 'm', 'v', 'São Vicente, diácono e mártir'],
  [1, 24, 'M', 'b', 'São Francisco de Sales, bispo e doutor'],
  [1, 25, 'F', 'b', 'Conversão de São Paulo, apóstolo'],
  [1, 26, 'M', 'b', 'São Timóteo e São Tito, bispos'],
  [1, 27, 'm', 'b', 'Santa Ângela Merici, virgem'],
  [1, 28, 'M', 'b', 'Santo Tomás de Aquino, presbítero e doutor'],
  [1, 31, 'M', 'b', 'São João Bosco, presbítero'],
  [2, 2, 'F', 'b', 'Apresentação do Senhor', { senhor: true }],
  [2, 3, 'm', 'v', 'São Brás, bispo e mártir'],
  [2, 3, 'm', 'b', 'Santo Oscar, bispo'],
  [2, 5, 'M', 'v', 'Santa Águeda, virgem e mártir'],
  [2, 6, 'M', 'v', 'São Paulo Miki e companheiros, mártires'],
  [2, 8, 'm', 'b', 'São Jerônimo Emiliani'],
  [2, 8, 'm', 'b', 'Santa Josefina Bakhita, virgem'],
  [2, 10, 'M', 'b', 'Santa Escolástica, virgem'],
  [2, 11, 'm', 'b', 'Nossa Senhora de Lourdes'],
  [2, 14, 'M', 'b', 'São Cirilo, monge, e São Metódio, bispo'],
  [2, 17, 'm', 'b', 'Santos Sete Fundadores dos Servitas'],
  [2, 21, 'm', 'b', 'São Pedro Damião, bispo e doutor'],
  [2, 22, 'F', 'b', 'Cátedra de São Pedro, apóstolo'],
  [2, 23, 'M', 'v', 'São Policarpo, bispo e mártir'],
  [2, 27, 'm', 'b', 'São Gregório de Narek, abade e doutor'],
  [3, 4, 'm', 'b', 'São Casimiro'],
  [3, 7, 'M', 'v', 'Santas Perpétua e Felicidade, mártires'],
  [3, 8, 'm', 'b', 'São João de Deus, religioso'],
  [3, 9, 'm', 'b', 'Santa Francisca Romana, religiosa'],
  [3, 17, 'm', 'b', 'São Patrício, bispo'],
  [3, 18, 'm', 'b', 'São Cirilo de Jerusalém, bispo e doutor'],
  [3, 19, 'S', 'b', 'São José, esposo da Virgem Maria'],
  [3, 23, 'm', 'b', 'São Turíbio de Mogrovejo, bispo'],
  [3, 25, 'S', 'b', 'Anunciação do Senhor'],
  [4, 2, 'm', 'b', 'São Francisco de Paula, eremita'],
  [4, 4, 'm', 'b', 'Santo Isidoro, bispo e doutor'],
  [4, 5, 'm', 'b', 'São Vicente Ferrer, presbítero'],
  [4, 7, 'M', 'b', 'São João Batista de La Salle, presbítero'],
  [4, 11, 'M', 'v', 'Santo Estanislau, bispo e mártir'],
  [4, 13, 'm', 'v', 'São Martinho I, papa e mártir'],
  [4, 21, 'm', 'b', 'Santo Anselmo, bispo e doutor'],
  [4, 23, 'm', 'v', 'São Jorge, mártir'],
  [4, 23, 'm', 'v', 'Santo Adalberto, bispo e mártir'],
  [4, 24, 'm', 'v', 'São Fidélis de Sigmaringa, presbítero e mártir'],
  [4, 25, 'F', 'v', 'São Marcos, evangelista'],
  [4, 28, 'm', 'v', 'São Pedro Chanel, presbítero e mártir'],
  [4, 28, 'm', 'b', 'São Luís Maria Grignion de Montfort, presbítero'],
  [4, 29, 'M', 'b', 'Santa Catarina de Sena, virgem e doutora'],
  [4, 30, 'm', 'b', 'São Pio V, papa'],
  [5, 1, 'm', 'b', 'São José Operário'],
  [5, 2, 'M', 'b', 'Santo Atanásio, bispo e doutor'],
  [5, 3, 'F', 'v', 'São Filipe e São Tiago, apóstolos'],
  [5, 10, 'm', 'b', 'São João de Ávila, presbítero e doutor'],
  [5, 12, 'm', 'v', 'São Nereu e Santo Aquiles, mártires'],
  [5, 12, 'm', 'v', 'São Pancrácio, mártir'],
  [5, 13, 'm', 'b', 'Nossa Senhora de Fátima'],
  [5, 14, 'F', 'v', 'São Matias, apóstolo'],
  [5, 18, 'm', 'v', 'São João I, papa e mártir'],
  [5, 20, 'm', 'b', 'São Bernardino de Sena, presbítero'],
  [5, 21, 'm', 'v', 'São Cristóvão Magallanes e companheiros, mártires'],
  [5, 22, 'm', 'b', 'Santa Rita de Cássia, religiosa'],
  [5, 25, 'm', 'b', 'São Beda, o Venerável, presbítero e doutor'],
  [5, 25, 'm', 'b', 'São Gregório VII, papa'],
  [5, 25, 'm', 'b', 'Santa Maria Madalena de Pazzi, virgem'],
  [5, 26, 'M', 'b', 'São Filipe Néri, presbítero'],
  [5, 27, 'm', 'b', 'Santo Agostinho de Cantuária, bispo'],
  [5, 29, 'm', 'b', 'São Paulo VI, papa'],
  [5, 31, 'F', 'b', 'Visitação de Nossa Senhora'],
  [6, 1, 'M', 'v', 'São Justino, mártir'],
  [6, 2, 'm', 'v', 'São Marcelino e São Pedro, mártires'],
  [6, 3, 'M', 'v', 'São Carlos Lwanga e companheiros, mártires'],
  [6, 5, 'M', 'v', 'São Bonifácio, bispo e mártir'],
  [6, 6, 'm', 'b', 'São Norberto, bispo'],
  [6, 9, 'M', 'b', 'São José de Anchieta, presbítero', { br: true }],
  [6, 9, 'm', 'b', 'Santo Efrém, diácono e doutor'],
  [6, 11, 'M', 'v', 'São Barnabé, apóstolo'],
  [6, 13, 'M', 'b', 'Santo Antônio de Pádua (de Lisboa), presbítero e doutor'],
  [6, 19, 'm', 'b', 'São Romualdo, abade'],
  [6, 21, 'M', 'b', 'São Luís Gonzaga, religioso'],
  [6, 22, 'm', 'b', 'São Paulino de Nola, bispo'],
  [6, 22, 'm', 'v', 'São João Fisher, bispo, e São Tomás Moro, mártires'],
  [6, 24, 'S', 'b', 'Nascimento de São João Batista', { antes: true }],
  [6, 27, 'm', 'b', 'São Cirilo de Alexandria, bispo e doutor'],
  [6, 28, 'M', 'v', 'Santo Irineu, bispo, mártir e doutor'],
  [6, 29, 'S', 'v', 'São Pedro e São Paulo, apóstolos', { domingoBr: [6, 28] }],
  [6, 30, 'm', 'v', 'Santos Protomártires da Igreja de Roma'],
  [7, 3, 'F', 'v', 'São Tomé, apóstolo'],
  [7, 4, 'm', 'b', 'Santa Isabel de Portugal'],
  [7, 5, 'm', 'b', 'Santo Antônio Maria Zaccaria, presbítero'],
  [7, 6, 'm', 'v', 'Santa Maria Goretti, virgem e mártir'],
  [7, 9, 'M', 'b', 'Santa Paulina do Coração Agonizante de Jesus, virgem', { br: true }],
  [7, 9, 'm', 'v', 'Santo Agostinho Zhao Rong e companheiros, mártires'],
  [7, 11, 'M', 'b', 'São Bento, abade'],
  [7, 13, 'm', 'b', 'Santo Henrique'],
  [7, 14, 'm', 'b', 'São Camilo de Lélis, presbítero'],
  [7, 15, 'M', 'b', 'São Boaventura, bispo e doutor'],
  [7, 16, 'm', 'b', 'Nossa Senhora do Carmo'],
  [7, 20, 'm', 'v', 'Santo Apolinário, bispo e mártir'],
  [7, 21, 'm', 'b', 'São Lourenço de Brindisi, presbítero e doutor'],
  [7, 22, 'F', 'b', 'Santa Maria Madalena'],
  [7, 23, 'm', 'b', 'Santa Brígida, religiosa'],
  [7, 24, 'm', 'b', 'São Charbel Makhlouf, presbítero'],
  [7, 25, 'F', 'v', 'São Tiago, apóstolo'],
  [7, 26, 'M', 'b', 'São Joaquim e Sant’Ana, pais de Nossa Senhora'],
  [7, 29, 'M', 'b', 'Santa Marta, Santa Maria e São Lázaro'],
  [7, 30, 'm', 'b', 'São Pedro Crisólogo, bispo e doutor'],
  [7, 31, 'M', 'b', 'Santo Inácio de Loyola, presbítero'],
  [8, 1, 'M', 'b', 'Santo Afonso Maria de Ligório, bispo e doutor'],
  [8, 2, 'm', 'b', 'Santo Eusébio de Vercelli, bispo'],
  [8, 2, 'm', 'b', 'São Pedro Juliano Eymard, presbítero'],
  [8, 4, 'M', 'b', 'São João Maria Vianney, presbítero'],
  [8, 5, 'm', 'b', 'Dedicação da Basílica de Santa Maria Maior'],
  [8, 6, 'F', 'b', 'Transfiguração do Senhor', { senhor: true }],
  [8, 7, 'm', 'v', 'São Sisto II, papa, e companheiros, mártires'],
  [8, 7, 'm', 'b', 'São Caetano, presbítero'],
  [8, 8, 'M', 'b', 'São Domingos, presbítero'],
  [8, 9, 'm', 'v', 'Santa Teresa Benedita da Cruz, virgem e mártir'],
  [8, 10, 'F', 'v', 'São Lourenço, diácono e mártir'],
  [8, 11, 'M', 'b', 'Santa Clara, virgem'],
  [8, 12, 'm', 'b', 'Santa Joana Francisca de Chantal, religiosa'],
  [8, 13, 'M', 'b', 'Santa Dulce dos Pobres, virgem', { br: true }],
  [8, 13, 'm', 'v', 'São Ponciano, papa, e Santo Hipólito, presbítero, mártires'],
  [8, 14, 'M', 'v', 'São Maximiliano Maria Kolbe, presbítero e mártir'],
  [8, 15, 'S', 'b', 'Assunção de Nossa Senhora', { domingoBr: [8, 15] }],
  [8, 16, 'm', 'b', 'Santo Estêvão da Hungria'],
  [8, 19, 'm', 'b', 'São João Eudes, presbítero'],
  [8, 20, 'M', 'b', 'São Bernardo, abade e doutor'],
  [8, 21, 'M', 'b', 'São Pio X, papa'],
  [8, 22, 'M', 'b', 'Nossa Senhora Rainha'],
  [8, 23, 'm', 'b', 'Santa Rosa de Lima, virgem'],
  [8, 24, 'F', 'v', 'São Bartolomeu, apóstolo'],
  [8, 25, 'm', 'b', 'São Luís de França'],
  [8, 25, 'm', 'b', 'São José de Calasanz, presbítero'],
  [8, 27, 'M', 'b', 'Santa Mônica'],
  [8, 28, 'M', 'b', 'Santo Agostinho, bispo e doutor'],
  [8, 29, 'M', 'v', 'Martírio de São João Batista'],
  [9, 3, 'M', 'b', 'São Gregório Magno, papa e doutor'],
  [9, 8, 'F', 'b', 'Natividade de Nossa Senhora'],
  [9, 12, 'm', 'b', 'Santíssimo Nome de Maria'],
  [9, 13, 'M', 'b', 'São João Crisóstomo, bispo e doutor'],
  [9, 14, 'F', 'v', 'Exaltação da Santa Cruz', { senhor: true }],
  [9, 15, 'M', 'b', 'Nossa Senhora das Dores'],
  [9, 16, 'M', 'v', 'São Cornélio, papa, e São Cipriano, bispo, mártires'],
  [9, 17, 'm', 'b', 'São Roberto Belarmino, bispo e doutor'],
  [9, 17, 'm', 'b', 'Santa Hildegarda de Bingen, virgem e doutora'],
  [9, 19, 'm', 'v', 'São Januário, bispo e mártir'],
  [9, 20, 'M', 'v', 'Santo André Kim Taegon, presbítero, São Paulo Chong Hasang e companheiros, mártires'],
  [9, 21, 'F', 'v', 'São Mateus, apóstolo e evangelista'],
  [9, 23, 'M', 'b', 'São Pio de Pietrelcina, presbítero'],
  [9, 26, 'm', 'v', 'São Cosme e São Damião, mártires'],
  [9, 27, 'M', 'b', 'São Vicente de Paulo, presbítero'],
  [9, 28, 'm', 'v', 'São Venceslau, mártir'],
  [9, 28, 'm', 'v', 'São Lourenço Ruiz e companheiros, mártires'],
  [9, 29, 'F', 'b', 'São Miguel, São Gabriel e São Rafael, arcanjos'],
  [9, 30, 'M', 'b', 'São Jerônimo, presbítero e doutor'],
  [10, 1, 'M', 'b', 'Santa Teresinha do Menino Jesus, virgem e doutora'],
  [10, 2, 'M', 'b', 'Santos Anjos da Guarda'],
  [10, 3, 'M', 'v', 'Santos André de Soveral, Ambrósio Francisco Ferro e companheiros, mártires de Cunhaú e Uruaçu', { br: true }],
  [10, 4, 'M', 'b', 'São Francisco de Assis'],
  [10, 5, 'm', 'b', 'Santa Faustina Kowalska, virgem'],
  [10, 6, 'm', 'b', 'São Bruno, presbítero'],
  [10, 7, 'M', 'b', 'Nossa Senhora do Rosário'],
  [10, 9, 'm', 'v', 'São Dionísio, bispo, e companheiros, mártires'],
  [10, 9, 'm', 'b', 'São João Leonardi, presbítero'],
  [10, 11, 'm', 'b', 'São João XXIII, papa'],
  [10, 12, 'S', 'b', 'Nossa Senhora da Conceição Aparecida, Padroeira do Brasil', { br: true }],
  [10, 14, 'm', 'v', 'São Calisto I, papa e mártir'],
  [10, 15, 'M', 'b', 'Santa Teresa de Jesus, virgem e doutora'],
  [10, 16, 'm', 'b', 'Santa Edwiges, religiosa'],
  [10, 16, 'm', 'b', 'Santa Margarida Maria Alacoque, virgem'],
  [10, 17, 'M', 'v', 'Santo Inácio de Antioquia, bispo e mártir'],
  [10, 18, 'F', 'v', 'São Lucas, evangelista'],
  [10, 19, 'm', 'v', 'São João de Brébeuf, Santo Isaac Jogues e companheiros, mártires'],
  [10, 19, 'm', 'b', 'São Paulo da Cruz, presbítero'],
  [10, 22, 'm', 'b', 'São João Paulo II, papa'],
  [10, 23, 'm', 'b', 'São João de Capistrano, presbítero'],
  [10, 24, 'm', 'b', 'Santo Antônio Maria Claret, bispo'],
  [10, 25, 'M', 'b', 'Santo Antônio de Sant’Ana Galvão, presbítero', { br: true }],
  [10, 28, 'F', 'v', 'São Simão e São Judas, apóstolos'],
  [11, 1, 'S', 'b', 'Todos os Santos', { domingoBr: [11, 1] }],
  [11, 2, 'S', 'r', 'Comemoração de todos os fiéis defuntos (Finados)', { finados: true }],
  [11, 3, 'm', 'b', 'São Martinho de Porres, religioso'],
  [11, 4, 'M', 'b', 'São Carlos Borromeu, bispo'],
  [11, 9, 'F', 'b', 'Dedicação da Basílica do Latrão', { senhor: true }],
  [11, 10, 'M', 'b', 'São Leão Magno, papa e doutor'],
  [11, 11, 'M', 'b', 'São Martinho de Tours, bispo'],
  [11, 12, 'M', 'v', 'São Josafá, bispo e mártir'],
  [11, 15, 'm', 'b', 'Santo Alberto Magno, bispo e doutor'],
  [11, 16, 'm', 'b', 'Santa Margarida da Escócia'],
  [11, 16, 'm', 'b', 'Santa Gertrudes, virgem'],
  [11, 17, 'M', 'b', 'Santa Isabel da Hungria, religiosa'],
  [11, 18, 'm', 'b', 'Dedicação das Basílicas de São Pedro e São Paulo'],
  [11, 21, 'M', 'b', 'Apresentação de Nossa Senhora'],
  [11, 22, 'M', 'v', 'Santa Cecília, virgem e mártir, padroeira da música'],
  [11, 23, 'm', 'v', 'São Clemente I, papa e mártir'],
  [11, 23, 'm', 'b', 'São Columbano, abade'],
  [11, 24, 'M', 'v', 'Santo André Dung-Lac e companheiros, mártires'],
  [11, 25, 'm', 'v', 'Santa Catarina de Alexandria, virgem e mártir'],
  [11, 30, 'F', 'v', 'Santo André, apóstolo'],
  [12, 3, 'M', 'b', 'São Francisco Xavier, presbítero'],
  [12, 4, 'm', 'b', 'São João Damasceno, presbítero e doutor'],
  [12, 6, 'm', 'b', 'São Nicolau, bispo'],
  [12, 7, 'M', 'b', 'Santo Ambrósio, bispo e doutor'],
  [12, 8, 'S', 'b', 'Imaculada Conceição de Nossa Senhora'],
  [12, 9, 'm', 'b', 'São João Diego Cuauhtlatoatzin'],
  [12, 10, 'm', 'b', 'Nossa Senhora de Loreto'],
  [12, 11, 'm', 'b', 'São Dâmaso I, papa'],
  [12, 12, 'F', 'b', 'Nossa Senhora de Guadalupe, Padroeira da América Latina'],
  [12, 13, 'M', 'v', 'Santa Luzia, virgem e mártir'],
  [12, 14, 'M', 'b', 'São João da Cruz, presbítero e doutor'],
  [12, 21, 'm', 'b', 'São Pedro Canísio, presbítero e doutor'],
  [12, 23, 'm', 'b', 'São João Câncio, presbítero'],
  [12, 26, 'F', 'v', 'Santo Estêvão, primeiro mártir'],
  [12, 27, 'F', 'b', 'São João, apóstolo e evangelista'],
  [12, 28, 'F', 'v', 'Santos Inocentes, mártires'],
  [12, 29, 'm', 'v', 'São Tomás Becket, bispo e mártir'],
  [12, 31, 'm', 'b', 'São Silvestre I, papa'],
];

export const NOME_GRAU = { S: 'Solenidade', F: 'Festa', M: 'Memória', m: 'Memória facultativa', C: 'Comemoração', D: 'Domingo', T: '' };
export const COR = {
  b: { nome: 'branco', css: '#ffffff' }, v: { nome: 'vermelho', css: '#b22222' }, r: { nome: 'roxo', css: '#6a3d9a' },
  g: { nome: 'verde', css: '#2e7d4f' }, o: { nome: 'rosa ou roxo', css: '#d27aa8' },
};
export const NOME_TEMPO = { 1: 'Advento', 4: 'Tempo do Natal', 5: 'Tempo Comum', 2: 'Quaresma', 6: 'Semana Santa e Tríduo Pascal', 3: 'Tempo Pascal' };
const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const Maiusc = s => s[0].toUpperCase() + s.slice(1);

// ---------- datas (sempre ao meio-dia local, para não escorregar de dia) ----------
const D = (a, m, d) => new Date(a, m - 1, d, 12);
const mais = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
const dias = (a, b) => Math.round((b - a) / 864e5);
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const domingoAteOuAntes = d => mais(d, -d.getDay());
const ord = n => n + 'º', orda = n => n + 'ª';

export function pascoa(ano) { // algoritmo de Meeus/Jones/Butcher
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4,
    f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return D(ano, mes, dia);
}
const cacheAno = new Map();
function marcos(ano) {
  if (cacheAno.has(ano)) return cacheAno.get(ano);
  const p = pascoa(ano);
  const natal = D(ano, 12, 25);
  const advento = mais(natal, -((natal.getDay() || 7) + 21));
  const jan2 = D(ano, 1, 2);
  const epifania = mais(jan2, (7 - jan2.getDay()) % 7);          // Brasil: domingo entre 2 e 8 de janeiro
  const batismo = epifania.getDate() >= 7 ? mais(epifania, 1) : mais(epifania, 7);
  let sagradaFamilia = D(ano, 12, 30);                           // domingo entre 26 e 31/12; sem domingo, dia 30
  for (let d = 26; d <= 31; d++) if (D(ano, 12, d).getDay() === 0) sagradaFamilia = D(ano, 12, d);
  const m = { p, natal, advento, epifania, batismo, sagradaFamilia, cinzas: mais(p, -46), ramos: mais(p, -7),
    pentecostes: mais(p, 49), cristoRei: mais(advento, -7) };
  cacheAno.set(ano, m);
  return m;
}

// ---------- próprio do tempo ----------
// prec: número menor vence (tabela das Normas Universais, simplificada)
function doTempo(d) {
  const m = marcos(d.getFullYear()), dom = d.getDay() === 0, sem = SEMANA[d.getDay()];
  const t = (tempo, nome, prec, cor, extra = {}) => ({ tempo, nome, prec, cor, grau: dom ? 'D' : 'T', ...extra });
  if (d >= m.natal) {
    if (+d === +m.natal) return t(4, 'Natal do Senhor', 2, 'b', { grau: 'S' });
    if (+d === +m.sagradaFamilia) return t(4, 'Sagrada Família de Jesus, Maria e José', 5, 'b', { grau: 'F' });
    return t(4, `${Maiusc(sem)} na Oitava do Natal`, 9, 'b', { comemoracao: true });
  }
  if (d <= m.batismo) {
    if (d.getMonth() === 0 && d.getDate() === 1) return t(4, 'Santa Maria, Mãe de Deus', 2, 'b', { grau: 'S' });
    if (+d === +m.epifania) return t(4, 'Epifania do Senhor', 2, 'b', { grau: 'S' });
    if (+d === +m.batismo) return t(4, 'Batismo do Senhor', 5, 'b', { grau: 'F' });
    return t(4, `${Maiusc(sem)} do Tempo do Natal`, 13, 'b');
  }
  if (d >= m.advento) {
    const s = Math.floor(dias(m.advento, d) / 7) + 1;
    if (dom) return t(1, `${ord(s)} Domingo do Advento`, 2, s === 3 ? 'o' : 'r');
    if (d.getDate() >= 17) return t(1, `${Maiusc(sem)}, ${d.getDate()} de dezembro`, 9, 'r', { comemoracao: true });
    return t(1, `${Maiusc(sem)} da ${orda(s)} semana do Advento`, 13, 'r');
  }
  if (d >= m.cinzas && d < m.p) {
    const ate = dias(d, m.p);
    if (ate === 3) return t(6, 'Quinta-feira Santa (à tarde, Missa da Ceia do Senhor)', 1, 'b', { semMemoria: true });
    if (ate === 2) return t(6, 'Sexta-feira da Paixão do Senhor', 1, 'v', { semMemoria: true });
    if (ate === 1) return t(6, 'Sábado Santo (à noite, Vigília Pascal)', 1, 'b', { semMemoria: true });
    if (dom && +d === +m.ramos) return t(6, 'Domingo de Ramos e da Paixão do Senhor', 2, 'v');
    if (d > m.ramos) return t(6, `${Maiusc(sem)} Santa`, 2, 'r', { semMemoria: true });
    if (+d === +m.cinzas) return t(2, 'Quarta-feira de Cinzas', 2, 'r', { semMemoria: true });
    const dom1 = mais(m.cinzas, 4);
    if (d < dom1) return t(2, `${Maiusc(sem)} depois das Cinzas`, 9, 'r', { comemoracao: true });
    const s = Math.floor(dias(dom1, d) / 7) + 1;
    if (dom) return t(2, `${ord(s)} Domingo da Quaresma`, 2, s === 4 ? 'o' : 'r');
    return t(2, `${Maiusc(sem)} da ${orda(s)} semana da Quaresma`, 9, 'r', { comemoracao: true });
  }
  if (d >= m.p && d <= m.pentecostes) {
    const n = dias(m.p, d), s = Math.floor(n / 7) + 1;
    if (n === 0) return t(3, 'Domingo da Páscoa na Ressurreição do Senhor', 1, 'b', { grau: 'S' });
    if (n < 7) return t(3, `${Maiusc(sem)} na Oitava da Páscoa`, 2, 'b', { semMemoria: true });
    if (n === 7) return t(3, '2º Domingo da Páscoa (da Divina Misericórdia)', 2, 'b');
    if (n === 42) return t(3, 'Ascensão do Senhor', 2, 'b', { grau: 'S' });           // Brasil: no domingo
    if (n === 49) return t(3, 'Pentecostes', 2, 'v', { grau: 'S' });
    if (dom) return t(3, `${ord(s)} Domingo da Páscoa`, 2, 'b');
    return t(3, `${Maiusc(sem)} da ${orda(s)} semana da Páscoa`, 13, 'b');
  }
  const n = dias(m.pentecostes, d);
  if (n === 7) return t(5, 'Santíssima Trindade', 3, 'b', { grau: 'S' });
  if (n === 11) return t(5, 'Santíssimo Corpo e Sangue de Cristo (Corpus Christi)', 3, 'b', { grau: 'S' });
  if (n === 19) return t(5, 'Sagrado Coração de Jesus', 3, 'b', { grau: 'S' });
  if (+d === +m.cristoRei) return t(5, 'Nosso Senhor Jesus Cristo, Rei do Universo', 3, 'b', { grau: 'S' });
  const s = d < m.cinzas
    ? Math.floor(dias(domingoAteOuAntes(m.batismo), d) / 7) + 1
    : 34 - dias(domingoAteOuAntes(d), m.cristoRei) / 7;
  if (dom) return t(5, `${ord(s)} Domingo do Tempo Comum`, 6, 'g');
  return t(5, `${Maiusc(sem)} da ${orda(s)} semana do Tempo Comum`, 13, 'g');
}

const PREC = { S: 3, F: 7, M: 10, m: 12 };

// santos do ano já no dia em que se celebram (transferências do Brasil e por impedimento): iso -> lista
const cacheSantos = new Map();
function santosDoAno(ano) {
  if (cacheSantos.has(ano)) return cacheSantos.get(ano);
  const mapa = new Map();
  const por = (d, e) => { const k = iso(d); if (!mapa.has(k)) mapa.set(k, []); mapa.get(k).push(e); };
  const m = marcos(ano);
  for (const [mes, dia, grau, cor, nome, op = {}] of SANTOS) {
    let d = D(ano, mes, dia);
    const e = { nome, grau, cor, prec: PREC[grau], br: !!op.br, senhor: !!op.senhor, nota: '' };
    if (grau === 'S') {
      if (op.domingoBr && d.getDay() !== 0) {
        const ini = D(ano, op.domingoBr[0], op.domingoBr[1]);
        const dom = mais(ini, (7 - ini.getDay()) % 7);
        // Todos os Santos não vai para o domingo que é dia de Finados (2/11): fica no dia 1º
        if (!(mes === 11 && dom.getDate() === 2)) {
          d = dom; e.nota = `No Brasil, celebrada no domingo (o dia ${dia}/${mes} cai em dia de semana).`;
        }
      }
      if (mes === 3 && dia === 19 && d >= m.ramos && d <= mais(m.p, 7)) { d = mais(m.ramos, -1); e.nota = 'Antecipada: o dia 19 cai na Semana Santa.'; }
      if (mes === 3 && dia === 25 && d >= m.ramos && d <= mais(m.p, 7)) { d = mais(m.p, 8); e.nota = 'Transferida: o dia 25 cai na Semana Santa ou na oitava da Páscoa.'; }
      const tp = doTempo(d);
      if (d.getDay() === 0 && tp.prec <= 2) { d = mais(d, 1); e.nota ||= `Transferida: o dia ${dia}/${mes} cai num domingo do ${tp.tempo === 1 ? 'Advento' : tp.tempo === 3 ? 'Tempo Pascal' : 'tempo da Quaresma'}.`; }
      const t2 = doTempo(d);
      if (t2.grau === 'S' && t2.prec <= 3) { d = mais(d, op.antes ? -1 : 1); e.nota = `Transferida: o dia ${dia}/${mes} coincide com ${t2.nome}.`; }
    }
    if (op.finados) e.prec = 3;
    por(d, e);
  }
  // memórias e festa móveis (dependem de Pentecostes)
  por(mais(m.pentecostes, 1), { nome: 'Bem-aventurada Virgem Maria, Mãe da Igreja', grau: 'M', cor: 'b', prec: 10, nota: '' });
  por(mais(m.pentecostes, 4), { nome: 'Nosso Senhor Jesus Cristo, Sumo e Eterno Sacerdote', grau: 'F', cor: 'b', prec: 7, nota: '' });
  por(mais(m.pentecostes, 20), { nome: 'Imaculado Coração da Bem-aventurada Virgem Maria', grau: 'M', cor: 'b', prec: 10, nota: '' });
  cacheSantos.set(ano, mapa);
  return mapa;
}

// ano litúrgico (começa no 1º domingo do Advento): ciclo dos domingos A/B/C e dos dias de semana I/II
export function anoLiturgico(d) {
  const fim = d >= marcos(d.getFullYear()).advento ? d.getFullYear() + 1 : d.getFullYear();
  return { ano: fim, dominical: ['C', 'A', 'B'][fim % 3], ferial: fim % 2 ? 'I' : 'II' };
}

// Um dia: a celebração principal, as outras do dia (facultativas ou comemorações), tempo e cor
export function diaLiturgico(dataOuIso) {
  const d = typeof dataOuIso === 'string' ? new Date(dataOuIso + 'T12:00') : D(dataOuIso.getFullYear(), dataOuIso.getMonth() + 1, dataOuIso.getDate());
  const tp = doTempo(d);
  const domingo = d.getDay() === 0;
  const santos = (santosDoAno(d.getFullYear()).get(iso(d)) || []).slice().sort((a, b) => a.prec - b.prec);
  let principal = { nome: tp.nome, grau: tp.grau, cor: tp.cor, prec: tp.prec, nota: '' };
  const outras = [];
  for (const s of santos) {
    let vence;
    if (s.grau === 'S') vence = s.prec < principal.prec || (domingo && tp.prec >= 5);
    else if (s.grau === 'F') vence = domingo ? s.senhor && tp.prec >= 5 : !tp.semMemoria && s.prec < principal.prec;
    else vence = !domingo && !tp.semMemoria && !tp.comemoracao && s.prec < principal.prec && principal.grau !== 'S' && principal.grau !== 'F';
    if (vence) {
      if (principal.grau === 'M' || principal.grau === 'm') outras.push(principal);
      principal = s;
    } else if (!domingo && !tp.semMemoria && principal.grau !== 'S' && principal.grau !== 'F' && (s.grau === 'M' || s.grau === 'm')) {
      // na Quaresma e de 17 a 31/12 a memória vira comemoração; duas memórias no mesmo dia ficam facultativas
      outras.push(tp.comemoracao ? { ...s, grau: 'C' } : s);
    }
  }
  if (principal.grau === 'M' && outras.some(o => o.grau === 'M')) {
    principal = { ...principal, grau: 'm' };
    outras.forEach((o, i) => { if (o.grau === 'M') outras[i] = { ...o, grau: 'm' }; });
  }
  const cor = principal.grau === 'm' ? tp.cor : principal.cor;      // memória facultativa não muda a cor do dia
  const { dominical, ferial } = anoLiturgico(d);
  const com = o => ({ ...o, nomeGrau: NOME_GRAU[o.grau] || '' });
  return {
    data: iso(d), diaSemana: SEMANA[d.getDay()], domingo, tempo: tp.tempo, nomeTempo: NOME_TEMPO[tp.tempo],
    principal: com(principal), diaDoTempo: principal.nome === tp.nome ? null : tp.nome, outras: outras.map(com),
    cor, nomeCor: COR[cor].nome, cssCor: COR[cor].css, anoDominical: dominical, anoFerial: ferial,
  };
}

export function mesLiturgico(ano, mes) {
  const n = new Date(ano, mes, 0).getDate();
  return Array.from({ length: n }, (_, i) => diaLiturgico(D(ano, mes, i + 1)));
}
