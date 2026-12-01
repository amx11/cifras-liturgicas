#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Lê as NOTAS direto do desenho vetorial de PDFs exportados pelo MuseScore (glifos SMuFL) e gera MusicXML 3.1.

Uso:
  python tools/pdf-musicxml.py                    # todos os PDFs de app/data/partitura SEM .mscz -> app/data/musicxml/<id>.mxl
  python tools/pdf-musicxml.py --ids 12,34        # só estes
  python tools/pdf-musicxml.py --out PASTA --ids 225 --todos   # (validação) grava em outra pasta, mesmo com .mscz

Relatório dos PDFs que não dá para ler (escaneados, fontes não SMuFL): tools/cache/pdf-musicxml-relatorio.json
Dependência: PyMuPDF (fitz). Sem rede.

Como lê: cada glifo musical (cabeça, clave, acidente, pausa, bandeirola, ponto, dígito de compasso) vem com a
posição exata; linhas da pauta, hastes e barras de compasso são linhas; barras de colcheia são polígonos;
ligaduras são curvas. A letra e as cifras são texto com posição.
"""
import io
import json
import math
import os
import re
import sys
import zipfile
from fractions import Fraction
from pathlib import Path
from xml.sax.saxutils import escape

import fitz  # PyMuPDF

RAIZ = Path(__file__).resolve().parent.parent
PASTA_PDF = RAIZ / 'app' / 'data' / 'partitura'
PASTA_MSCZ = RAIZ / 'tools' / 'cache' / 'mscz'
PASTA_SAIDA = RAIZ / 'app' / 'data' / 'musicxml'
RELATORIO = RAIZ / 'tools' / 'cache' / 'pdf-musicxml-relatorio.json'
AVISOS = RAIZ / 'tools' / 'cache' / 'pdf-musicxml-avisos.json'   # PDFs lidos, com sinais de leitura duvidosa

# --------------------------------------------------------------------------------------------------
# constantes SMuFL
FONTE_MUSICAL = re.compile(r'(?:^|\+)(MScore|Leland|Bravura|Emmentaler|Gonville|Gootville|Petaluma|Maestro|Finale|Sebastian)', re.I)
CABECAS = {0xE0A0: 2, 0xE0A1: 2, 0xE0A2: 4, 0xE0A3: 2, 0xE0A4: 1}   # E0A0 (brevis) aparece em salmodias sem valor fixo: tratada como mínima            # duração base em semínimas
PAUSAS = {0xE4E1: 16, 0xE4E2: 8, 0xE4E3: 4, 0xE4E4: 2, 0xE4E5: 1, 0xE4E6: Fraction(1, 2), 0xE4E7: Fraction(1, 4),
          0xE4E8: Fraction(1, 8), 0xE4E9: Fraction(1, 16), 0xE4EA: Fraction(1, 32)}
CLAVES = {  # codigo -> (sinal, linha, deslocamento de oitava)
    0xE050: ('G', 2, 0), 0xE051: ('G', 2, -2), 0xE052: ('G', 2, -1), 0xE053: ('G', 2, 1), 0xE054: ('G', 2, 2),
    0xE055: ('G', 2, -1), 0xE056: ('G', 2, -1), 0xE057: ('G', 2, 0),
    0xE05C: ('C', 3, 0), 0xE05D: ('C', 3, -1),
    0xE062: ('F', 4, 0), 0xE063: ('F', 4, -2), 0xE064: ('F', 4, -1), 0xE065: ('F', 4, 1), 0xE066: ('F', 4, 2),
}
D_REF = {'G': 32, 'F': 24, 'C': 28}                                          # G4, F3, C4
ACIDENTES = {0xE260: -1, 0xE261: 0, 0xE262: 1, 0xE263: 2, 0xE264: -2, 0xE268: 1, 0xE269: -1}
BANDEIROLAS_ACIMA = {0xE240: 1, 0xE242: 2, 0xE244: 3, 0xE246: 4, 0xE248: 1, 0xE24A: 2, 0xE24C: 3, 0xE24E: 4}
BANDEIROLAS_ABAIXO = {0xE241: 1, 0xE243: 2, 0xE245: 3, 0xE247: 4, 0xE249: 1, 0xE24B: 2, 0xE24D: 3, 0xE24F: 4}
PONTO = 0xE1E7
REPETE_PONTOS = 0xE044
DIGITOS = {0xE080 + i: i for i in range(10)}
COMUM, CORTADO = 0xE08A, 0xE08B
ELISAO = '‿'
LETRAS = 'CDEFGAB'
ORDEM_SUST = 'FCGDAEB'
ORDEM_BEMOL = 'BEADGCF'
NOME_TIPO = {Fraction(8): 'breve', Fraction(4): 'whole', Fraction(2): 'half', Fraction(1): 'quarter', Fraction(1, 2): 'eighth',
             Fraction(1, 4): '16th', Fraction(1, 8): '32nd', Fraction(1, 16): '64th', Fraction(1, 32): '128th'}
DIV = 96  # divisions por semínima (64a = 6, tercina de colcheia = 32)


class NaoLegivel(Exception):
    pass


# --------------------------------------------------------------------------------------------------
# extração bruta de uma página
def extrair_pagina(pg):
    glifos, textos = [], []
    rd = pg.get_text('rawdict')
    for b in rd['blocks']:
        for ln in b.get('lines', []):
            for sp in ln['spans']:
                fonte = sp['font']
                chars = sp['chars']
                if not chars:
                    continue
                musical = bool(FONTE_MUSICAL.search(fonte)) and 'text' not in fonte.lower()
                if musical:
                    for c in chars:
                        o = ord(c['c'])
                        if 0xE550 <= o <= 0xE55F:      # ligadura de elisão da letra
                            textos.append({'t': c['c'], 'x0': c['origin'][0], 'x1': c['origin'][0] + 0.4 * sp['size'], 'y': c['origin'][1],
                                           'sz': sp['size'], 'fonte': fonte, 'cor': 0, 'bold': False, 'ital': False})
                        elif o >= 0xE000:
                            glifos.append({'c': o, 'x': c['origin'][0], 'y': c['origin'][1], 'sz': sp['size'], 'fonte': fonte})
                else:
                    # parte o trecho nos espaços e nas folgas anormais entre letras (fronteira de sílaba)
                    grupos, cur = [], []
                    for c in chars:
                        if c['c'] == ' ':
                            if cur:
                                grupos.append(cur)
                            cur = []
                            continue
                        if cur and c['origin'][0] - cur[-1]['bbox'][2] > 0.088 * sp['size']:
                            grupos.append(cur)
                            cur = []
                        cur.append(c)
                    if cur:
                        grupos.append(cur)
                    for gr in grupos:
                        t = ''.join(c['c'] for c in gr)
                        if not t.strip():
                            continue
                        textos.append({'t': t, 'x0': gr[0]['bbox'][0], 'x1': gr[-1]['bbox'][2], 'y': gr[0]['origin'][1],
                                       'sz': sp['size'], 'fonte': fonte, 'cor': sp.get('color', 0),
                                       'bold': 'bold' in fonte.lower(), 'ital': 'italic' in fonte.lower() or 'oblique' in fonte.lower()})
    hl, vl, polis, curvas = [], [], [], []
    for d in pg.get_drawings():
        its = d['items']
        w = d.get('width') or 0
        tp = d['type']
        if all(i[0] == 'l' for i in its):
            if tp == 's':
                for i in its:
                    a, b = i[1], i[2]
                    if abs(a.y - b.y) < 0.02:
                        hl.append((min(a.x, b.x), max(a.x, b.x), a.y, w))
                    elif abs(a.x - b.x) < 0.02:
                        vl.append((a.x, min(a.y, b.y), max(a.y, b.y), w))
            elif tp in ('f', 'fs') and len(its) >= 3:
                pts = [its[0][1]] + [i[2] for i in its]
                polis.append([(p.x, p.y) for p in pts])
        elif any(i[0] == 'c' for i in its):
            r = d['rect']
            curvas.append((r.x0, r.y0, r.x1, r.y1, tp, len(its), w))
        else:
            for i in its:
                if i[0] in ('re', 'qu'):
                    r = i[1].rect if i[0] == 'qu' else i[1]
                    if tp in ('f', 'fs') and r.height > r.width * 3:
                        vl.append(((r.x0 + r.x1) / 2, r.y0, r.y1, r.width))
    return glifos, textos, hl, vl, polis, curvas


# --------------------------------------------------------------------------------------------------
# pautas
def achar_pautas(hl):
    """Acha as pautas: cinco linhas horizontais equidistantes com intervalos x sobrepostos."""
    por_y = {}
    exato = {}
    for x0, x1, y, w in hl:
        if w > 0.9:
            continue
        por_y.setdefault(round(y, 1), []).append((x0, x1))
        exato.setdefault(round(y, 1), []).append(y)
    ints = {}
    for y, lst in por_y.items():
        lst.sort()
        m = []
        for a, b in lst:
            if m and a <= m[-1][1] + 0.8:
                m[-1][1] = max(m[-1][1], b)
            else:
                m.append([a, b])
        ints[y] = m
    ys = sorted(ints)
    pautas = []
    usados = set()
    for i, y in enumerate(ys):
        for j in range(i + 1, len(ys)):
            d = sum(exato[ys[j]]) / len(exato[ys[j]]) - sum(exato[y]) / len(exato[y])
            if d < 2.2:
                continue
            if d > 9:
                break
            y_ex = sum(exato[y]) / len(exato[y])
            linhas = [y_ex + k * d for k in range(5)]

            def achar(v):
                for yy in (round(v, 1), round(v + 0.1, 1), round(v - 0.1, 1), round(v + 0.2, 1), round(v - 0.2, 1), round(v + 0.3, 1), round(v - 0.3, 1)):
                    if yy in ints:
                        return yy
                return None
            ks = [achar(v) for v in linhas]
            if None in ks:
                continue
            # intervalos da primeira linha que coincidem nas cinco
            for a, b in ints[ks[0]]:
                x0, x1 = a, b
                ok = True
                for kk in ks[1:]:
                    cob = [(p, q) for p, q in ints[kk] if p <= x0 + 1.5 and q >= x1 - 1.5]
                    if not cob:
                        ok = False
                        break
                if ok and (round(y, 1), round(a)) not in usados and x1 - x0 > 30:
                    usados.add((round(y, 1), round(a)))
                    pautas.append({'top': y_ex, 'bot': y_ex + 4 * d, 'sp': d, 'x0': x0, 'x1': x1})
    # remove duplicatas (mesma pauta achada com outro d)
    pautas.sort(key=lambda p: (p['top'], p['x0']))
    out = []
    for p in pautas:
        if any(abs(q['top'] - p['top']) < 0.5 and abs(q['x0'] - p['x0']) < 1 for q in out):
            continue
        out.append(p)
    return out


def agrupar_sistemas(pautas, vl):
    """Pautas ligadas por uma linha vertical na esquerda formam um sistema (grande pauta)."""
    pautas = sorted(pautas, key=lambda p: p['top'])
    sistemas = []
    for p in pautas:
        if sistemas:
            ult = sistemas[-1][-1]
            gap = p['top'] - ult['bot']
            ligada = False
            if gap < 45 * p['sp'] and abs(p['x0'] - ult['x0']) < 3 and abs(p['sp'] - ult['sp']) < 0.2:
                for x, y0, y1, w in vl:
                    if p['x0'] - 3 <= x <= p['x1'] + 3 and y0 <= ult['top'] + 0.3 * p['sp'] and y1 >= p['top'] - 0.3 * p['sp']:
                        ligada = True
                        break
            if ligada:
                sistemas[-1].append(p)
                continue
        sistemas.append([p])
    return sistemas


# --------------------------------------------------------------------------------------------------
class Pauta:
    def __init__(self, d, idx):
        self.top, self.bot, self.sp, self.x0, self.x1 = d['top'], d['bot'], d['sp'], d['x0'], d['x1']
        self.idx = idx
        self.cabecas, self.pausas, self.acid, self.pontos, self.claves = [], [], [], [], []
        self.digitos, self.bandeirolas, self.curvas = [], [], []


def lado_pauta(sist, y):
    """Pauta do sistema mais próxima de y (distância até as bordas)."""
    melhor, md = None, 1e9
    for p in sist:
        if y < p.top:
            dd = p.top - y
        elif y > p.bot:
            dd = y - p.bot
        else:
            dd = 0
        if dd < md:
            md, melhor = dd, p
    return melhor, md


def hastes_e_barras(vl, polis, sist, cabs_glifos):
    """Separa as linhas verticais em barras de compasso (por pauta) e hastes."""
    barras = {p.idx: [] for p in sist}
    hastes = []
    for x, y0, y1, w in vl:
        eh_barra = False
        sp0 = sist[0].sp
        if any(((-0.5 * sp0 <= x - g['x'] <= 0.5 * sp0) or (0.8 * sp0 <= x - g['x'] <= 1.65 * sp0))
               and (abs(g['y'] - y0) <= 0.3 * sp0 or abs(g['y'] - y1) <= 0.3 * sp0) for g in cabs_glifos):
            if sist[0].top - 8 * sp0 < y0 and y1 < sist[-1].bot + 8 * sp0:
                hastes.append({'x': x, 'y0': y0, 'y1': y1, 'w': w})
            continue
        for i, pi in enumerate(sist):
            for j in range(i, len(sist)):
                pj = sist[j]
                tol = 0.28 * pi.sp
                if abs(y0 - pi.top) <= tol and abs(y1 - pj.bot) <= tol and pi.x0 - 2 <= x <= pi.x1 + 2:
                    eh_barra = True
                    for k in range(i, j + 1):
                        barras[sist[k].idx].append((x, w))
                    break
                if j > i and abs(y0 - pi.top) <= tol and abs(y1 - pj.top) <= tol and pi.x0 - 2 <= x <= pi.x1 + 2:
                    eh_barra = True       # barra da pauta i prolongada até o topo da pauta j
                    for k in range(i, j):
                        barras[sist[k].idx].append((x, w))
                    break
            if eh_barra:
                break
        if not eh_barra and sist[0].top - 8 * sist[0].sp < y0 and y1 < sist[-1].bot + 8 * sist[0].sp:
            hastes.append({'x': x, 'y0': y0, 'y1': y1, 'w': w})
    return barras, hastes


def classificar_barras(lst, pauta, pontos_rep):
    """Agrupa as linhas de barra num grupo -> (x, tipo). tipo: single, double, final, repeat-fwd, repeat-back, repeat-both."""
    lst = sorted(set((round(x, 2), round(w, 2)) for x, w in lst))
    grupos = []
    for x, w in lst:
        if grupos and x - grupos[-1][-1][0] <= 1.5 * pauta.sp:
            grupos[-1].append((x, w))
        else:
            grupos.append([(x, w)])
    saida = []
    for g in grupos:
        xs = [a for a, _ in g]
        x_min, x_max = min(xs), max(xs)
        grosso = [a for a, w in g if w >= 1.4]
        esq = any(x_min - 3.2 * pauta.sp <= px < x_min + 0.2 for px, py in pontos_rep)
        dir_ = any(x_max - 0.2 <= px <= x_max + 3.2 * pauta.sp for px, py in pontos_rep)
        if esq and dir_:
            tp = 'repeat-both'
        elif esq:
            tp = 'repeat-back'
        elif dir_:
            tp = 'repeat-fwd'
        elif grosso:
            tp = 'final' if grosso[0] >= x_max - 0.01 else 'single'
        elif len(g) >= 2:
            tp = 'double'
        else:
            tp = 'single'
        saida.append({'x': (x_min + x_max) / 2, 'x0': x_min, 'x1': x_max, 'tipo': tp})
    return saida


def interp_poligono(pts, x):
    """Extensão vertical do polígono na posição x -> (ymin, ymax) ou None."""
    ys = []
    n = len(pts)
    for i in range(n):
        (ax, ay), (bx, by) = pts[i], pts[(i + 1) % n]
        if ax == bx:
            if abs(ax - x) < 0.05:
                ys += [ay, by]
            continue
        if min(ax, bx) - 0.01 <= x <= max(ax, bx) + 0.01:
            t = (x - ax) / (bx - ax)
            ys.append(ay + t * (by - ay))
    if not ys:
        return None
    return min(ys), max(ys)


# --------------------------------------------------------------------------------------------------
def processar_pagina(pg):
    glifos, textos, hl, vl, polis, curvas = extrair_pagina(pg)
    if not glifos:
        return [], textos, hl, polis
    pautas_d = achar_pautas(hl)
    if not pautas_d:
        return [], textos, hl, polis
    sistemas_d = agrupar_sistemas(pautas_d, vl)
    sistemas = []
    cont = 0
    for sd in sistemas_d:
        sist = []
        for k, d in enumerate(sd):
            sist.append(Pauta(d, k))
        sistemas.append(sist)
    # tamanho "normal" do glifo de cabeça: moda; menores = apojatura/cue
    tam = {}
    for g in glifos:
        if g['c'] in (0xE0A4, 0xE0A3, 0xE0A2):
            tam[round(g['sz'], 1)] = tam.get(round(g['sz'], 1), 0) + 1
    tam_normal = max(tam, key=tam.get) if tam else 18.8

    res = []
    for si, sist in enumerate(sistemas):
        sp = sist[0].sp
        top_s, bot_s = sist[0].top, sist[-1].bot
        prox_top = sistemas[si + 1][0].top if si + 1 < len(sistemas) else 1e9
        ant_bot = sistemas[si - 1][-1].bot if si > 0 else -1e9
        # glifos da banda do sistema
        for g in glifos:
            y = g['y']
            if not (top_s - 7 * sp <= y <= bot_s + 7 * sp):
                continue
            # pertence ao sistema se a banda é mais perto deste que dos vizinhos
            if si + 1 < len(sistemas) and y > bot_s + 7 * sp:
                continue
            p, dist = lado_pauta(sist, y)
            if dist > 6.5 * sp:
                continue
            if si + 1 < len(sistemas) and abs(y - prox_top) < dist:
                continue
            if si > 0 and abs(y - ant_bot) < dist:
                continue
            if not (p.x0 - 3 <= g['x'] <= p.x1 + 3):
                continue
            c = g['c']
            g2 = dict(g)
            g2['peq'] = g['sz'] < tam_normal * 0.82
            if c in CABECAS:
                p.cabecas.append(g2)
            elif c in PAUSAS:
                p.pausas.append(g2)
            elif c in ACIDENTES:
                p.acid.append(g2)
            elif c == PONTO:
                p.pontos.append(g2)
            elif c in CLAVES:
                p.claves.append(g2)
            elif c in DIGITOS or c in (COMUM, CORTADO):
                p.digitos.append(g2)
            elif c in BANDEIROLAS_ACIMA or c in BANDEIROLAS_ABAIXO:
                p.bandeirolas.append(g2)
            elif c == REPETE_PONTOS:
                p.__dict__.setdefault('rep', []).append(g2)
        barras, hastes = hastes_e_barras(vl, polis, sist, [g for g in glifos if g['c'] in CABECAS and g['sz'] > 5])
        for p in sist:
            p.barras = classificar_barras(barras[p.idx], p, [(g['x'], g['y']) for g in getattr(p, 'rep', [])])
        # curvas finas (ligaduras) -> por pauta
        for c in curvas:
            x0, y0, x1, y1, tp, n, w = c
            if tp not in ('f', 'fs') or n != 2:
                continue
            ym = (y0 + y1) / 2
            p, dist = lado_pauta(sist, ym)
            if dist < 3.5 * sp and p.x0 - 3 <= x0 and x1 <= p.x1 + 3:
                p.curvas.append(c)
        for p in sist:
            p.hastes = [h for h in hastes if p.top - 6 * sp <= (h['y0'] + h['y1']) / 2 <= p.bot + 6 * sp
                        and lado_pauta(sist, (h['y0'] + h['y1']) / 2)[0] is p]
        res.append(sist)
    return res, textos, hl, polis


# --------------------------------------------------------------------------------------------------
# Leitura de uma pauta de um sistema -> lista de elementos
def ligar_hastes(p, polis):
    """Associa cabeças a hastes; forma acordes; calcula duração."""
    sp = p.sp
    cab = sorted(p.cabecas, key=lambda g: g['x'])
    for g in cab:
        g['haste'] = None
        g['pos'] = None
    hastes = p.hastes
    for g in cab:
        melhor, md = None, 1e9
        for h in hastes:
            if not (h['y0'] - 0.45 * sp <= g['y'] <= h['y1'] + 0.45 * sp):
                continue
            # a extremidade da haste que toca a cabeça
            if min(abs(h['y0'] - g['y']), abs(h['y1'] - g['y'])) > 0.45 * sp and not (h['y0'] < g['y'] < h['y1']):
                continue
            dx = h['x'] - g['x']
            for lado, lo, hi in (('cima', 0.8 * sp, 1.6 * sp), ('baixo', -0.15 * sp, 0.5 * sp)):
                if lo <= dx <= hi:
                    d = abs(dx - (1.2 * sp if lado == 'cima' else 0.15 * sp))
                    if d < md:
                        md, melhor = d, h
        g['haste'] = melhor
    # acordes
    acordes = []
    por_haste = {}
    sem = []
    for g in cab:
        if g['haste'] is not None:
            por_haste.setdefault(id(g['haste']), []).append(g)
        else:
            sem.append(g)
    for lst in por_haste.values():
        acordes.append({'cabs': lst, 'haste': lst[0]['haste']})
    sem.sort(key=lambda g: g['x'])
    grupos = []
    for g in sem:
        for gr in grupos:
            if any(abs(g['x'] - o['x']) <= 1.4 * sp and abs(g['y'] - o['y']) <= 0.55 * sp * 1.01 * 2 and abs(g['x'] - o['x']) < 1.4 * sp for o in gr):
                gr.append(g)
                break
        else:
            grupos.append([g])
    for gr in grupos:
        acordes.append({'cabs': gr, 'haste': None})
    normais = [a for a in acordes if not all(g.get('peq') for g in a['cabs'])]

    def eh_apojatura(a):
        # cabeças pequenas: apojatura se não alinha com nota normal e é seguida logo por uma nota normal
        if not all(g.get('peq') for g in a['cabs']):
            return False
        xa = min(g['x'] for g in a['cabs'])
        xn = [min(g['x'] for g in b['cabs']) for b in normais]
        if any(abs(x - xa) <= 0.8 * sp for x in xn):
            return False
        return any(0.8 * sp < x - xa <= 5.5 * sp for x in xn)
    acordes = [a for a in acordes if not eh_apojatura(a)]
    for a in acordes:
        a['cabs'].sort(key=lambda g: -g['y'])  # de baixo para cima
        a['x'] = min(g['x'] for g in a['cabs'])
        a['xc'] = sum(g['x'] for g in a['cabs']) / len(a['cabs']) + 0.6 * sp
        a['base'] = max(CABECAS[g['c']] for g in a['cabs'])
        a['tipo_c'] = a['cabs'][0]['c']
    return acordes


def duracao_acordes(p, acordes, polis):
    sp = p.sp
    for a in acordes:
        h = a['haste']
        a['dir'] = None
        nflags = 0
        if h is not None:
            ymin_c = min(g['y'] for g in a['cabs'])
            ymax_c = max(g['y'] for g in a['cabs'])
            cima = (ymin_c - h['y0']) > (h['y1'] - ymax_c)
            a['dir'] = 'cima' if cima else 'baixo'
            ponta = h['y0'] if cima else h['y1']
            hx = h['x']
            # barras
            nb = 0
            for pts in polis:
                xs = [q[0] for q in pts]
                if min(xs) - 0.4 <= hx <= max(xs) + 0.4 and (max(xs) - min(xs)) > 1.0 * sp:
                    ext = interp_poligono(pts, min(max(hx, min(xs)), max(xs)))
                    if ext is None:
                        continue
                    cy = (ext[0] + ext[1]) / 2
                    altura = ext[1] - ext[0]
                    if altura > 1.6 * sp:
                        continue
                    if h['y0'] - 1.2 * sp <= cy <= h['y1'] + 1.2 * sp and abs(cy - ponta) <= 3.4 * sp:
                        nb += 1
            if nb:
                nflags = nb
            else:
                for b in p.bandeirolas:
                    if abs(b['x'] - hx) <= 1.0 * sp and abs(b['y'] - ponta) <= 1.2 * sp:
                        nflags = max(nflags, (BANDEIROLAS_ACIMA.get(b['c']) or BANDEIROLAS_ABAIXO.get(b['c'])))
        base = Fraction(a['base'])
        if a['tipo_c'] == 0xE0A4:
            dur = Fraction(1, 2 ** nflags)
        else:
            dur = base
        a['dur0'] = dur
        a['nflags'] = nflags


def contar_pontos(p, itens, chave_x, chave_y, largura_cab):
    """Pontos de aumento: ponto à direita do item, y próximo."""
    sp = p.sp
    usados = set()
    for it in sorted(itens, key=lambda i: i['x']):
        it['pontos'] = 0
    # cada ponto vai para o item mais próximo à esquerda
    for k, pt in enumerate(p.pontos):
        melhor, md = None, 1e9
        for it in itens:
            xr = it['x'] + it['larg']
            dx = pt['x'] - xr
            if dx < -0.3 * sp or dx > 3.2 * sp:
                continue
            ys = it['ys']
            dy = min(abs(pt['y'] - y) for y in ys)
            if dy > 0.75 * sp:
                continue
            d = dx + dy
            if d < md:
                md, melhor = d, it
        if melhor is not None:
            melhor['pontos'] += 1


def acidentes_chaves(p, estado, acordes):
    """Separa os acidentes que são armadura dos acidentes de nota. Devolve lista de 'armaduras' [(x, fifths)]."""
    sp = p.sp
    acs = sorted(p.acid, key=lambda g: g['x'])
    cabs = [g for a in acordes for g in a['cabs']]
    barras_x = [b['x1'] for b in p.barras]
    for a in acs:
        a['nota'] = None
    # 1) associação estrita: cabeça logo à direita, mesma altura
    for a in acs:
        melhor, md = None, 1e9
        for c in cabs:
            dx = c['x'] - a['x']
            if 0.3 * sp <= dx <= 2.45 * sp and abs(c['y'] - a['y']) <= 0.3 * sp:
                if dx < md:
                    md, melhor = dx, c
        a['cand'] = melhor
    # 2) corridas de acidentes consecutivos (armadura)
    corridas = []
    for a in acs:
        if corridas and a['x'] - corridas[-1][-1]['x'] <= 1.9 * sp:
            corridas[-1].append(a)
        else:
            corridas.append([a])
    chaves = []
    claves = sorted(p.claves, key=lambda g: g['x'])
    for run in corridas:
        x0 = run[0]['x']
        ancora = False
        for c in claves:
            if 0.5 * sp <= x0 - c['x'] <= 5.5 * sp:
                ancora = True
        for bx in barras_x:
            if 0.0 <= x0 - bx <= 3.2 * sp:
                ancora = True
        if not ancora:
            continue
        # letra de cada acidente conforme a clave vigente nesse x
        clave = None
        for c in claves:
            if c['x'] <= x0 + 1:
                clave = c
        clave_estado = estado.clave
        if clave is not None:
            sinal, linha, off = CLAVES[clave['c']]
            ref_y = clave['y']
        elif clave_estado is not None:
            sinal, linha, off, ref_y = clave_estado[0], clave_estado[1], clave_estado[2], None
        else:
            continue
        sinais = [ACIDENTES[a['c']] for a in run]
        nat = [a for a in run if a['c'] == 0xE261]
        sust = [a for a in run if a['c'] in (0xE262,)]
        bem = [a for a in run if a['c'] == 0xE260]
        if sust and bem:
            continue
        alvo = sust or bem
        if not alvo:
            if len(nat) == len(run) and len(run) >= 1 and (clave is not None or any(0 <= x0 - bx <= 3.2 * sp for bx in barras_x)):
                if all(a['cand'] is None for a in run):
                    chaves.append((run[-1]['x'], 0, run))
            continue
        # verifica a ordem das letras
        ok = True
        ordem = ORDEM_SUST if alvo[0]['c'] == 0xE262 else ORDEM_BEMOL
        for k, a in enumerate(alvo):
            let = letra_de(p, a['y'], clave, estado)
            if let is None or let != ordem[k]:
                ok = False
                break
        if not ok:
            continue
        # uma só nota de acidente com cabeça em dx 0.3..2.45 do mesmo y não vale chave quando for isolada e sem âncora de clave
        if len(alvo) == 1 and alvo[0]['cand'] is not None and clave is None:
            continue
        n = len(alvo) * (1 if alvo[0]['c'] == 0xE262 else -1)
        chaves.append((run[-1]['x'], n, run))
    ids = set()
    for x, n, run in chaves:
        for a in run:
            ids.add(id(a))
    for a in acs:
        if id(a) in ids:
            a['chave'] = True
        else:
            a['chave'] = False
    return [(x, n) for x, n, run in chaves]


def letra_de(p, y, clave, estado):
    if clave is not None:
        sinal, linha, off = CLAVES[clave['c']]
        d_ref = D_REF[sinal] + 7 * off
        L = round((p.bot - clave['y']) / p.sp)
        d_bot = d_ref - 2 * L
    elif estado.clave is not None:
        d_bot = estado.clave[3]
    else:
        return None
    pos = round((p.bot - y) / (p.sp / 2))
    return LETRAS[(d_bot + pos) % 7]


def fundir_hastes_duplas(p, acordes):
    """Duas hastes no mesmo x e mesmo sentido (duas vozes sobrepostas, só uma com barra/bandeirola): herda a duração e funde num acorde."""
    sp = p.sp
    acordes.sort(key=lambda a: a['x'])
    saida = []
    for a in acordes:
        alvo = None
        for b in saida:
            if (a['haste'] is not None and b['haste'] is not None and abs(a['x'] - b['x']) <= 0.6 * sp
                    and a['dir'] == b['dir'] and a['base'] == b['base'] and a['tipo_c'] == b['tipo_c']):
                alvo = b
                break
        if alvo is None:
            saida.append(a)
        else:
            alvo['nflags'] = max(alvo['nflags'], a['nflags'])
            alvo['pontos'] = max(alvo.get('pontos', 0), a.get('pontos', 0))
            if alvo['tipo_c'] == 0xE0A4:
                alvo['dur0'] = Fraction(1, 2 ** alvo['nflags'])
            alvo['cabs'] = sorted(alvo['cabs'] + a['cabs'], key=lambda g: -g['y'])
    acordes[:] = saida


def aplicar_quialteras(p, acordes, rest, textos):
    """Números de quiáltera (texto itálico pequeno '3', '5'...) -> fator de duração dos n itens centrados nele."""
    sp = p.sp
    itens = sorted([a for a in acordes] + [r for r in rest], key=lambda i: i['x'])
    for i in itens:
        i['fator'] = Fraction(1)
        i['quial'] = None
    usados = set()
    dig = [t for t in textos if re.fullmatch(r'[2-9]', t['t'].strip()) and t['sz'] <= 11.5 and p.top - 6 * sp <= t['y'] <= p.bot + 3.6 * sp
           and p.x0 <= t['x0'] <= p.x1 and ('italic' in t['fonte'].lower() or 'oblique' in t['fonte'].lower())]
    for t in sorted(dig, key=lambda t: t['x0']):
        n = int(t['t'].strip())
        xc = (t['x0'] + t['x1']) / 2
        if n > len(itens):
            continue
        normal = 1
        while normal * 2 < n:
            normal *= 2
        melhor, md = None, 1e9
        for k in range(0, len(itens) - n + 1):
            jan = itens[k:k + n]
            if any(id(i) in usados for i in jan):
                continue
            centro = (jan[0]['x'] + jan[-1]['x'] + 1.2 * sp) / 2
            d = abs(centro - xc)
            if d < md:
                md, melhor = d, k
        if melhor is not None and md < 2.0 * sp:
            jan = itens[melhor:melhor + n]
            for j, i in enumerate(jan):
                usados.add(id(i))
                i['fator'] = Fraction(normal, n)
                i['quial'] = (n, normal, 'start' if j == 0 else 'stop' if j == n - 1 else None)


def desdobrar_unissonos(acordes):
    """Duas vozes no mesmo som (cabeças com a mesma altura no mesmo acorde) viram dois acordes (vozes 1 e 2)."""
    novos = []
    for a in acordes:
        vistos, dup = [], []
        for g in a['cabs']:
            if any(abs(g['y'] - o['y']) < 1.0 for o in vistos):
                dup.append(g)
            else:
                vistos.append(g)
        if dup:
            a['cabs'] = vistos
            b = dict(a)
            b['cabs'] = dup
            a['dir'] = 'cima'
            b['dir'] = 'baixo'
            b['haste'] = a['haste']
            novos.append(b)
    acordes.extend(novos)


def elementos_pauta(p, estado, polis, textos=()):
    """Elementos ordenados por x da pauta de um sistema. Muda 'estado' (clave, armadura, compasso)."""
    sp = p.sp
    acordes = ligar_hastes(p, polis)
    duracao_acordes(p, acordes, polis)
    # rests
    rest = []
    for g in p.pausas:
        rest.append({'x': g['x'], 'larg': 1.2 * sp, 'ys': [g['y'] - 0.0], 'c': g['c'], 'y': g['y'], 'dur0': PAUSAS[g['c']]})
    for a in acordes:
        a['larg'] = 1.25 * sp
        a['ys'] = [g['y'] for g in a['cabs']]
        if a['base'] >= 4:
            a['larg'] = 1.7 * sp
    cab_it = []
    for a in acordes:
        for g in a['cabs']:
            cab_it.append({'x': g['x'], 'larg': a['larg'], 'ys': [g['y']], 'a': a})
    contar_pontos(p, cab_it + rest, None, None, None)
    for a in acordes:
        a['pontos'] = max([it['pontos'] for it in cab_it if it['a'] is a] or [0])
    fundir_hastes_duplas(p, acordes)
    aplicar_quialteras(p, acordes, rest, textos)
    desdobrar_unissonos(acordes)
    chaves = acidentes_chaves(p, estado, acordes)
    els = []
    for g in p.claves:
        els.append({'k': 'clave', 'x': g['x'], 'g': g})
    for x, n in chaves:
        els.append({'k': 'chave', 'x': x, 'n': n})
    # fórmula de compasso: agrupa dígitos por x (colunas)
    dig = sorted(p.digitos, key=lambda g: g['x'])
    cols = []
    for g in dig:
        if cols and g['x'] - cols[-1][-1]['x'] <= 1.0 * sp * 1.6 and abs(g['y'] - cols[-1][-1]['y']) < 2.5 * sp:
            # dígitos lado a lado (12/8): mesma altura, x próximo
            if abs(g['y'] - cols[-1][-1]['y']) < 0.3 * sp:
                cols[-1].append(g)
                continue
        # coluna nova se longe; senão mesma coluna (num/den empilhados)
        if cols and abs(g['x'] - cols[-1][0]['x']) <= 0.9 * sp * 2 and abs(g['y'] - cols[-1][0]['y']) > 0.3 * sp:
            cols[-1].append(g)
        else:
            cols.append([g])
    # reagrupa: junta colunas muito próximas em x
    blocos = []
    for g in dig:
        for b in blocos:
            if abs(g['x'] - b[-1]['x']) <= 2.6 * sp:
                b.append(g)
                break
        else:
            blocos.append([g])
    for b in blocos:
        if len(b) == 1 and b[0]['c'] in (COMUM, CORTADO):
            els.append({'k': 'compasso', 'x': b[0]['x'], 'beats': 4, 'bt': 4, 'sym': 'common' if b[0]['c'] == COMUM else 'cut'})
            if b[0]['c'] == CORTADO:
                els[-1]['beats'], els[-1]['bt'] = 2, 2
            continue
        ys = sorted(set(round(g['y'], 0) for g in b))
        if len(ys) < 2:
            continue
        ymid = (min(g['y'] for g in b) + max(g['y'] for g in b)) / 2
        num = sorted([g for g in b if g['y'] < ymid], key=lambda g: g['x'])
        den = sorted([g for g in b if g['y'] >= ymid], key=lambda g: g['x'])
        try:
            beats = int(''.join(str(DIGITOS[g['c']]) for g in num))
            bt = int(''.join(str(DIGITOS[g['c']]) for g in den))
        except ValueError:
            continue
        els.append({'k': 'compasso', 'x': min(g['x'] for g in b), 'beats': beats, 'bt': bt, 'sym': None})
    for a in acordes:
        els.append({'k': 'acorde', 'x': a['x'], 'a': a})
    for r in rest:
        els.append({'k': 'pausa', 'x': r['x'], 'r': r})
    for b in p.barras:
        els.append({'k': 'barra', 'x': b['x'], 'b': b})
    els.sort(key=lambda e: (e['x'], {'barra': 0, 'clave': 1, 'chave': 2, 'compasso': 3, 'pausa': 4, 'acorde': 4}[e['k']]))
    return els, acordes, rest


# --------------------------------------------------------------------------------------------------
def detectar_ligaduras(p, acordes):
    """Marca 'lig' nas cabeças que iniciam ligadura de valor. Devolve lista (cabeça) com tie start."""
    sp = p.sp
    cabs = [g for a in acordes for g in a['cabs']]
    for g in cabs:
        g['tie_ini'] = False
        g['tie_fim'] = False
    for c in p.curvas:
        x0, y0, x1, y1, tp, n, w = c
        if (y1 - y0) > 2.4 * sp or (x1 - x0) < 0.9 * sp:
            continue
        ca = None
        md = 1e9
        for g in cabs:
            dx = x0 - g['x']
            if 0.1 * sp <= dx <= 1.9 * sp:
                dy = min(abs(y0 - g['y']), abs(y1 - g['y']))
                if dy <= 1.5 * sp and dx + dy < md:
                    md, ca = dx + dy, g
        cb = None
        md = 1e9
        for g in cabs:
            dx = x1 - g['x']
            if -0.2 * sp <= dx <= 2.0 * sp and g is not ca:
                dy = min(abs(y0 - g['y']), abs(y1 - g['y']))
                if dy <= 1.5 * sp and dx + dy < md:
                    md, cb = dx + dy, g
        if ca is not None and cb is not None:
            if abs(ca['y'] - cb['y']) <= 0.2 * sp and cb['x'] > ca['x']:
                ca['tie_ini'] = True
                cb['tie_fim'] = True
        elif ca is not None and cb is None:
            if x1 >= p.x1 - 3.5 * sp:
                ca['tie_ini'] = True
        elif cb is not None and ca is None:
            cb['tie_fim'] = True


def ligar_acidentes(p, acordes):
    cabs = [g for a in acordes for g in a['cabs']]
    sp = p.sp
    for g in cabs:
        g['acc'] = None
    for a in p.acid:
        if a.get('chave'):
            continue
        melhor, md = None, 1e9
        for c in cabs:
            dx = c['x'] - a['x']
            if 0.3 * sp <= dx <= 4.6 * sp and abs(c['y'] - a['y']) <= 0.3 * sp and dx < md and c['acc'] is None:
                md, melhor = dx, c
        if melhor is not None:
            melhor['acc'] = ACIDENTES[a['c']]


# --------------------------------------------------------------------------------------------------
# texto: cifras e letra
RE_CIFRA = re.compile(r'^(N\.?C\.?|[A-G][#b♯♭]?(?:m|M|maj|min|dim|aug|sus|add|º|°|ø|\+|-|\d|\(|\)|#|b|♯|♭|Δ|△|\s)*(?:/[A-G][#b♯♭]?)?)$')


def norm_cifra(t):
    t = t.replace('♯', '#').replace('♭', 'b').replace(' ', ' ').strip()
    return re.sub(r'\s+', '', t)


def cifras_da_banda(textos, sist, x0, x1):
    sp = sist[0].sp
    top = sist[0].top
    toks = [t for t in textos if top - 9 * sp <= t['y'] <= top - 0.3 * sp and x0 - 6 <= t['x0'] <= x1 + 6]
    juntos = []
    for t in sorted(toks, key=lambda t: t['x0']):
        for j in juntos:
            if abs(j['y'] - t['y']) < 5 and -1 <= t['x0'] - j['x1'] <= 0.22 * t['sz']:
                j['t'] += t['t']
                j['x1'] = t['x1']
                break
        else:
            juntos.append(dict(t))
    out = []
    for j in juntos:
        tt = norm_cifra(j['t'])
        if tt and RE_CIFRA.match(tt) and len(tt) <= 14:
            j['cifra'] = tt
            out.append(j)
    return out


def linhas_de_letra(textos, sist, pos_sist, sistemas):
    sp = sist[0].sp
    prox_top = sistemas[pos_sist + 1][0].top if pos_sist + 1 < len(sistemas) else 1e9
    cand = []
    for t in textos:
        if not (sist[0].x0 - 40 <= t['x0'] <= sist[0].x1 + 20):
            continue
        for k, p in enumerate(sist):
            lim_sup = p.bot + 0.8 * sp
            if k + 1 < len(sist):
                lim_inf = sist[k + 1].top - 0.2 * sp
            else:
                lim_inf = min(prox_top - 1.5 * sp, p.bot + 30 * sp)
                if prox_top < 1e8 and t['y'] > prox_top - 9 * sp and RE_CIFRA.match(norm_cifra(t['t'])):
                    continue     # cifra da próxima pauta
            if lim_sup <= t['y'] <= lim_inf:
                cand.append((p.idx, t))
                break
    return cand


def eh_junta(t):
    return re.fullmatch(r'[-‿]+', t.strip()) is not None


def montar_letras(cand, hl):
    por_pauta = {}
    for k, t in cand:
        por_pauta.setdefault(k, []).append(t)
    res = {}
    for k, toks in por_pauta.items():
        tams = {}
        for t in toks:
            if not eh_junta(t['t']):
                tams[round(t['sz'])] = tams.get(round(t['sz']), 0) + len(t['t'])
        if not tams:
            continue
        dom = max(tams, key=tams.get)
        toks = [t for t in toks if (abs(t['sz'] - dom) <= 0.2 * dom or eh_junta(t['t'])) and t['t'].strip() not in ('R.', 'R') and not re.fullmatch(r'\d{1,2}\.', t['t'].strip())]
        toks.sort(key=lambda t: (t['y'], t['x0']))
        linhas = []
        for t in toks:
            if linhas and abs(linhas[-1][0]['y'] - t['y']) < 2.2:
                linhas[-1].append(t)
            else:
                linhas.append([t])
        cort = []
        for ln in linhas:
            if cort and ln[0]['y'] - cort[-1][0]['y'] > 3.2 * dom:
                break
            cort.append(ln)
        final = []
        for ln in cort:
            ln.sort(key=lambda t: t['x0'])
            juntar = [t for t in ln if eh_junta(t['t'])]
            reais = [t for t in ln if not eh_junta(t['t'])]
            sil = []
            for t in reais:
                txt = re.sub(r'[-]', ELISAO, t['t']).replace(' ', ' ').strip()
                s = {'x0': t['x0'], 'x1': t['x1'], 'y': t['y'], 'sz': t['sz'], 'partes': [q for q in txt.split(ELISAO) if q.strip()] or [txt]}
                if sil and any(abs(j['x0'] - sil[-1]['x1']) <= 1.6 and j['x0'] <= t['x0'] + 1.0 for j in juntar):
                    sil[-1]['partes'] += s['partes']
                    sil[-1]['x1'] = s['x1']
                else:
                    sil.append(s)
            for i, s in enumerate(sil):
                nxt = sil[i + 1]['x0'] if i + 1 < len(sil) else s['x1'] + 14
                s['hif'] = False
                s['ext'] = False
                for x0, x1, y, w in hl:
                    if not (s['y'] - 0.55 * s['sz'] <= y <= s['y'] + 0.35 * s['sz']):
                        continue
                    cx = (x0 + x1) / 2
                    comp = x1 - x0
                    if comp <= 0.8 * s['sz'] and s['x1'] - 2 <= cx <= nxt + 1.5 and y <= s['y'] - 0.15 * s['sz']:
                        s['hif'] = True
                    elif comp > 0.8 * s['sz'] and s['x1'] - 3 <= x0 <= s['x1'] + 6 and y >= s['y'] - 0.15 * s['sz']:
                        s['ext'] = True
            if sil:
                final.append(sil)
        res[k] = final
    return res


def alinhar(sils, chords):
    m, n = len(sils), len(chords)
    if m == 0 or n == 0:
        return {}
    INF = 1e18
    cs = [c['xc'] for c in chords]
    ss = [(s['x0'] + s['x1']) / 2 for s in sils]
    if m > n:
        return {i: min(range(n), key=lambda j: abs(cs[j] - ss[i])) for i in range(m)}
    dp = [[INF] * (n + 1) for _ in range(m + 1)]
    bk = [[0] * (n + 1) for _ in range(m + 1)]
    for j in range(n + 1):
        dp[0][j] = 0
    for i in range(1, m + 1):
        for j in range(i, n + 1):
            c = (ss[i - 1] - cs[j - 1]) ** 2
            a = dp[i - 1][j - 1] + c
            b = dp[i][j - 1]
            if a <= b:
                dp[i][j], bk[i][j] = a, 1
            else:
                dp[i][j], bk[i][j] = b, 0
    i, j = m, n
    res = {}
    while i > 0 and j > 0:
        if bk[i][j] == 1:
            res[i - 1] = j - 1
            i -= 1
            j -= 1
        else:
            j -= 1
    return res


# --------------------------------------------------------------------------------------------------
class Estado:
    def __init__(self):
        self.clave = None      # (sinal, linha, off, d_bot)
        self.fifths = 0
        self.beats, self.bt = 4, 4
        self.sym = None


def alter_da_chave(fif, letra):
    if fif > 0 and letra in ORDEM_SUST[:fif]:
        return 1
    if fif < 0 and letra in ORDEM_BEMOL[:-fif]:
        return -1
    return 0


def clave_de(p, g):
    sinal, linha, off = CLAVES[g['c']]
    L = round((p.bot - g['y']) / p.sp)
    return (sinal, linha, off, D_REF[sinal] + 7 * off - 2 * L)


def duracao_final(base, pontos):
    return base * (Fraction(2) - Fraction(1, 2 ** pontos)) if pontos else base


def ler_pdf(caminho):
    doc = fitz.open(str(caminho))
    meta_creator = doc.metadata.get('creator', '') or ''
    partes, estados = {}, {}
    tempo, titulo, n_pautas = None, '', 0
    for pn in range(len(doc)):
        pg = doc[pn]
        sistemas, textos, hl, polis = processar_pagina(pg)
        n_pautas += sum(len(s) for s in sistemas)
        if pn == 0 and not titulo:
            ts = [t for t in textos if t['sz'] >= 16]
            if ts:
                maior = max(ts, key=lambda t: t['sz'])
                titulo = ' '.join(t['t'] for t in sorted(ts, key=lambda t: t['x0'])
                                  if abs(t['y'] - maior['y']) < 3 and abs(t['sz'] - maior['sz']) < 0.5).strip()
        for si, sist in enumerate(sistemas):
            x0, x1, sp = sist[0].x0, sist[0].x1, sist[0].sp
            if tempo is None:
                for t in textos:
                    mm = re.match(r'^\s*=\s*(\d{2,3})\s*$', t['t'])
                    if mm and sist[0].top - 12 * sp <= t['y'] <= sist[0].top:
                        tempo = int(mm.group(1))
            cifras = cifras_da_banda(textos, sist, x0, x1)
            letras = montar_letras(linhas_de_letra(textos, sist, si, sistemas), hl)
            for p in sist:
                est = estados.setdefault(p.idx, Estado())
                els, acordes, rest = elementos_pauta(p, est, polis, textos)
                ligar_acidentes(p, acordes)
                detectar_ligaduras(p, acordes)
                comp = partes.setdefault(p.idx, [])
                _processar_pauta(p, est, els, comp)
                evs = p.eventos
                if p.idx in letras:
                    cand_ev = [e for e in evs if e['tipo'] == 'nota' and not e.get('lig_fim')]
                    for li, sils in enumerate(letras[p.idx]):
                        mp = alinhar(sils, cand_ev)
                        for i, s in enumerate(sils):
                            if i in mp:
                                cand_ev[mp[i]].setdefault('letra', {})[li + 1] = s
                if p.idx == 0 or len(sist) == 1:
                    for c in cifras:
                        melhor, md = None, 1e9
                        for e in evs:
                            d = abs(e['x'] - c['x0'])
                            if d < md:
                                md, melhor = d, e
                        if melhor is not None and md < 4 * sp:
                            melhor.setdefault('cifras', []).append(c['cifra'])
    for idx, comps in partes.items():
        ultimo_hif = {}
        for c in comps:
            for v in sorted(c['vozes']):
                for e in c['vozes'][v]:
                    for num, s in sorted(e.get('letra', {}).items()):
                        ant = ultimo_hif.get(num, False)
                        s['sil'] = ('middle' if s['hif'] else 'end') if ant else ('begin' if s['hif'] else 'single')
                        ultimo_hif[num] = s['hif']
    _resolver_ligaduras(partes)
    return {'partes': partes, 'tempo': tempo, 'titulo': titulo, 'creator': meta_creator, 'n_pautas': n_pautas}


def _processar_pauta(p, est, els, comps):
    sp = p.sp
    p.eventos = []
    memo, tie_alt = {}, {}

    def novo():
        return {'itens': [], 'mud': {}, 'barra_ini': None, 'barra_fim': None, 'mid': [], 'compasso': (est.beats, est.bt),
                'fifths0': est.fifths}

    atual = novo()
    pend_ini = None
    comps_sistema_ini = [False]
    for e in els:
        k = e['k']
        if k == 'clave':
            if e['x'] < p.x0 + 6 * sp and not atual['itens'] and not comps_sistema_ini[0]:
                est.fifths = 0          # clave no início do sistema sem armadura depois dela = Dó maior
                atual['fifths0'] = 0
            comps_sistema_ini[0] = True
            est.clave = clave_de(p, e['g'])
            if atual['itens']:
                atual['mid'].append(('clave', len(atual['itens']), est.clave))
            else:
                atual['mud']['clave'] = est.clave
        elif k == 'chave':
            est.fifths = e['n']
            if atual['itens']:
                atual['mid'].append(('chave', len(atual['itens']), e['n']))
            else:
                atual['fifths0'] = est.fifths
                atual['mud']['chave'] = e['n']
        elif k == 'compasso':
            est.beats, est.bt, est.sym = e['beats'], e['bt'], e['sym']
            atual['compasso'] = (est.beats, est.bt)
            if atual['itens']:
                atual['mid'].append(('compasso', len(atual['itens']), (e['beats'], e['bt'], e['sym'])))
            else:
                atual['mud']['compasso'] = (e['beats'], e['bt'], e['sym'])
        elif k == 'barra':
            b = e['b']
            if atual['itens']:
                atual['barra_fim'] = b['tipo']
                atual['barra_ini'] = pend_ini
                pend_ini = None
                comps.append(_fechar(atual, p))
                if b['tipo'] == 'repeat-both':
                    pend_ini = 'repeat-fwd'
                    comps[-1]['barra_fim'] = 'repeat-back'
                atual = novo()
                memo = {}
            else:
                if b['tipo'] in ('repeat-fwd', 'repeat-both'):
                    pend_ini = 'repeat-fwd'
                elif comps and b['tipo'] != 'single' and comps[-1].get('barra_fim') in (None, 'single'):
                    comps[-1]['barra_fim'] = b['tipo']
        elif k == 'acorde':
            a = e['a']
            notas = []
            for g in a['cabs']:
                pos = round((p.bot - g['y']) / (sp / 2))
                d = (est.clave[3] if est.clave else 30) + pos
                letra = LETRAS[d % 7]
                if g.get('acc') is not None:
                    alt, mostra = g['acc'], True
                    memo[d] = alt
                elif g.get('tie_fim') and d in tie_alt:
                    alt, mostra = tie_alt[d], False
                elif d in memo:
                    alt, mostra = memo[d], False
                else:
                    alt, mostra = alter_da_chave(est.fifths, letra), False
                if g.get('tie_ini'):
                    tie_alt[d] = alt
                elif d in tie_alt and not g.get('tie_fim'):
                    tie_alt.pop(d, None)
                midi = 12 * (d // 7 + 1) + {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}[letra] + alt
                notas.append({'step': letra, 'alter': alt, 'oct': d // 7, 'mostra': mostra, 'tie_ini': g.get('tie_ini'),
                              'tie_fim': g.get('tie_fim'), 'midi': midi})
            ev = {'tipo': 'nota', 'x': a['x'], 'xc': a['xc'], 'notas': notas, 'dur0': a['dur0'], 'pontos': a.get('pontos', 0),
                  'dir': a['dir'], 'lig_fim': any(n['tie_fim'] for n in notas),
                  'fator': a.get('fator', Fraction(1)), 'quial': a.get('quial'), 'brevis': a['tipo_c'] == 0xE0A0}
            atual['itens'].append(ev)
            p.eventos.append(ev)
        elif k == 'pausa':
            r = e['r']
            ev = {'tipo': 'pausa', 'x': r['x'], 'xc': r['x'] + 0.6 * sp, 'dur0': r['dur0'], 'pontos': r.get('pontos', 0), 'y': r['y'],
                  'cheia': r['c'] == 0xE4E3, 'fator': r.get('fator', Fraction(1)), 'quial': r.get('quial')}
            atual['itens'].append(ev)
            p.eventos.append(ev)
    if atual['itens']:
        atual['barra_fim'] = atual['barra_fim'] or 'single'
        atual['barra_ini'] = pend_ini
        comps.append(_fechar(atual, p))


def _fechar(m, p):
    sp = p.sp
    itens = m['itens']
    beats, bt = m['compasso']
    esperado = Fraction(beats * 4, bt)
    chords = [i for i in itens if i['tipo'] == 'nota']
    multi = any(a is not b and a['dir'] == 'cima' and b['dir'] == 'baixo' and abs(a['x'] - b['x']) <= 1.0 * sp
                for a in chords for b in chords)
    mid = (p.top + p.bot) / 2
    vozes = {1: [], 2: []}
    for i in itens:
        if i['tipo'] == 'nota':
            v = 2 if (multi and i['dir'] == 'baixo') else 1
        else:
            v = 2 if (multi and i['y'] > mid + 0.9 * sp) else 1
        i['voz'] = v
        vozes[v].append(i)
    if not vozes[2]:
        del vozes[2]
    m['tot'] = {}
    for v, lst in vozes.items():
        # (cabeças brevis de salmodia: valor não está no desenho; ficam como mínima)
        t = Fraction(0)
        lst.sort(key=lambda i: i['x'])
        for i in lst:
            d = duracao_final(i['dur0'], i['pontos']) * i['fator']
            if i['tipo'] == 'pausa' and i['cheia'] and len(lst) == 1:
                d = esperado
            i['dur'] = d
            i['t'] = t
            t += d
        m['tot'][v] = t
    m['vozes'] = vozes
    m['esperado'] = esperado
    return m


def _resolver_ligaduras(partes):
    for idx, comps in partes.items():
        seqs = {}
        for c in comps:
            for v, lst in c['vozes'].items():
                for e in lst:
                    if e['tipo'] == 'nota':
                        seqs.setdefault(v, []).append(e)
        for v, seq in seqs.items():
            for e in seq:
                for n in e['notas']:
                    n['tie_stop'] = False
                    n['tie_start'] = False
            for i, e in enumerate(seq):
                for n in e['notas']:
                    if n.get('tie_ini') and i + 1 < len(seq):
                        for m in seq[i + 1]['notas']:
                            if m['midi'] == n['midi'] and m['step'] == n['step']:
                                m['tie_stop'] = True
                                n['tie_start'] = True


# --------------------------------------------------------------------------------------------------
# MusicXML
def f(x):
    return escape(str(x))


def tipo_e_pontos(dur):
    for p in range(0, 4):
        base = dur / (Fraction(2) - Fraction(1, 2 ** p))
        if base in NOME_TIPO:
            return NOME_TIPO[base], p
    return None, 0


TIPOS_ACORDE = {
    '': 'major', 'm': 'minor', 'min': 'minor', '-': 'minor', '7': 'dominant', 'm7': 'minor-seventh', 'min7': 'minor-seventh',
    'maj7': 'major-seventh', '7M': 'major-seventh', 'M7': 'major-seventh', 'dim': 'diminished', 'o': 'diminished',
    'dim7': 'diminished-seventh', 'm7(b5)': 'half-diminished', 'm7b5': 'half-diminished', 'sus': 'suspended-fourth',
    'sus4': 'suspended-fourth', 'sus2': 'suspended-second', '6': 'major-sixth', 'm6': 'minor-sixth', '9': 'dominant-ninth',
    'm9': 'minor-ninth', 'maj9': 'major-ninth', 'aug': 'augmented', '+': 'augmented',
}


def harmonia_xml(txt):
    t = norm_cifra(txt)
    mm = re.match(r'^([A-G])([#b]?)(.*?)(?:/([A-G])([#b]?))?$', t)
    if not mm:
        return ''
    alt = {'#': 1, 'b': -1}
    x = f'<harmony><root><root-step>{mm.group(1)}</root-step>'
    if mm.group(2):
        x += f'<root-alter>{alt[mm.group(2)]}</root-alter>'
    x += '</root>'
    suf = mm.group(3)
    x += f'<kind text="{f(suf)}">{TIPOS_ACORDE.get(suf, "other")}</kind>'
    if mm.group(4):
        x += f'<bass><bass-step>{mm.group(4)}</bass-step>'
        if mm.group(5):
            x += f'<bass-alter>{alt[mm.group(5)]}</bass-alter>'
        x += '</bass>'
    return x + '</harmony>'


def clave_xml(c):
    sinal, linha, off, d = c
    return (f'<clef><sign>{sinal}</sign><line>{linha}</line>'
            + (f'<clef-octave-change>{off}</clef-octave-change>' if off else '') + '</clef>')


def lyric_xml(num, s):
    partes = s['partes']
    n = len(partes)
    x = f'<lyric number="{num}">'
    for i, ptxt in enumerate(partes):
        sil = s.get('sil', 'single')
        if n > 1:
            if i == 0:
                sil = 'end' if sil in ('middle', 'end') else 'single'
            elif i == n - 1:
                sil = 'begin' if sil in ('begin', 'middle') else 'single'
            else:
                sil = 'single'
        if i > 0:
            x += '<elision> </elision>'
        x += f'<syllabic>{sil}</syllabic><text>{f(ptxt)}</text>'
    if s.get('ext'):
        x += '<extend/>'
    return x + '</lyric>'


ACID_NOME = {1: 'sharp', -1: 'flat', 0: 'natural', 2: 'double-sharp', -2: 'flat-flat'}


def partes_para_xml(score):
    partes = score['partes']
    ids = sorted(partes)
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">',
           '<score-partwise version="3.1">']
    if score.get('titulo'):
        out.append(f'<work><work-title>{f(score["titulo"])}</work-title></work>')
    out.append('<identification><encoding><software>Cifras Liturgicas (pdf-musicxml)</software></encoding></identification>')
    out.append('<part-list>' + ''.join(f'<score-part id="P{i + 1}"><part-name print-object="no">Pauta {i + 1}</part-name></score-part>' for i in ids) + '</part-list>')
    for i in ids:
        comps = partes[i]
        out.append(f'<part id="P{i + 1}">')
        primeiro = True
        atual_estado = {}
        pickup = bool(comps) and comps[0]['tot'].get(1, 0) < comps[0]['esperado']
        for mi, c in enumerate(comps):
            num = mi if pickup else mi + 1
            imp = ' implicit="yes"' if (pickup and mi == 0) else ''
            out.append(f'<measure number="{num}"{imp}>')
            if c.get('barra_ini') == 'repeat-fwd':
                out.append('<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>')
            mud = dict(c['mud'])
            # só reescreve clave/armadura/compasso quando mudam de verdade (cada sistema repete essas marcas)
            if not primeiro:
                if 'clave' in mud and mud['clave'] == atual_estado.get('clave'):
                    del mud['clave']
                if 'chave' in mud and mud['chave'] == atual_estado.get('chave'):
                    del mud['chave']
                if 'compasso' in mud and tuple(mud['compasso'][:2]) == tuple(atual_estado.get('compasso', ())[:2]):
                    del mud['compasso']
            if primeiro or mud:
                a = '<attributes>'
                if primeiro:
                    a += f'<divisions>{DIV}</divisions>'
                if primeiro or 'chave' in mud:
                    a += f'<key><fifths>{mud.get("chave", c["fifths0"])}</fifths></key>'
                if primeiro or 'compasso' in mud:
                    b, bt, sym = mud.get('compasso', (c['compasso'][0], c['compasso'][1], None))
                    simb = f' symbol="{sym}"' if sym else ''
                    a += f'<time{simb}><beats>{b}</beats><beat-type>{bt}</beat-type></time>'
                if primeiro or 'clave' in mud:
                    a += clave_xml(mud.get('clave') or ('G', 2, 0, 30))
                a += '</attributes>'
                out.append(a)
                if primeiro or 'chave' in mud:
                    atual_estado['chave'] = mud.get('chave', c['fifths0'])
                if primeiro or 'compasso' in mud:
                    atual_estado['compasso'] = tuple(mud.get('compasso', (c['compasso'][0], c['compasso'][1], None)))
                if primeiro or 'clave' in mud:
                    atual_estado['clave'] = mud.get('clave') or ('G', 2, 0, 30)
                if primeiro and score.get('tempo'):
                    out.append(f'<sound tempo="{score["tempo"]}"/>')
                primeiro = False
            mids = c.get('mid', [])
            vozes = c['vozes']
            vs = sorted(vozes)
            for vi, v in enumerate(vs):
                if vi > 0:
                    out.append(f'<backup><duration>{int(c["tot"][vs[vi - 1]] * DIV)}</duration></backup>')
                for k, e in enumerate(vozes[v]):
                    if v == 1:
                        for (tp, ik, val) in mids:
                            if ik == k and k > 0:
                                if tp == 'clave' and val != atual_estado.get('clave'):
                                    out.append('<attributes>' + clave_xml(val) + '</attributes>')
                                    atual_estado['clave'] = val
                                elif tp == 'chave' and val != atual_estado.get('chave'):
                                    out.append(f'<attributes><key><fifths>{val}</fifths></key></attributes>')
                                    atual_estado['chave'] = val
                                elif tp == 'compasso' and tuple(val[:2]) != tuple(atual_estado.get('compasso', ())[:2]):
                                    out.append(f'<attributes><time><beats>{val[0]}</beats><beat-type>{val[1]}</beat-type></time></attributes>')
                                    atual_estado['compasso'] = tuple(val)
                        for ch in e.get('cifras', []):
                            h = harmonia_xml(ch)
                            if h:
                                out.append(h)
                    d = int(round(e['dur'] * DIV))
                    tp, pts = tipo_e_pontos(duracao_final(e['dur0'], e['pontos']))
                    if tp is None:
                        tp, pts = NOME_TIPO.get(e['dur0'], 'quarter'), 0
                    ptxt = '<dot/>' * pts
                    tm = ''
                    if e.get('quial'):
                        tm = f'<time-modification><actual-notes>{e["quial"][0]}</actual-notes><normal-notes>{e["quial"][1]}</normal-notes></time-modification>'
                    if e['tipo'] == 'pausa':
                        med = e['cheia'] and len(vozes[v]) == 1
                        out.append(f'<note><rest{" measure=" + chr(34) + "yes" + chr(34) if med else ""}/><duration>{d}</duration><voice>{v}</voice>'
                                   + ('' if med else f'<type>{tp}</type>{ptxt}{tm}') + '</note>')
                        continue
                    for ni, n in enumerate(e['notas']):
                        s = '<note>' + ('<chord/>' if ni > 0 else '')
                        s += f'<pitch><step>{n["step"]}</step>' + (f'<alter>{n["alter"]}</alter>' if n['alter'] else '') + f'<octave>{n["oct"]}</octave></pitch>'
                        s += f'<duration>{d}</duration>'
                        if n.get('tie_stop'):
                            s += '<tie type="stop"/>'
                        if n.get('tie_start'):
                            s += '<tie type="start"/>'
                        s += f'<voice>{v}</voice><type>{tp}</type>{ptxt}{tm}'
                        if n['mostra']:
                            s += f'<accidental>{ACID_NOME[n["alter"]]}</accidental>'
                        if e['dir']:
                            s += f'<stem>{"up" if e["dir"] == "cima" else "down"}</stem>'
                        if n.get('tie_stop') or n.get('tie_start'):
                            s += '<notations>' + ('<tied type="stop"/>' if n.get('tie_stop') else '') + ('<tied type="start"/>' if n.get('tie_start') else '') + '</notations>'
                        if ni == 0:
                            for num_l, sl in sorted(e.get('letra', {}).items()):
                                s += lyric_xml(num_l, sl)
                        out.append(s + '</note>')
            bf = c.get('barra_fim')
            if bf == 'repeat-back':
                out.append('<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>')
            elif bf == 'final':
                out.append('<barline location="right"><bar-style>light-heavy</bar-style></barline>')
            elif bf == 'double':
                out.append('<barline location="right"><bar-style>light-light</bar-style></barline>')
            out.append('</measure>')
        out.append('</part>')
    out.append('</score-partwise>')
    return '\n'.join(out)


def gravar_mxl(xml, destino):
    destino = Path(destino)
    destino.parent.mkdir(parents=True, exist_ok=True)
    cont = ('<?xml version="1.0" encoding="UTF-8"?><container><rootfiles><rootfile full-path="score.xml" '
            'media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>')
    with zipfile.ZipFile(destino, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('META-INF/container.xml', cont)
        z.writestr('score.xml', xml.encode('utf-8'))


def motivo_ilegivel(caminho):
    """Motivo (str) se o PDF não dá para ler pelos glifos; senão None."""
    try:
        doc = fitz.open(str(caminho))
    except Exception as e:
        return f'não abriu: {e}'
    if len(doc) == 0:
        return 'PDF vazio'
    nglif, nimg, fontes = 0, 0, set()
    for pg in doc:
        nimg += len(pg.get_images())
        for b in pg.get_text('rawdict')['blocks']:
            for ln in b.get('lines', []):
                for sp in ln['spans']:
                    fontes.add(sp['font'].split('+')[-1])
                    if FONTE_MUSICAL.search(sp['font']) and 'text' not in sp['font'].lower():
                        nglif += sum(1 for c in sp['chars'] if 0xE0A0 <= ord(c['c']) <= 0xE0A4)
    if nglif == 0:
        cr = (doc.metadata.get('creator', '') or '')[:30]
        if nimg:
            return f'escaneado/imagem (sem glifos SMuFL; {nimg} imagens; creator "{cr}")'
        return f'sem glifos musicais SMuFL (fontes: {", ".join(sorted(fontes))[:80]}; creator "{cr}")'
    return None


def avisos_da_leitura(i, sc):
    """Sinais de que a leitura pode ter erro: compassos cuja soma não fecha com a fórmula, cabeças brevis (salmodia)."""
    comps = sc['partes'].get(0, [])
    ruins = 0
    brevis = 0
    for j, c in enumerate(comps):
        for v, lst in c['vozes'].items():
            brevis += sum(1 for e in lst if e['tipo'] == 'nota' and e.get('brevis'))
        if 0 < j < len(comps) - 1 and c['tot'].get(1) != c['esperado']:
            ruins += 1
    return {'id': i, 'pautas': len(sc['partes']), 'compassos': len(comps), 'compassos_que_nao_fecham': ruins,
            'cabecas_brevis': brevis}


def converter(caminho):
    sc = ler_pdf(caminho)
    if not sc['partes'] or not any(sc['partes'].values()):
        raise NaoLegivel('nenhuma pauta/nota reconhecida')
    return sc, partes_para_xml(sc)


def main(argv):
    import argparse
    import traceback
    ap = argparse.ArgumentParser()
    ap.add_argument('--ids', default='')
    ap.add_argument('--out', default=str(PASTA_SAIDA))
    ap.add_argument('--todos', action='store_true', help='inclui os que têm .mscz (validação)')
    a = ap.parse_args(argv)
    # músicas do acervo com partitura local (PDFs "-cifra" são cifras, não partituras)
    caminhos = {}
    try:
        for x in json.loads((RAIZ / 'app' / 'data' / 'musicas.json').read_text(encoding='utf-8'))['musicas']:
            if x.get('partituraLocal'):
                caminhos[str(x['id'])] = RAIZ / 'app' / x['partituraLocal']
    except (OSError, ValueError, KeyError):
        caminhos = {p.stem: p for p in PASTA_PDF.glob('*.pdf') if not p.stem.endswith('-cifra')}
    ids = [s for s in a.ids.split(',') if s] if a.ids else sorted(caminhos)
    tem_mscz = {p.stem for p in PASTA_MSCZ.glob('*.mscz')}
    rel, lidos, avisos = [], 0, []
    for i in ids:
        if not a.todos and i in tem_mscz:
            continue
        pdf = caminhos.get(i, PASTA_PDF / f'{i}.pdf')
        if not pdf.exists():
            rel.append({'id': i, 'motivo': 'PDF da partitura não encontrado'})
            continue
        m = motivo_ilegivel(pdf)
        if m:
            rel.append({'id': i, 'motivo': m})
            continue
        try:
            sc, xml = converter(pdf)
            gravar_mxl(xml, Path(a.out) / f'{i}.mxl')
            lidos += 1
            avisos.append(avisos_da_leitura(i, sc))
        except Exception as e:  # noqa: BLE001
            rel.append({'id': i, 'motivo': f'erro ao ler: {type(e).__name__}: {e}'})
            if os.environ.get('PDFXML_DEBUG'):
                traceback.print_exc()
    if not a.todos:
        RELATORIO.parent.mkdir(parents=True, exist_ok=True)
        RELATORIO.write_text(json.dumps(rel, ensure_ascii=False, indent=1), encoding='utf-8')
        AVISOS.write_text(json.dumps(avisos, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'lidos {lidos}, pulados {len(rel)}')
    if a.todos:
        for r in rel[:20]:
            print(r)


if __name__ == '__main__':
    main(sys.argv[1:])
