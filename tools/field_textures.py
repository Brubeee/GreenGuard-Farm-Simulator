"""Seeded tileable mineral soil, with small stones and aggregate height map."""
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import gaussian_filter
D=Path(__file__).resolve().parents[1]/'web'/'assets'
size=1536
rng=np.random.default_rng(84901)
def noise(d):
    n=rng.standard_normal((size,size)).astype(np.float32)
    if d: n=gaussian_filter(n,d,mode='wrap')
    return n/n.std()
def save(name,data):
    Image.fromarray(np.clip(data,0,255).astype(np.uint8)).save(D/('field-'+name+'.jpg'),quality=92,subsampling=0)
sand=noise(0)
micro=noise(.7)
granules=noise(1.6)
rough=noise(4)
lumps=noise(12)
shade=noise(23)
soil=.26*sand+.52*micro+.55*granules+.69*rough+.68*lumps+.76*shade
rock=noise(2.3)+.64*noise(6)+.35*noise(.85)
rim=np.clip((rock-1.65)*2.7,0,1)
grit=np.clip((rock-1.95)*5.8,0,1)
depth=soil+rim*.9+grit*1.2
ao=np.clip(1.1+.14*(depth-gaussian_filter(depth,2.1,mode='wrap')),.62,1.08)
val=(1.+.113*soil-.1*rim+grit*(.18+.18*rough))*ao
rgb=val[:,:,None]*np.array([151,103,66])
rgb[:,:,1]+=shade*4+grit*6
rgb[:,:,2]+=shade*7+grit*13
save('soil',rgb)
gy,gx=np.gradient(gaussian_filter(depth,.48,mode='wrap'))
normal=np.stack([-gx*1.7,gy*1.7,np.ones_like(gx)],axis=2)
normal/=np.linalg.norm(normal,axis=2)[:,:,None]
save('normal',128+127*normal)

# Textured leaves, mirrored across midrib with longitudinal veins.
h,w=1024,256
v,u=np.mgrid[0:h,0:w]
u=u/w-.5
v=1-v/h
vein=np.sin(2*np.pi*(37*(np.abs(u)+.065*v+.008*np.sin(v*4+u*4))))
fiber=np.sin(2*np.pi*(138*np.abs(u)+6*v+.15*np.sin(v*16+4*u)))
rib=np.exp(-(u/.028)**2)
edge=np.clip((abs(u)-.455)*24,0,1)
value=.94+.034*vein+.045*np.maximum(0,vein)**8+.03*fiber+.25*rib-.14*edge+.04*rng.normal(size=u.shape)
rgb=value[:,:,None]*np.array([210,239,172])
rgb[:,:,0]+=60*rib+26*edge
rgb[:,:,2]+=32*rib
def lesion(cx,cy,rx,ry):
    r=((u-cx)/rx)**2+((v-cy)/ry)**2+.08*rng.normal(size=u.shape)
    rgb[r<1.5]=[244,209,82]
    rgb[r<1]=[155,81,34]
    rgb[r<.45]=[127,56,21]
normal_leaf=rgb.copy()
save('blade',normal_leaf)
for _ in range(36):
    lesion(rng.uniform(-.46,.46),rng.uniform(.1,.95),rng.uniform(.005,.022),rng.uniform(.002,.01))
save('rust',rgb)

