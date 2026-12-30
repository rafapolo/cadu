import { test } from "node:test";
import assert from "node:assert/strict";
import { pronunciar, trocasDe } from "../public/pronuncia.js";

for (const [frase, esperado] of [
  ["A sede da empresa fica em Niterói.", "A séde da empresa fica em Niterói."],
  ["Ele trabalha na sede.", "Ele trabalha na séde."],
  ["A nova sede social.", "A nova séde social."],
  ["Estou com sede.", "Estou com sede."],
  ["Morreu de sede na estrada.", "Morreu de sede na estrada."],
  ["A sede de vingança.", "A sede de vingança."],
  ["Água mata a sede.", "Água mata a sede."],
  ["A meta é vender mais.", "A méta é vender mais."],
  ["Não se meta nisso.", "Não se meta nisso."],
  ["Duas colheres de sopa.", "Duas colhéres de sopa."],
  ["Colher de chá.", "colhér de chá."],
  ["Vou colher flores.", "Vou colher flores."],
  ["De que forma?", "De que forma?"],
  ["Meu iPhone e dois iPads.", "Meu aifône e dois aipéds."],
  ["A metade da metalúrgica.", "A metade da metalúrgica."],
  ["Olho d'Água das Flores.", "ôlho d'Água das Flores."], ["O IPEA e a UERJ.", "O ipéa e a uérji."],
  ["Voce vem? Vocês não.", "você vem? Vocês não."],
  // substantivo (ô, ê) sem artigo × verbo (ó, é)
  ["Macarrão com molho.", "Macarrão com môlho."], ["Eu molho a planta.", "Eu molho a planta."],
  ["Conserto de celular", "consêrto de celular."], ["Conserto celulares.", "Conserto celulares."],
  ["Eu choro de raiva.", "Eu choro de raiva."], ["Choro", "chôro."], ["O molho.", "O molho."],
  ["Sob controle.", "Sob contrôle."], ["Controle a raiva.", "Controle a raiva."],
  ["Foram para a escola.", "Foram pára a escola."], ["Vou para casa, para onde?", "Vou para casa, para onde?"], ["O Paraná, parabéns.", "O Paraná, parabéns."],
  ["Distinguir, distingue, extinguiu.", "Distinghir, distinghe, extinghiu."], ["Distinguo o extinto.", "Distinguo o extinto."],
  ["O líquido e a liquidação.", "O líkido e a likidação."],
  ["Bilíngues e pinguins.", "Bilíngwes e pingwins."], ["Os esposos.", "Os espôsos."],
  ["Habitat, tablets e spoilers.", "ábitat, téblets e spóilers."],
  ["Apto, aptas, inapto, optar.", "ápito, ápitas, inapto, optar."], ["Meu irmãozinho quer milk-shake.", "Meu irmão zinho quer milque chêique."],
  ["vc vem hj? blz, tb vou.", "você vem hoje? beleza, também vou."], ["Tem 2 TB em MT.", "Tem 2 TB em MT."],
  ["kkkkk que bom rsrs", "rá rá rá que bom risos."], ["Porto Alegre, RS.", "Porto Alegre, RS."], ["Medido em mm.", "Medido em mm."], ["Hmm, shh.", "hum, xiu."],
  ["Dexter e Noah.", "déxter e nôa."], ["O Jeanne.", "O Jeanne."],
  ["A terra seca.", "A terra sêca."], ["Ela seca o cabelo.", "Ela seca o cabelo."], ["Seca a louça.", "Seca a louça."],
  ["O fecho da bolsa.", "O fêcho da bolsa."], ["Eu fecho a porta.", "Eu fecho a porta."], ["Ninguem viu alguem.", "ninguém viu alguém."],
  // siglas do rodado: só na grafia da sigla
  ["O MCMV e o IGP-M.", "O minha casa minha vida e o i gê pê êmi."], ["As UFs e os CNPJs.", "As u éfis e os cê êni pê jótas."],
  ["O INEP e o Ideb.", "O inépi e o idébi."], ["SIH-SUS, PNAD.", "éssi i agá sus, penádi."], ["O tic nervoso, a sia.", "O tic nervoso, a sia."],
  ["As ONGs do MapBiomas.", "As ôngues do mápi biômas."], ["Os MEIs do IBGE.", "Os MEIs do IBGE."], ["Dom Pedro II, século XIX.", "Dom Pedro II, século XIX."],
  ["Houve conluio.", "Houve con luio."], ["Um Raio-X e o século X.", "Um raio xis e o século X."], ["Cumpriu metas.", "Cumpriu métas."], ["Cidades-sede.", "Cidades-séde."], ["Não se apega ao apego.", "Não se apega ao apêgo."],
  ["Bom…", "Bom."], ["Sei lá...", "Sei lá."],
  ["Título sem ponto\n", "Título sem ponto."],
  ["primeira parte,", "primeira parte,"], ["(entre parênteses.)", "(entre parênteses.)"],
]) test(`pronunciar: ${JSON.stringify(frase)}`, () => assert.equal(pronunciar(frase), esperado));

test("dicionário do projeto vale antes das regras, por palavra inteira e com a expressão longa primeiro", () => {
  const extras = trocasDe({ "Rodado": "rodádo", "tablet": "tabléte", "João": "juão", "São João": "sanjuão", "C++": "cê mais mais" });
  assert.equal(pronunciar("O rodado, os rodados e o tablet.", extras), "O rodádo, os rodados e o tabléte.");
  assert.equal(pronunciar("São João e João.", extras), "sanjuão e juão.");
  assert.equal(pronunciar("Escrevo C++ aqui.", extras), "Escrevo cê mais mais aqui.");
});
