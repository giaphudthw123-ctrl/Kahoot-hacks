"""Temporary owner-only Cloud preview download endpoint; serve an explicit allowlist."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
import html
import shutil

ROOT = Path(__file__).resolve().parents[1]
FILES = {
    'Kahoot-Assistant-0.1.0-Windows-x64.zip': ROOT / 'release/Kahoot-Assistant-0.1.0-Windows-x64.zip',
    'Kahoot-Assistant-Extension.zip': ROOT / 'release/Kahoot-Assistant-Extension.zip',
    'Kahoot-Assistant-Source.zip': ROOT / 'release/Kahoot-Assistant-Source.zip',
    'SHA256SUMS.txt': ROOT / 'release/SHA256SUMS.txt',
    'HUONG-DAN.md': ROOT / 'USER_GUIDE.md',
}

class Handler(BaseHTTPRequestHandler):
    def do_HEAD(self):
        self.serve(False)

    def do_GET(self):
        self.serve(True)

    def serve(self, body):
        route = unquote(urlsplit(self.path).path)
        if route == '/':
            links = ''.join(f'<li><a href="/{html.escape(name)}" download>{html.escape(name)}</a></li>' for name in FILES)
            data = ('<!doctype html><meta charset="utf-8"><title>Tải Kahoot Assistant</title>'
                    '<h1>Tải bản thử nghiệm Kahoot Assistant</h1>'
                    '<p>Gói Windows đã bao gồm extension. Giải nén toàn bộ rồi đọc HUONG-DAN.md.</p>'
                    '<p>Chưa nghiệm thu trên Windows/Brave/Kahoot thật.</p><ul>' + links + '</ul>').encode()
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(data)))
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('Content-Security-Policy', "default-src 'none'; base-uri 'none'; frame-ancestors 'self'")
            self.end_headers()
            if body:
                self.wfile.write(data)
            return
        name = route[1:]
        file = FILES.get(name)
        if file is None or not file.is_file():
            self.send_error(404)
            return
        with file.open('rb') as stream:
            self.send_response(200)
            self.send_header('Content-Type', 'application/zip' if name.endswith('.zip') else 'text/plain; charset=utf-8')
            self.send_header('Content-Disposition', f'attachment; filename="{name}"')
            self.send_header('Content-Length', str(file.stat().st_size))
            self.send_header('Cache-Control', 'private, no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.end_headers()
            if body:
                try:
                    shutil.copyfileobj(stream, self.wfile)
                except (BrokenPipeError, ConnectionResetError):
                    pass

if __name__ == '__main__':
    ThreadingHTTPServer(('0.0.0.0', 3000), Handler).serve_forever()
