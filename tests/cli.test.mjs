// Roda o CLI de verdade (modelo int8 + onnxruntime-node). ~1 s por chamada.
import { describe, test as um } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const cli = new URL("../bin/cadu.mjs", import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), "cadu-teste-"));
process.on("exit", () => rmSync(dir, { recursive: true, force: true }));

const rodar = (args, input = "") => new Promise((ok, erro) => {
  const p = spawn(process.execPath, [cli, ...args]), stderr = [];
  p.stderr.on("data", d => stderr.push(d));
  p.on("error", erro).on("close", status => ok({ status, stderr: Buffer.concat(stderr) }));
  p.stdin.on("error", () => {}).end(input); // com o texto nos argumentos ele sai sem ler a entrada
});
const casos = [], test = (nome, f) => casos.push([nome, f]);

// Duração de um MP3 CBR: (bytes de áudio * 8) / bitrate. Suficiente para comparar velocidades.
function mp3(caminho) {
  const b = readFileSync(caminho);
  assert.ok(b.length > 1000, "mp3 vazio");
  assert.equal(b[0], 0xff, "começa com sync de frame MPEG");
  assert.equal(b[1] & 0xe0, 0xe0);
  return b.length;
}

const FRASE = "O Dr. Silva chegou às 14h30. Custa R$ 3,50!";

test("grava MP3 válido", async () => {
  const saida = join(dir, "a.mp3");
  const r = await rodar(["-o", saida, FRASE]);
  assert.equal(r.status, 0, r.stderr.toString());
  mp3(saida);
});

test("velocidade maior gera áudio mais curto", async () => {
  const lento = join(dir, "lento.mp3"), rapido = join(dir, "rapido.mp3");
  assert.equal((await rodar(["-v", "0.8", "-o", lento, FRASE])).status, 0);
  assert.equal((await rodar(["-v", "1.5", "-o", rapido, FRASE])).status, 0);
  assert.ok(mp3(rapido) < mp3(lento) * 0.75, "1.5× deveria ser bem mais curto que 0.8×");
});

test("bitrate menor gera arquivo menor", async () => {
  const alto = join(dir, "alto.mp3"), baixo = join(dir, "baixo.mp3");
  assert.equal((await rodar(["-b", "64", "-o", alto, "Oi, tudo bem?"])).status, 0);
  assert.equal((await rodar(["-b", "32", "-o", baixo, "Oi, tudo bem?"])).status, 0);
  assert.ok(mp3(baixo) < mp3(alto) * 0.7);
});

test("lê o texto da entrada padrão", async () => {
  const saida = join(dir, "stdin.mp3");
  const r = await rodar(["-o", saida], "Lido da entrada padrão.");
  assert.equal(r.status, 0, r.stderr.toString());
  mp3(saida);
});

test("rejeita texto vazio e velocidade inválida", async () => {
  const vazio = await rodar(["-o", join(dir, "x.mp3")], "   ");
  assert.equal(vazio.status, 1);
  assert.match(vazio.stderr.toString(), /texto vazio/);
  const vel = await rodar(["-v", "9", "oi"]);
  assert.equal(vel.status, 1);
  assert.match(vel.stderr.toString(), /velocidade inválida/);
});

// cada um é um processo de ~1 s: três por vez, para não disputar CPU a ponto de demorar mais
describe("cli", { concurrency: 3 }, () => { for (const [nome, f] of casos) um(nome, f); });
