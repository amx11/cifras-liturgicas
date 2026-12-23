// Gera o PDF de uma missa com jsPDF. Módulo puro (sem DOM): recebe a classe jsPDF e os dados já prontos.
// missa = { titulo, subtitulo, cantos: [{ rotulo, nome, complemento, tom, linhas: [{ tipo, texto }] }] }
// Oração Eucarística: { rotulo, nome, oracao: blocos (oracoes-texto.js), dentro: { santo: canto... } }; soRoteiro = não abre página própria
// opcoes = { acordes: true, umaPorPagina: false, grande: false }

import { cantosNoInicio } from './oracoes-texto.js';

const MM_POR_PT = 0.3528;
const ESC_REFRAO = 1.15;   // refrão com letra 15% maior
const PAG = { l: 210, a: 297, esq: 16, dir: 16, topo: 16, base: 16 };

// As fontes padrão do PDF só cobrem Latin-1: troca aspas/travessões e descarta o que não cabe
export function limpar(s) {
  return String(s ?? '')
    .replace(/[‘’‚]/g, "'").replace(/[“”„]/g, '"')
    .replace(/[–—−]/g, '-').replace(/…/g, '...').replace(/[   ]/g, ' ')
    .replace(/✠/g, '+').replace(/★/g, '*')
    .replace(/\t/g, '    ').replace(/[♯]/g, '#').replace(/[♭]/g, 'b')
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, '');
}

export function gerarPDF(JsPDF, missa, opcoes = {}) {
  const { acordes = true, umaPorPagina = false, grande = false, capa = null } = opcoes;
  const doc = new JsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  // capa (imagem JPEG da página inteira) na 1ª página; a numeração começa na seguinte
  if (capa) { doc.addImage(capa, 'JPEG', 0, 0, 210, 297); doc.addPage(); }
  const pulo = capa ? 1 : 0;
  doc.setProperties({ title: limpar(missa.titulo), creator: 'Cifra Orante' });
  const largUtil = PAG.l - PAG.esq - PAG.dir;
  const limite = PAG.a - PAG.base - 6; // deixa espaço para o rodapé
  let y = PAG.topo;
  const cor = { texto: [25, 25, 25], suave: [110, 110, 110], acorde: [165, 55, 20], refrao: [200, 16, 46], linha: [200, 200, 200], verde: [47, 93, 80] };
  const fonte = (nome, estilo, tam, c = cor.texto) => { doc.setFont(nome, estilo); doc.setFontSize(tam); doc.setTextColor(...c); };

  const novaPagina = () => { doc.addPage(); y = PAG.topo; };
  const garantir = h => { if (y + h > limite) novaPagina(); };

  // ----- Cabeçalho e roteiro -----
  fonte('helvetica', 'bold', 20, cor.verde);
  doc.text(limpar(missa.titulo), PAG.esq, y + 7);
  y += 11;
  if (missa.subtitulo) { fonte('helvetica', 'normal', 10.5, cor.suave); doc.text(limpar(missa.subtitulo), PAG.esq, y + 3); y += 7; }
  doc.setDrawColor(...cor.verde); doc.setLineWidth(0.6); doc.line(PAG.esq, y, PAG.l - PAG.dir, y);
  y += 6;

  const cantos = missa.cantos;
  if (!cantos.length) { fonte('helvetica', 'italic', 11, cor.suave); doc.text('Nenhum canto escolhido.', PAG.esq, y + 4); y += 8; }
  else {
    fonte('helvetica', 'bold', 9, cor.suave);
    doc.text('ROTEIRO', PAG.esq, y); y += 5;
    for (const c of cantos) {
      garantir(6);
      fonte('helvetica', 'bold', 10.5);
      const rot = limpar(c.rotulo) + ':';
      doc.text(rot, PAG.esq, y);
      const x0 = PAG.esq + Math.max(32, doc.getTextWidth(rot) + 3);   // medido em negrito, antes de trocar a fonte
      fonte('helvetica', 'normal', 10.5);
      const nome = limpar(c.nome);
      doc.text(nome, x0, y);
      if (c.tom) {
        fonte('helvetica', 'bold', 10.5, cor.acorde);
        doc.text(limpar(c.tom), PAG.l - PAG.dir, y, { align: 'right' });
      }
      y += 5.4;
    }
    y += 3;
  }

  // ----- Cantos -----
  cantos.forEach((c, n) => {
    if (c.oracao) { oracao(c); return; }
    if (c.soRoteiro) return;
    if (c.imagens?.length) { cantoImagem(c, n); return; }
    const cifra = medirCifra(c, largUtil), { alt, altura: alturaCorpo } = cifra;
    const alturaTitulo = 16;
    const util = limite - PAG.topo;

    // Mantém o canto inteiro na mesma página quando couber
    if (umaPorPagina) novaPagina();
    else if (y + alturaTitulo + alturaCorpo > limite && alturaTitulo + alturaCorpo <= util) novaPagina();
    else {
      // separador entre cantos na mesma página
      garantir(alturaTitulo + alt * 3);
      doc.setDrawColor(...cor.linha); doc.setLineWidth(0.25); doc.line(PAG.esq, y, PAG.l - PAG.dir, y); y += 5;
    }

    fonte('helvetica', 'bold', 8, cor.suave);
    doc.text(limpar(c.rotulo).toUpperCase(), PAG.esq, y + 2); y += 5.5;
    fonte('helvetica', 'bold', 14);
    doc.text(limpar(c.nome), PAG.esq, y + 3.5);
    if (c.tom) {
      fonte('helvetica', 'bold', 12, cor.acorde);
      doc.text('Tom: ' + limpar(c.tom), PAG.l - PAG.dir, y + 3.5, { align: 'right' });
    }
    y += 6;
    if (c.complemento) { fonte('helvetica', 'italic', 9, cor.suave); doc.text(limpar(c.complemento), PAG.esq, y + 1.5); y += 4.5; }
    y += 2;

    desenharCifra(cifra, PAG.esq);
    y += 7;
  });

  function medirCifra(c, largura) {
    const linhas = c.linhas.filter(l => acordes || l.tipo !== 'acordes');
    while (linhas.length && linhas.at(-1).tipo === 'vazia') linhas.pop();
    const maxCol = Math.max(10, ...linhas.map(l => limpar(l.texto).length * (l.refrao ? ESC_REFRAO : 1)));
    const tam = Math.max(6.5, Math.min(grande ? 12.5 : 10.5, largura / (maxCol * 0.6 * MM_POR_PT)));
    const alt = tam * MM_POR_PT * 1.3;
    const altura = linhas.reduce((h, l) => h + (l.tipo === 'vazia' ? alt * 0.55 : l.refrao ? alt * ESC_REFRAO : alt), 0);
    return { linhas, tam, alt, altura };
  }
  function desenharCifra({ linhas, tam, alt }, x) {
    for (const l of linhas) {
      if (l.tipo === 'vazia') { y += alt * 0.55; continue; }
      const t = l.refrao ? tam * ESC_REFRAO : tam, a = l.refrao ? alt * ESC_REFRAO : alt;
      garantir(a + 1);
      // refrão: letra em negrito e maior; a linha de acordes dele no mesmo tamanho, para os acordes ficarem sobre a sílaba certa
      if (l.tipo === 'acordes') fonte('courier', 'bold', t, cor.acorde);
      else if (l.tipo === 'comentario') fonte('courier', 'italic', t, cor.suave);
      else if (l.refrao) fonte('courier', 'bold', t, cor.refrao);
      else fonte('courier', 'normal', t);
      doc.text(limpar(l.texto), x, y + t * MM_POR_PT * 0.85);
      y += a;
    }
  }

  // Oração Eucarística: quem reza na margem, resposta do povo em destaque, cifra de cada canto no ponto em que é cantado
  function oracao(c) {
    const recuo = 11, x = PAG.esq + recuo, larg = largUtil - recuo, tam = grande ? 13 : 11;
    // o título não fica sozinho no pé da página: conta também o canto que abre a oração
    const inicio = [...cantosNoInicio(c.oracao), ...(c.oracao[0]?.c === 'dialogo' ? ['dialogo'] : [])].find(p => c.dentro?.[p]);
    const precisa = Math.max(60, inicio ? 27 + medirCifra(c.dentro[inicio], larg).altura : 0);
    if (umaPorPagina || y + precisa > limite) novaPagina();
    else { doc.setDrawColor(...cor.linha); doc.setLineWidth(0.25); doc.line(PAG.esq, y, PAG.l - PAG.dir, y); y += 5; }
    fonte('helvetica', 'bold', 8, cor.suave); doc.text(limpar(c.rotulo).toUpperCase(), PAG.esq, y + 2); y += 5.5;
    fonte('helvetica', 'bold', 14); doc.text(limpar(c.nome), PAG.esq, y + 3.5); y += 9;
    const canto = parte => {
      const m = c.dentro?.[parte]; if (!m) return;
      const cifra = medirCifra(m, larg), total = 7 + cifra.altura;
      if (y + total > limite && total <= limite - PAG.topo) novaPagina(); else garantir(7 + cifra.alt * 3);
      fonte('helvetica', 'bold', 9.5, cor.verde);
      const nome = doc.splitTextToSize(limpar(`${m.rotulo}: ${m.nome}`), larg - 28); doc.text(nome[0], x, y + 3);
      if (m.tom) { fonte('helvetica', 'bold', 9.5, cor.acorde); doc.text('Tom: ' + limpar(m.tom), PAG.l - PAG.dir, y + 3, { align: 'right' }); }
      y += 6;
      desenharCifra(cifra, x);
      y += 4;
    };
    cantosNoInicio(c.oracao).forEach(canto);
    for (const b of c.oracao) {
      if (b.c === 'dialogo') canto(b.c);   // antes da primeira fala, para não cortar o diálogo
      if (b.k === 'h') { garantir(8); doc.setDrawColor(...cor.linha); doc.setLineWidth(0.2); doc.line(x, y, PAG.l - PAG.dir, y); y += 4; continue; }
      const povo = b.k === 'r' || b.k === 'a', nota = b.k === 'n' || b.k === 'o';
      const t = nota ? tam * 0.85 : tam, alt = t * MM_POR_PT * 1.32;
      const letra = () => fonte('helvetica', povo || b.k === 't' ? 'bold' : nota ? 'italic' : 'normal', t, povo ? cor.refrao : nota ? cor.suave : cor.texto);
      letra();
      const linhas = b.l.flatMap(l => doc.splitTextToSize(limpar(l), larg));
      // resposta do povo não se divide entre páginas; a fala do presidente pode, sem deixar uma linha sozinha
      garantir(alt * (linhas.length <= 3 || (povo && linhas.length <= 14) ? linhas.length : 2) + (nota || b.k === 't' ? 14 : 0));   // nota e subtítulo descem junto com o texto
      const marca = b.k === 'v' ? 'V.' : povo ? 'R.' : b.q || '';
      if (marca) {
        fonte('helvetica', 'bold', tam * 0.72, povo ? cor.refrao : cor.suave);
        doc.splitTextToSize(marca, recuo - 1).forEach((l, k) => doc.text(l, PAG.esq, y + t * MM_POR_PT * 0.85 + k * 3.2));
      }
      linhas.forEach((l, k) => {
        garantir(k === linhas.length - 2 ? alt * 2 : alt);
        letra(); doc.text(l, x, y + t * MM_POR_PT * 0.85); y += alt;
      });
      y += b.k === 'v' ? 0.8 : 2.4;
      if (b.c && b.c !== 'dialogo') canto(b.c);
    }
    y += 5;
  }

  // Cifra escaneada: cada página do PDF original vira uma imagem, ocupando a largura útil
  function cantoImagem(c, n) {
    novaPagina();
    fonte('helvetica', 'bold', 8, cor.suave);
    doc.text(limpar(c.rotulo).toUpperCase(), PAG.esq, y + 2); y += 5.5;
    fonte('helvetica', 'bold', 14);
    doc.text(limpar(c.nome), PAG.esq, y + 3.5);
    if (c.tom) { fonte('helvetica', 'bold', 12, cor.acorde); doc.text('Tom: ' + limpar(c.tom), PAG.l - PAG.dir, y + 3.5, { align: 'right' }); }
    y += 8;
    c.imagens.forEach((img, k) => {
      let w = largUtil, h = img.h * w / img.w;
      const disp = limite - y;
      if (h > disp) { if (k > 0 || disp < 120) { novaPagina(); } const d2 = limite - y; if (h > d2) { h = d2; w = img.w * h / img.h; } }
      doc.addImage(img.dataUrl, 'JPEG', PAG.esq, y, w, h, undefined, 'FAST');
      y += h + 4;
    });
  }

  // ----- Rodapé com numeração -----
  const total = doc.getNumberOfPages();
  for (let p = 1 + pulo; p <= total; p++) {
    doc.setPage(p);
    fonte('helvetica', 'normal', 8, cor.suave);
    doc.text(limpar(missa.titulo), PAG.esq, PAG.a - 9);
    doc.text(`${p - pulo} / ${total - pulo}`, PAG.l - PAG.dir, PAG.a - 9, { align: 'right' });
  }
  return doc;
}
