#!/bin/bash
# run.sh <folder>: fetches macshot's released source, builds the two methods that hide an area, and covers the pictures
set -e; here=$(cd "$(dirname "$0")"; pwd); w=$(mktemp -d); curl -sfL --retry 3 -o $w/Annotation.swift https://raw.githubusercontent.com/sw33tLie/macshot/v4.4.0/macshot/Model/Annotation.swift
python3 $here/extract.py $w/Annotation.swift $w/macshot.swift; swiftc -O -o $w/cover $here/main.swift $w/macshot.swift; $w/cover "$1"
