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
  ["Ficou em 2º lugar e ela em 1ª.", "Ficou em 2º lugar e ela em 1ª."],
  ["Andei 5 km e carreguei 1 kg.", "Andei 5 quilômetros e carreguei 1 quilo."],
  ["Mora na Av. Paulista, nº 1000.", "Mora na avenida Paulista, número 1000."],
  ["Nota 3.5 na prova.", "Nota 3 ponto 5 na prova."],
  ["Use 1/2 xícara de açúcar.", "Use meia xícara de açúcar."],
  ["Falei com José R. Silva.", "Falei com José R Silva."],
  ["Vale até 15/3.", "Vale até 15 de março."],
  // dinheiro
  ["Custa R$ 2,5 milhões.", "Custa 2,5 milhões de reais."],
  ["R$ 1 milhão e R$ 10 mil", "1 milhão de reais e 10 mil reais"],
  ["Paguei US$ 50 e € 30.", "Paguei 50 dólares e 30 euros."],
  ["R$ 3,50/kg e R$ 1.200/mês", "3 reais e 50 centavos por quilo e 1200 reais por mês"],
  // gênero
  ["Comprei 2 maçãs e 22 laranjas.", "Comprei duas maçãs e vinte e duas laranjas."],
  ["2 mil pessoas, 1.200 casas, 200 mulheres", "duas mil pessoas, mil e duzentas casas, duzentas mulheres"],
  ["2 dias, 2 problemas, 200 gramas", "2 dias, 2 problemas, 200 gramas"],
  ["Em 2022 empresas cresceram; são 2.022 empresas.", "Em 2022 empresas cresceram; são duas mil e vinte e duas empresas."],
  ["O grupo 1 ganha 1 hora.", "O grupo 1 ganha uma hora."],
  ["Às 2 da tarde.", "Às duas da tarde."],
  // datas, horas e intervalos
  ["Em 15/3 e 20/4, às 14:30:15.", "Em 15 de março e 20 de abril, às 14 horas, 30 minutos e 15 segundos."],
  ["Em 31/12/99 e 12/2024.", "Em 31 de dezembro de 1999 e dezembro de 2024."],
  ["Das 9h-18h, em 10-20 minutos, de 2010-2015.", "Das 9 horas às 18 horas, em 10 a 20 minutos, de 2010 a 2015."],
  ["Venceu por 2x1 a foto 10x15 em 3x.", "Venceu por 2 a 1 a foto 10 por 15 em 3 vezes."],
  // documentos e telefones
  ["Ligue (21) 99876-5432.", "Ligue 21, 9 9 8 7 6, 5 4 3 2."],
  ["CPF 123.456.789-00, CEP 20040-002.", "CPF 1 2 3, 4 5 6, 7 8 9, 0 0, CEP 2 0 0 4 0, 0 0 2."],
  // unidades e símbolos
  ["50 m², 3 m³, -5 °C, 30ºC, 10mm", "50 metros quadrados, 3 metros cúbicos, menos 5 graus Celsius, 30 graus Celsius, 10 milímetros"],
  ["Troquei 5 lâmpadas, são 3 gênios.", "Troquei 5 lâmpadas, são 3 gênios."],
  ["3/4 de xícara", "3 quartos de xícara"],
  // abreviações
  ["No séc. XIX, D. Pedro II e D. Maria.", "No século XIX, dom Pedro II e dona Maria."],
  ["Art. 5, p. 45, apto. 3, R. das Flores", "artigo 5, página 45, apartamento 3, rua das Flores"],
];

for (const [entrada, esperado] of casos)
  test(`normalizar: ${entrada}`, () => assert.equal(normalizar(entrada), esperado));

test("abreviação não quebra a frase", () => {
  assert.deepEqual(dividirFrases(normalizar("O Dr. Silva chegou. Ele pagou R$ 1.500,00!")),
    ["O doutor Silva chegou.", "Ele pagou 1500 reais!"]);
});

const frasesDe = (texto, esperado) => test(`frases: ${JSON.stringify(texto)}`, () =>
  assert.deepEqual(dividirFrases(normalizar(texto)), esperado));
frasesDe("Versão 2.0.1 em www.gov.br. Baixe!", ["Versão 2 ponto 0 ponto 1 em www.gov.br.", "Baixe!"]);
frasesDe("O Dr. J. R. Silva mora nos EUA.", ["O doutor J R Silva mora nos EUA."]);
frasesDe("Vitamina C. Ela ajuda.", ["Vitamina C.", "Ela ajuda."]);
frasesDe("Pão, leite, etc. Depois saí.", ["Pão, leite, etcétera.", "Depois saí."]);
frasesDe("Fim.Outra. Oi!Tudo bem?", ["Fim.", "Outra.", "Oi!", "Tudo bem?"]);
frasesDe("- item um\n- item dois\n\nFim", ["item um\n", "item dois\n", "Fim"]);
frasesDe("— Olá! — disse ela.", ["Olá!", "disse ela."]);

test("frases e quebras de linha", () => {
  assert.deepEqual(dividirFrases("Oi. Tudo bem?\nSim… e você"), ["Oi.", "Tudo bem?\n", "Sim…", "e você"]);
  assert.deepEqual(dividirFrases("Título\n\n- um\n- dois\n"), ["Título\n", "- um\n", "- dois"]);
});

test("frase longa é quebrada em vírgula", () => {
  const longa = Array.from({ length: 12 }, (_, i) => `parte número ${i} da frase`).join(", ") + ".";
  const partes = dividirFrases(longa, 100);
  assert.ok(partes.length > 1);
  assert.ok(partes.every(p => p.length <= 100));
  assert.equal(partes.join(" "), longa);
});

test("frase longa sem vírgula é cortada em conjunção, sem sobrar pedaço curto", () => {
  const longa = "O relatório que a comissão entregou ontem ao conselho mostra um cenário difícil para as contas do município "
    + "e aponta que a prefeitura precisa rever os contratos de limpeza urbana porque os valores subiram muito acima da inflação do período";
  const partes = dividirFrases(longa, 150);
  assert.ok(partes.length > 1 && partes.every(p => p.length <= 151 && p.length >= 40), JSON.stringify(partes));
  assert.ok(partes.slice(0, -1).every(p => p.endsWith(",")));
  assert.equal(partes.join(" ").replaceAll(",", ""), longa);
});
