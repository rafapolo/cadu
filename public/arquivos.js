// Arquivos que o worker baixa no início, com o tamanho real (descomprimido) de cada um.
// O tamanho fica aqui, e não vem do content-length, porque o GitHub Pages serve com gzip: o
// content-length é o do arquivo comprimido e o % passava de 100 na metade do download.
// tests/arquivos.test.mjs confere que estes tamanhos batem com os arquivos de public/.
export const ARQUIVOS = [
  { caminho: "models/cadu.json", rotulo: "config", bytes: 6256 },
  { caminho: "vendor/piper/piper_phonemize.wasm", rotulo: "fonemizador", bytes: 635212 },
  { caminho: "vendor/piper/piper_phonemize_ptbr.data", rotulo: "dicionário", bytes: 737176 },
  { caminho: "vendor/ort-cadu/ort-wasm-simd-threaded.wasm", rotulo: "runtime", bytes: 8242908 },
  { caminho: "models/cadu-int8.onnx", rotulo: "modelo", bytes: 18830926 },
];
export const TOTAL = ARQUIVOS.reduce((s, a) => s + a.bytes, 0);
