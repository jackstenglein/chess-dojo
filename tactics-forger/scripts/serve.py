#!/usr/bin/env python3
"""Serve the app locally with caching turned off, so edits (icons, styles, data) always show
up on a normal reload. Usage: python3 scripts/serve.py [port]  (default 8077)"""
import http.server
import os
import sys


# Board images and sounds aren't kept here: the site already has them in frontend/public/static/board,
# so /assets/... is served from there.
BOARD = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "frontend", "public", "static", "board")


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        path = path.split("?", 1)[0].split("#", 1)[0]
        if path.startswith("/assets/"):
            parts = [p for p in path[len("/assets/"):].split("/") if p not in ("", ".", "..")]
            return os.path.join(BOARD, *parts)
        return super().translate_path(path)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache, must-revalidate")
        super().end_headers()


if __name__ == "__main__":
    os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8077
    http.server.ThreadingHTTPServer(("", port), NoCacheHandler).serve_forever()
