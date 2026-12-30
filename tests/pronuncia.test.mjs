import { test } from "node:test";
import assert from "node:assert/strict";
import { pronunciar } from "../public/pronuncia.js";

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
  ["Bom…", "Bom."], ["Sei lá...", "Sei lá."],
  ["Título sem ponto\n", "Título sem ponto."],
  ["primeira parte,", "primeira parte,"], ["(entre parênteses.)", "(entre parênteses.)"],
]) test(`pronunciar: ${JSON.stringify(frase)}`, () => assert.equal(pronunciar(frase), esperado));
