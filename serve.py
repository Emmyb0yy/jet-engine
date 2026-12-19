# Tiny static server: python3 serve.py [port]
import http.server, socketserver, sys, os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript'}
with socketserver.TCPServer(('', port), H) as s:
    print(f'http://localhost:{port}')
    s.serve_forever()
