#!/bin/bash
# run.sh <folder>: fetches the released source of the four programs, builds the parts that hide an area, and covers the pictures
set -e; here=$(cd "$(dirname "$0")"; pwd); folder=$(cd "$1"; pwd); w=$(mktemp -d); mkdir $w/src; cd $w/src
get() { curl -sfL --retry 3 -O "https://raw.githubusercontent.com/$1"; }
get ksnip/kImageAnnotator/v0.7.2/src/annotations/items/AnnotationPixelate.cpp
get ksnip/kImageAnnotator/v0.7.2/src/annotations/misc/ImageBlurrer.cpp; get ksnip/kImageAnnotator/v0.7.2/src/annotations/misc/ImageBlurrer.h
for f in stackblur.cpp stackblur.h traits.cpp; do get KDE/kquickimageeditor/v0.7.0.1/src/annotations/$f; done
get flameshot-org/flameshot/v15.0.0/src/tools/pixelate/pixelatetool.cpp
get jtheoof/swappy/v1.8.0/src/render.c; get jtheoof/swappy/v1.8.0/src/algebra.c; get jtheoof/swappy/v1.8.0/include/algebra.h
python3 $here/extract.py $w/src $w/parts
cmake -S $here -B $w/build -DSRC=$w/src -DPARTS=$w/parts > $w/log || { cat $w/log; exit 1; }
cmake --build $w/build -j4; $w/build/cover $folder
