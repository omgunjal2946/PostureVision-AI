"""Local-only server with explicit JavaScript / WebAssembly MIME types."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from functools import partial
import sys

class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.mjs': 'text/javascript',
                      '.wasm': 'application/wasm', '.task': 'application/octet-stream'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv)>1 else 8000
    with ThreadingHTTPServer(('127.0.0.1', port), partial(Handler, directory=str(Path(__file__).resolve().parent))) as server:
        print(f'PostureVision: http://127.0.0.1:{port}', flush=True)
        print('Press Ctrl+C to stop the server.', flush=True)
        try: server.serve_forever()
        except KeyboardInterrupt: pass
