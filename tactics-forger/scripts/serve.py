#!/usr/bin/env python3
"""Serve the app locally with caching turned off, so edits (icons, styles, data) always show
up on a normal reload. Usage: python3 scripts/serve.py [port]  (default 8077)"""
import http.server
import os
import sys


# Board images and sounds aren't kept here: the site already has them in frontend/public/static/board,
# so /assets/... is served from there.
# /engine/... is the site's Stockfish (frontend/public/static/engine), for the review window.
STATIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "frontend", "public", "static")
SHARED = {"/assets/": os.path.join(STATIC, "board"), "/engine/": os.path.join(STATIC, "engine")}


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        path = path.split("?", 1)[0].split("#", 1)[0]
        for prefix, folder in SHARED.items():
            if path.startswith(prefix):
                parts = [p for p in path[len(prefix):].split("/") if p not in ("", ".", "..")]
                return os.path.join(folder, *parts)
        return super().translate_path(path)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache, must-revalidate")
        # The site sends these too: Stockfish's threads need them, and they block plain images from other sites.
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        super().end_headers()


if __name__ == "__main__":
    os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8077
    http.server.ThreadingHTTPServer(("", port), NoCacheHandler).serve_forever()
