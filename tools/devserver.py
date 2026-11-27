"""Serves the editor folder on http://127.0.0.1:8765 with caching disabled (for development)."""
import http.server, functools, os, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'editor')


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    handler = functools.partial(NoCache, directory=ROOT)
    http.server.ThreadingHTTPServer(('127.0.0.1', port), handler).serve_forever()
