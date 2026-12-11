/* Challenger's guidance computer for a web page: yaAGC (Ron Burkey and others, GPL v2 or later) with nothing round it but
   the keyboard and display. build.sh makes agc.wasm. This file is under the same licence. */
#include <string.h>
#include "agc_engine.h"
__attribute__((import_module("env"), import_name("out"))) extern void js_out (int channel, int value);
#define EXPORT(n) __attribute__((export_name(#n)))
static agc_t S;
static unsigned char Rope[36 * 02000 * 2];
void ChannelOutput (agc_t * State, int Channel, int Value) {
  if (Channel == 7) { State->InputChannel[7] = State->OutputChannel7 = Value & 0160; return; }
  if (Channel == 010) State->OutputChannel10[(Value >> 11) & 017] = Value;
  js_out (Channel, Value);
}
int ChannelInput (agc_t * State) { return 0; }
void ChannelRoutine (agc_t * State) {}
void ShiftToDeda (agc_t * State, int Data) {}
void RequestRadarData (agc_t * State) {}
void BacktraceAdd (agc_t * State, int Cause) {}
EXPORT(rope) unsigned char *rope (void) { return Rope; }
EXPORT(size) int size (void) { return sizeof Rope; }
/* The banks come in the order 2, 3, 0, 1, 4, 5 ... 35. */
EXPORT(init) void init (void) {
  memset (&S, 0, sizeof S);
  const int order[4] = { 2, 3, 0, 1 };
  for (int b = 0; b < 36; b++)
    for (int i = 0; i < 02000; i++) {
      int o = (b * 02000 + i) * 2, raw = Rope[o] * 256 + Rope[o + 1], to = b < 4 ? order[b] : b;
      S.Fixed[to][i] = raw >> 1;
      if (raw & 1) { S.CheckParity = 1; S.Parities[(to * 02000 + i) / 32] |= 1u << (i % 32); }
    }
  S.InputChannel[030] = 037777; S.InputChannel[031] = 077777; S.InputChannel[032] = 077777; S.InputChannel[033] = 077777;
  S.Erasable[0][RegZ] = 04000;
  S.AllowInterrupt = 1;
  S.InterruptRequests[8] = 1;
}
EXPORT(run) void run (int n) { while (n-- > 0) agc_engine (&S); }
EXPORT(key) void key (int code) { S.InputChannel[015] = code; S.InterruptRequests[5] = 1; }
EXPORT(input) void input (int channel, int value) { WriteIO (&S, channel, value); }
EXPORT(peek) int peek (int bank, int at) { return S.Erasable[bank][at]; }
EXPORT(poke) void poke (int bank, int at, int value) { S.Erasable[bank][at] = value; }
