#!/bin/sh
# Builds Challenger's computer for the page. Needs zig. ROPE: Luminary210.bin, the flight program of Apollo 15 to 17's
# lunar modules (public domain; assembled by the Virtual AGC project, https://www.ibiblio.org/apollo).
#     sh build.sh ROPE ../../../apps/taurus/public/agc
set -e
cd "$(dirname "$0")"
zig cc -target wasm32-wasi -mexec-model=reactor -O2 -s -w -fno-sanitize=all -o "$2/agc.wasm" agc_web.c agc_engine.c
cp "$1" "$2/luminary210.bin"
cp COPYING.txt "$2/COPYING.txt"
ls -l "$2"
