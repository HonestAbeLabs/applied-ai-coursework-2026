"""Local image-in/category-out application. Start: python src/app.py"""
import argparse, io, json, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from PIL import Image, UnidentifiedImageError
from infer import WasteClassifier
HTML=r'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Waste Classification Recycling Helper</title>
<style>body{font:18px system-ui;max-width:900px;margin:50px auto;padding:24px;color:#133e36;background:#f5f8f4}h1{font-size:40px;line-height:1.1}button{background:#146b51;color:white;padding:14px 22px;border:0;border-radius:6px;font:inherit;cursor:pointer}input{font:inherit;margin:20px 0}img{max-width:100%;max-height:350px}#result{font-size:24px;white-space:pre-line}small{color:#455952}section{background:white;padding:25px;margin-top:25px;border-radius:8px}button:disabled{opacity:.5}</style>
<h1>Waste Classification<br>Recycling Helper</h1><p>Choose one clear photo of a single waste item.</p><input id="file" type="file" accept="image/jpeg,image/png,image/webp"><br><button id="go">Classify image</button>
<section><img id="preview" alt="Selected waste item" hidden><div id="result" role="status">Your category will appear here.</div></section><p>Categories: cardboard, glass, metal, paper, plastic, trash.</p><small>This classroom prototype estimates a material category. Confirm local disposal rules. Model scores are uncalibrated and can be confidently wrong. Photos stay in this local application.</small>
<script>const f=document.getElementById('file'),r=document.getElementById('result'),b=document.getElementById('go'),p=document.getElementById('preview');let oldURL;
b.onclick=async()=>{const file=f.files[0];if(!file){r.textContent='Choose an image first.';return;}if(oldURL)URL.revokeObjectURL(oldURL);oldURL=URL.createObjectURL(file);p.src=oldURL;p.hidden=false;b.disabled=true;r.textContent='Classifying…';try{const res=await fetch('/predict',{method:'POST',headers:{'Content-Type':file.type},body:file});const x=await res.json();if(!res.ok)throw Error(x.error);r.textContent=x.category.toUpperCase()+'\nModel score: '+(100*x.model_score).toFixed(1)+'%\n'+x.top_three.map(a=>a.category+': '+(100*a.score).toFixed(1)+'%').join(' / ')+'\n'+x.elapsed_ms.toFixed(1)+' ms'+(x.review_suggested?'\nLow score: compare the alternatives and retake the photo.':'');}catch(e){r.textContent=e.message;}finally{b.disabled=false;}};</script></html>'''

def create_server(port=8138):
    model=WasteClassifier(); lock=threading.Lock()
    class Handler(BaseHTTPRequestHandler):
        def reply(self,status,payload,kind='application/json'):
            raw=payload.encode() if isinstance(payload,str) else json.dumps(payload).encode()
            self.send_response(status);self.send_header('Content-Type',kind+'; charset=utf-8');self.send_header('Content-Length',str(len(raw)));self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(raw)
        def do_GET(self):
            if self.path=='/': self.reply(200,HTML,'text/html')
            elif self.path=='/health':self.reply(200,{'status':'ready','classes':model.classes})
            else:self.reply(404,{'error':'Not found'})
        def do_POST(self):
            if self.path!='/predict':self.reply(404,{'error':'Not found'});return
            try: size=int(self.headers.get('Content-Length','0'))
            except ValueError:self.reply(400,{'error':'Invalid content length'});return
            if not 0<size<=10*1024*1024:self.reply(413,{'error':'Choose an image smaller than 10 MB.'});return
            try:
                raw=self.rfile.read(size)
                with lock: result=model.predict(io.BytesIO(raw))
                self.reply(200,result)
            except (OSError,ValueError,Image.DecompressionBombError) as e:self.reply(400,{'error':'Cannot decode this image. Choose a valid JPEG, PNG or WebP.'})
    return ThreadingHTTPServer(('127.0.0.1',port),Handler)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--port',type=int,default=8138);args=parser.parse_args()
    server=create_server(args.port);print(f'Open http://127.0.0.1:{args.port}',flush=True)
    try: server.serve_forever()
    except KeyboardInterrupt: pass
    finally:server.server_close()
