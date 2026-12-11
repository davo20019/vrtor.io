#!/bin/bash
# The rooms' light, and the statue's (about 20 minutes on an M-series Mac).
set -e
cd "$(dirname "$0")"
B="blender -b --factory-startup --python-exit-code 1 --python"
OLD=" starry scream wave cena david "
for n in ${@:-starry scream wave cena david}; do R=rooms2.py; case "$OLD" in *" $n "*) R=rooms.py;; *) case $n in sistine|qin) R=rooms3.py;; esac;; esac; $B $R -- $n > work/bake_$n.log 2>&1; grep '\[room\]' work/bake_$n.log; done
case " ${*:-david} " in *david*) $B david.py -- bake > work/bake_statue.log 2>&1; grep '\[david\]' work/bake_statue.log;; esac
