// As sugestões da Arquidiocese que vão junto com o app têm que alcançar pelo menos as próximas 3 semanas.
// Uso: node tools/testes/repertorios-em-dia.mjs
import { readFileSync } from 'node:fs';

const { repertorios } = JSON.parse(readFileSync(new URL('../../app/data/repertorios.json', import.meta.url), 'utf8'));
const ultima = repertorios.map(r => r.data).filter(Boolean).sort().at(-1);
const minima = new Date(Date.now() + 21 * 864e5).toISOString().slice(0, 10);

if (!ultima || ultima < minima) {
  console.error(`Sugestões de repertório velhas: vão só até ${ultima}. Rode node tools/importar-repertorios.mjs`);
  process.exit(1);
}
console.log(`Sugestões de repertório em dia: até ${ultima}`);
