#!/bin/sh
cd "$(dirname "$0")"
(sleep 1; open "http://localhost:8077") &
python3 scripts/serve.py 8077
