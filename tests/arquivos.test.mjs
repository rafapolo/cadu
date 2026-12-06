import { test } from "node:test";
import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { ARQUIVOS, TOTAL } from "../public/arquivos.js";

test("tamanhos do manifesto batem com os arquivos de public/ (senão o % de carregamento erra)", () => {
  for (const { caminho, bytes } of ARQUIVOS)
    assert.equal(statSync(new URL(`../public/${caminho}`, import.meta.url)).size, bytes, caminho);
  assert.equal(TOTAL, ARQUIVOS.reduce((s, a) => s + a.bytes, 0));
});
