// Ponte mínima espeak-ng → JS: texto em IPA, do mesmo jeito que o Piper fonemiza no treino
// (espeakbridge.c + phonemize_espeak.py do piper1-gpl). O resto (NFD, ditongos, ids) fica em public/fonemas.js.
#include <emscripten.h>
#include <espeak-ng/speak_lib.h>
#include <stdlib.h>
#include <string.h>

// Os 20 bits de baixo do terminador: pausa | entonação | tipo (0x40000 = cláusula, 0x80000 = fim de frase).
#define FIM_DE_FRASE 0x80000

static const char *pontuacao(int t) {
  switch (t) {
    case 40 | 0x0000 | 0x80000: return ".";
    case 40 | 0x2000 | 0x80000: return "?";
    case 45 | 0x3000 | 0x80000: return "!";
    case 20 | 0x1000 | 0x40000: return ",";
    case 30 | 0x0000 | 0x40000: return ":";
    case 30 | 0x1000 | 0x40000: return ";";
    default: return "";
  }
}

EMSCRIPTEN_KEEPALIVE int iniciar(const char *voz) {
  if (espeak_Initialize(AUDIO_OUTPUT_SYNCHRONOUS, 0, "/espeak-ng-data", espeakINITIALIZE_DONT_EXIT) < 0) return -1;
  return espeak_SetVoiceByName(voz) == EE_OK ? 0 : -2;
}

// Devolve a IPA de todas as cláusulas; o buffer vale até a próxima chamada. NULL se faltar memória.
EMSCRIPTEN_KEEPALIVE const char *fonemizar(const char *texto) {
  static char *saida = NULL;
  static size_t cabe = 0;
  size_t n = 0;
  const char *p = texto;
  if (!saida && !(saida = malloc(cabe = 4096))) return NULL;
  saida[0] = 0;
  while (p) {
    int t = 0;
    const char *ipa = espeak_TextToPhonemesWithTerminator((const void **)&p, espeakCHARS_UTF8, espeakPHONEMES_IPA, &t);
    t &= 0xFFFFF;
    const char *partes[] = { ipa ? ipa : "", pontuacao(t), (t & FIM_DE_FRASE) ? "" : " " };
    for (int i = 0; i < 3; i++) {
      size_t k = strlen(partes[i]);
      if (n + k + 1 > cabe) {
        char *maior = realloc(saida, cabe = (n + k + 1) * 2);
        if (!maior) return NULL;
        saida = maior;
      }
      memcpy(saida + n, partes[i], k + 1);
      n += k;
    }
  }
  return saida;
}
