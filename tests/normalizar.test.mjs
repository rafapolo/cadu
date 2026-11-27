import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizar, dividirFrases } from "../public/normalizar.js";

const casos = [
  ["Custa R$ 3,50 hoje.", "Custa 3 reais e 50 centavos hoje."],
  ["Só R$ 1,00.", "Só 1 real."],
  ["Paguei R$ 1.500,00 no total.", "Paguei 1500 reais no total."],
  ["Troco de R$ 0,25.", "Troco de 25 centavos."],
  ["Chego às 14h.", "Chego às 14 horas."],
  ["A reunião é às 14h30.", "A reunião é às 14 horas e 30."],
  ["Começa 9:05 em ponto.", "Começa 9 horas e 5 em ponto."],
  ["O Dr. Silva chegou.", "O doutor Silva chegou."],
  ["A Sra. Lima e o Sr. Souza.", "A senhora Lima e o senhor Souza."],
  ["Nasceu em 25/12/2026.", "Nasceu em 25 de dezembro de 2026."],
  ["Dia 1/5 é feriado.", "Dia primeiro de maio é feriado."],
  ["Subiu 10% no mês.", "Subiu 10 por cento no mês."],
  ["Ficou em 2º lugar e ela em 1ª.", "Ficou em segundo lugar e ela em primeira."],
  ["Andei 5 km e carreguei 1 kg.", "Andei 5 quilômetros e carreguei 1 quilo."],
  ["Mora na Av. Paulista, nº 1000.", "Mora na avenida Paulista, número 1000."],
  ["Nota 3.5 na prova.", "Nota 3.5 na prova."],
  ["Use 1/2 xícara de açúcar.", "Use 1/2 xícara de açúcar."],
  ["Falei com José R. Silva.", "Falei com José R. Silva."],
  ["Vale até 15/3.", "Vale até 15 de março."],
];

for (const [entrada, esperado] of casos)
  test(`normalizar: ${entrada}`, () => assert.equal(normalizar(entrada), esperado));

test("abreviação não quebra a frase", () => {
  assert.deepEqual(dividirFrases(normalizar("O Dr. Silva chegou. Ele pagou R$ 1.500,00!")),
    ["O doutor Silva chegou.", "Ele pagou 1500 reais!"]);
});

test("frases e quebras de linha", () => {
  assert.deepEqual(dividirFrases("Oi. Tudo bem?\nSim… e você"), ["Oi.", "Tudo bem?", "Sim…", "e você"]);
});

test("frase longa é quebrada em vírgula", () => {
  const longa = Array.from({ length: 12 }, (_, i) => `parte número ${i} da frase`).join(", ") + ".";
  const partes = dividirFrases(longa, 100);
  assert.ok(partes.length > 1);
  assert.ok(partes.every(p => p.length <= 100));
  assert.equal(partes.join(" "), longa);
});
