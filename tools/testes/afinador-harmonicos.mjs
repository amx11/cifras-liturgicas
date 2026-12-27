// Corda cuja nota principal chega fraca e fora dos harmônicos (medido em violão real no microfone de notebook: no Ré,
// 1º parcial +4 cents e 2º/3º em +12; o afinador de referência marcava +11). Vale o que os harmônicos dizem.
//   node tools/testes/afinador-harmonicos.mjs
import assert from 'node:assert/strict';
import { refinarFundamental, centsEntre } from '../../app/js/afinador-nucleo.js';

const TAXA = 48000, D3 = 146.832;
const soa = parciais => Float32Array.from({ length: 16384 }, (_, i) =>
  parciais.reduce((s, [h, cents, amp]) => s + 0.05 * amp * Math.sin(2 * Math.PI * D3 * h * 2 ** (cents / 1200) * i / TAXA + h), 0));
const medir = parciais => centsEntre(refinarFundamental(soa(parciais), TAXA, D3 * 2 ** (6 / 1200)), D3);
const perto = (v, alvo, tol, caso) => { console.log(caso.padEnd(48), v.toFixed(2)); assert.ok(Math.abs(v - alvo) <= tol, `${caso}: ${v.toFixed(2)} ≠ ${alvo}`); };

perto(medir([[1, 4, 0.4], [2, 12, 1], [3, 12, 0.2]]), 11.8, 1.2, 'fundamental fraca e harmônicos concordando');
perto(medir([[1, 0, 1], [2, 0.4, 0.4], [3, 1, 0.2]]), 0, 0.5, 'corda normal: vale a fundamental');
perto(medir([[1, 0, 1], [2, 10, 0.15], [3, 10, 0.1]]), 0, 1, 'harmônicos fracos não mandam');
perto(medir([[1, 0, 0.3], [2, -8, 1], [3, 9, 0.6]]), 0, 1.5, 'harmônicos discordando entre si: fundamental');
perto(medir([[1, 0, 0.3], [2, 12, 1]]), 12, 1.2, 'fim da nota: só o 2º parcial, bem mais forte');
console.log('ok');
