#!/usr/bin/env python3
"""Serve the trip map on localhost.

Reads OPENROUTESERVICE_API_KEY from the environment when it is set.
Otherwise serves config.local.json if that gitignored file exists.
Does not write the key to disk and does not print it.

    python3 scripts/serve.py
"""

import json
import mimetypes
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
PORT = int(os.environ.get("PORT", "8080"))

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/json", ".json")
mimetypes.add_type("image/png", ".png")
mimetypes.add_type("font/ttf", ".ttf")
mimetypes.add_type("text/css", ".css")


def config_payload():
    env_key = os.environ.get("OPENROUTESERVICE_API_KEY", "").strip()
    if env_key:
        return {"OPENROUTESERVICE_API_KEY": env_key}
    local = ROOT / "config.local.json"
    if local.is_file():
        data = json.loads(local.read_text(encoding="utf-8"))
        key = data.get("OPENROUTESERVICE_API_KEY", "")
        if not isinstance(key, str):
            key = ""
        return {"OPENROUTESERVICE_API_KEY": key.strip()}
    return {"OPENROUTESERVICE_API_KEY": ""}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/config.local.json":
            self.send_json(config_payload())
            return
        enriched = ROOT / "data" / "places-enriched.json"
        if path == "/data/places-enriched.json" and not enriched.is_file():
            # 200 with an empty list so the browser console stays quiet.
            # The app treats an empty list as "fall back to the stand-in".
            self.send_json({"places": []})
            return
        super().do_GET()

    def send_json(self, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)


def main():
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"Astar trip map at http://127.0.0.1:{PORT}")
    if os.environ.get("OPENROUTESERVICE_API_KEY", "").strip():
        print("OPENROUTESERVICE_API_KEY is set for this process. It is not written to disk.")
    else:
        print("OPENROUTESERVICE_API_KEY is not set. Travel times stay off.")
    server.serve_forever()


if __name__ == "__main__":
    main()
