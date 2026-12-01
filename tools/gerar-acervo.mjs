// Gera app/data/acervo.json: a lista de todos os arquivos do app (caminho, tamanho, hash) que o botão
// "Baixar acervo para usar sem internet" (app/js/acervo-offline.js) guarda no aparelho. O hash diz ao app
// quais arquivos mudaram desde o último download, para baixar só esses.
// Rodar antes de publicar sempre que mudar algum arquivo do app: node tools/gerar-acervo.mjs
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const APP = fileURLToPath(new URL('../app/', import.meta.url));
const FORA = new Set(['sw.js', 'data/acervo.json']);   // o service worker se atualiza sozinho; a lista não lista a si mesma
const arquivos = [];
let bytes = 0;
(function andar(dir) {
  for (const nome of readdirSync(APP + dir).sort()) {
    const rel = dir + nome;
    if (nome.startsWith('.')) continue;
    if (statSync(APP + rel).isDirectory()) { andar(rel + '/'); continue; }
    if (FORA.has(rel)) continue;
    const conteudo = readFileSync(APP + rel);
    arquivos.push([rel, conteudo.length, createHash('sha1').update(conteudo).digest('hex').slice(0, 10)]);
    bytes += conteudo.length;
  }
})('');
writeFileSync(APP + 'data/acervo.json', JSON.stringify({ gerado: new Date().toISOString(), bytes, arquivos }));
console.log(`${arquivos.length} arquivos · ${(bytes / 1048576).toFixed(1)} MB → app/data/acervo.json`);
