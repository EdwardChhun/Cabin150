"""Cabin 150 • Python 3.8+ • no third-party packages"""
import json, subprocess, sys, threading, webbrowser, os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

root=Path(__file__).resolve().parent
bank=json.loads((root/'bank.json').read_text(encoding='utf8'))
for q in bank:
    q['count']=len(q['tests'])
    q['tests']=q['tests'][:2]
assets={'/':'index.html','/editor.js':'editor.js','/editor.css':'editor.css','/app.js':'app.js','/style.css':'style.css'}
types={'html':'text/html','css':'text/css','js':'text/javascript'}
lock=threading.Lock()

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def reply(self,data,mime='application/json'):
        if not isinstance(data,bytes):data=json.dumps(data).encode()
        self.send_response(200)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        if self.headers.get('Host')!=host:return self.send_error(403)
        if self.path=='/bank':return self.reply(bank)
        if self.path not in assets:return self.send_error(404)
        name=assets[self.path]
        self.reply((root/name).read_bytes(),types[name.split('.')[-1]])
    def do_POST(self):
        if (self.path!='/run' or self.headers.get('Host')!=host or self.headers.get('Origin')!=url
            or self.headers.get('Content-Type')!='application/json' or self.headers.get('X-Cabin')!='practice'):
            return self.send_error(403)
        size=int(self.headers.get('Content-Length',0))
        if not 0<size<=300000:return self.send_error(413)
        payload=self.rfile.read(size)
        if not lock.acquire(False):return self.reply(dict(error='Runner busy. Try again shortly.'))
        try:
            result=subprocess.run([sys.executable,'-I','-X','utf8',str(root/'judge.py')],
                                  input=payload,capture_output=True,cwd=str(root),timeout=5)
            self.reply(json.loads(result.stdout))
        except subprocess.TimeoutExpired:self.reply(dict(error='Time limit exceeded (5 seconds). Check loop boundaries and recursion.'))
        except Exception:self.reply(dict(error='Python stopped unexpectedly. Check for an exit, excessive output or memory use.'))
        finally:lock.release()

if __name__=='__main__':
    host='127.0.0.1:8765'
    url='http://'+host
    try:server=ThreadingHTTPServer(('127.0.0.1',8765),Handler)
    except OSError:
        sys.exit('Port 8765 is in use. If Cabin is already open, visit '+url+' or close the other server.')
    print('Cabin 150 is ready at '+url+'   •   Stop with Control-C')
    if '--no-browser' not in sys.argv:webbrowser.open(url)
    try:server.serve_forever()
    except KeyboardInterrupt:server.server_close()
