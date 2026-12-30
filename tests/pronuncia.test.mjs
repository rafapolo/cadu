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
  ["Bom…", "Bom."], ["Sei lá...", "Sei lá."],
  ["Título sem ponto\n", "Título sem ponto."],
  ["primeira parte,", "primeira parte,"], ["(entre parênteses.)", "(entre parênteses.)"],
]) test(`pronunciar: ${JSON.stringify(frase)}`, () => assert.equal(pronunciar(frase), esperado));
