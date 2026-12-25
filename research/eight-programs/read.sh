#!/bin/bash
# read.sh <folder>: says how close our description of each cover is to what the program drew, then reads every picture. The answers are not there yet.
set -e; cd "$(dirname "$0")"; test ! -e "$1/answers.json"; python3 -m venv .venv; .venv/bin/pip install -q numpy pillow; export OMP_NUM_THREADS=1
.venv/bin/python check.py "$1"
ls "$1/out" | xargs -P 4 -I{} sh -c 'c={}; [ $c = flameshot_pixelate ] && c=flameshot_old; .venv/bin/python read_back.py "$1" $c {}' - "$1"
