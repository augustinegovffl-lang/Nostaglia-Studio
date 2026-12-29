"""Offline visual review board. Python 3.9+, ffmpeg and ffprobe on PATH."""
import argparse, base64, html, json, math, pathlib, subprocess, tempfile

def run(*args):
    return subprocess.check_output(args,timeout=180)

def build(path,interval):
    p=str(path.resolve())
    meta=json.loads(run("ffprobe","-v","error","-show_streams","-show_format","-of","json",p))
    video=next(s for s in meta["streams"] if s["codec_type"]=="video")
    duration=float(meta["format"]["duration"])
    if not 0<duration<=600: raise ValueError("Expected a clip up to ten minutes")
    step=max(interval,math.ceil(duration/90))
    audio=any(s["codec_type"]=="audio" for s in meta["streams"])
    name=html.escape(path.name,quote=True)
    title=f'{duration:.1f}s · {video["width"]} × {video["height"]} · {"Audio track present" if audio else "No audio track"} · Every {step}s'
    result=f'<section><h2>{name}</h2><p>{title}</p><div class="grid">'
    with tempfile.TemporaryDirectory() as tmp:
        run("ffmpeg","-nostdin","-loglevel","error","-i",p,"-map","0:v:0","-vf",
            f"fps=1/{step}:round=up,scale=216:-2","-frames:v","90","-q:v","4",tmp+"/%04d.jpg")
        frames=sorted(pathlib.Path(tmp).glob("*.jpg"))
        if not frames: raise ValueError("No frames found")
        for i,f in enumerate(frames):
            data=base64.b64encode(f.read_bytes()).decode()
            t=i*step
            result+=f'<article><img alt="Sample near {t}s" src="data:image/jpeg;base64,{data}"><b>~{t//60:02}:{t%60:02}</b><select aria-label="Decision"><option>Review</option><option>Keep</option><option>Fix identity</option><option>Fix props</option><option>Fix action</option><option>Fix framing</option><option>Fix caption</option><option>Fix audio</option><option>Cut</option></select><textarea aria-label="Notes" placeholder="What should change?"></textarea></article>'
    return result+"</div></section>"

HEAD="""<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Nostalgia Studio | Review</title>
<style>
*{box-sizing:border-box}body{font:16px system-ui;background:#10171c;color:#f4f3ed;margin:0 auto;padding:3vw;max-width:1340px}header{position:sticky;top:0;display:flex;align-items:center;justify-content:space-between;background:#10171cf7;padding:12px 0;gap:10px}strong,b{color:#82e0bf;letter-spacing:.08em}h1{font-size:clamp(28px,5vw,50px);margin:20px 0 5px}h2{overflow-wrap:anywhere;font-size:20px;margin:38px 0 0}p{color:#bcc8cc;max-width:720px;line-height:1.55}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}article{background:#212c34;padding:8px;border-radius:12px;border:2px solid transparent}article[data-flag=fix]{border-color:#ff9266}article[data-flag=keep]{border-color:#82e0bf}img,textarea,select{display:block;width:100%;border-radius:6px;margin:0 0 8px}select,textarea{margin:8px 0;background:#121b20;color:white;border:1px solid #46535b;padding:7px;font:14px system-ui}button{background:#82e0bf;padding:12px;border:0;border-radius:9px;font-weight:bold;cursor:pointer}textarea{resize:vertical}small{color:#ccd6d8}
</style><header><strong>NOSTALGIA / STUDIO</strong><small id=count></small><button onclick="save()">Export notes</button></header>
<h1>Review the rough cut</h1><p>Follow one thing at a time. Who is in the scene? Where is the prop? What changed since the last shot? Mark any frame and export your notes before closing. Timestamps are approximate. Watch the original for motion and audio.</p>"""
TAIL="""<script>
const cards=[...document.querySelectorAll('article')];
function update(){let n=0; for(const c of cards){const s=c.querySelector('select').selectedIndex;c.dataset.flag=s>1?'fix':s?'keep':'';if(s)n++}document.querySelector('#count').textContent=n+' / '+cards.length+' marked'}
document.addEventListener('change',update);update();
function save(){let lines=['Nostalgia Studio review. Preserve approved shots. Investigate flagged moments before rendering.'];
for(const c of cards){const s=c.querySelector('select'),note=c.querySelector('textarea').value.trim();if(s.selectedIndex||note)lines.push([c.closest('section').querySelector('h2').textContent,c.querySelector('b').textContent,s.value,note].join(' | '))}
if(lines.length===1)return alert('Mark a frame or add a note first.');
const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lines.join('\\n')],{type:'text/plain'}));a.download='review-notes.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
</script></html>"""
if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("clips",type=pathlib.Path,nargs="+")
    parser.add_argument("--every",type=int,default=2,choices=range(1,11))
    parser.add_argument("--out",default="review.html")
    args=parser.parse_args()
    page=HEAD+"".join(build(p,args.every) for p in args.clips)+TAIL
    with open(args.out,"x",encoding="utf8") as f:f.write(page)
