from pathlib import Path
import subprocess,os,json,hashlib
base=Path(__file__).resolve().parent.parent
os.chdir(base)
f=Path('firmware')
r=(f/'GreenGuardRover/GreenGuardRover.ino').read_text()
p=(f/'GreenGuardPath/GreenGuardPath.ino').read_text()
h=(f/'GreenGuardRover/guidance_wire.h').read_text()
assert h==(f/'GreenGuardPath/guidance_wire.h').read_text()
def subset(source,begin,end):return source[source.index(begin):source.index(end)]
ref=subset(p,'static VisionSummary inspectFrame','void setup()').replace('inspectFrame','referenceFrame')
def inject(source,numbers,extra):
 out=[]
 for i,v in enumerate(source.splitlines(),1):
  if i not in numbers:continue
  if v.startswith('#include'):continue
  out.append(extra.get(i,'')+v)
 return '\n'.join(out)+'\n'
def line(src,token):return next(i for i,v in enumerate(src.splitlines(),1) if token in v)
markers={i:f'branch={i};' for i in [455,464,469,473,477,483,490,501,513,515,524,531,535,542]}
markers.update({i:f'cmdLine={i};' for i in [400,416,423]})
markers[125]='requested[0]=requested[1]=0;'
markers[147]='requested[0]=leftSpeed;requested[1]=rightSpeed;'
markers[line(r,'guidance = candidate;')]='wireLine=1;'
for i in markers:print(i,r.splitlines()[i-1].strip())
(f/'rover.inc').write_text(inject(r,range(1,2000),markers))
start=line(p,'struct VisionSummary')
last=line(p,'void setup()')
n=line(p,'result.confidence = clampPermille')
(f/'path.inc').write_text(inject(p,[*range(1,line(p,'static bool enableBoard')),*range(start,last),*range(line(p,'void loop()'),500)],{n:f'zones[0]=left;zones[1]=center;zones[2]=right;camLine={n};'})+ref)
Path('web/sources.json').write_text(json.dumps({'GreenGuardPath.ino':p,'GreenGuardRover.ino':r,'guidance_wire.h':h,'plant-model.mjs':Path('web/plant-model.mjs').read_text()}))
sdk=Path(os.getenv('EMSDK',Path(os.environ['TEMP'])/'gg-emsdk'))
subprocess.run(f'call "{sdk}/emsdk_env.bat" && em++ firmware/host.cpp -std=c++17 -O2 -sMODULARIZE -sEXPORT_ES6 -sEXPORTED_RUNTIME_METHODS=HEAPU8,HEAPF64,UTF8ToString -o web/controller.mjs',shell=True,check=True)


