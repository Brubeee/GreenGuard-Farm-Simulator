"""Local-only launcher. No network dependencies beyond the loopback address."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os, sys, subprocess, webbrowser

class Local(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.mjs':'text/javascript',
                      '.wasm':'application/wasm', '.glb':'model/gltf-binary'}
    def log_message(self, *args):
        pass
    def end_headers(self):
        self.send_header('Cache-Control','no-cache')
        self.send_header('Cross-Origin-Resource-Policy','same-origin')
        self.send_header('Content-Security-Policy',"default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
        super().end_headers()
    def list_directory(self, path):
        self.send_error(403)

def open_browser(url):
    for root, browser in [('PROGRAMFILES', 'Google/Chrome/Application/chrome.exe'),
                          ('PROGRAMFILES(X86)', 'Microsoft/Edge/Application/msedge.exe')]:
        exe = Path(os.environ.get(root, '')) / browser
        if exe.is_file():
            subprocess.Popen([str(exe),url])
            return
    webbrowser.open(url)

if __name__ == '__main__':
    os.chdir(Path(__file__).resolve().parent / 'web')
    server = ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1]) if len(sys.argv)>1 else 0), Local)
    url = 'http://127.0.0.1:%s/' % server.server_port
    print('GreenGuard  |  '+url+'  |  Close this window to exit.',flush=True)
    if len(sys.argv)==1:
        open_browser(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass

