"""Fetch Poly Haven CC0 PBR materials into the offline bundle at build time."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import requests,hashlib
out=Path(__file__).resolve().parents[1]/'web'/'assets'
headers={'User-Agent':'GreenGuard local simulator/1.0'}
data=requests.get('https://api.polyhaven.com/files/brown_mud_03',headers=headers,timeout=20).json()
def download(item):
    channel,quality,name=item
    source=data[channel][quality]['jpg']
    r=requests.get(source['url'],headers=headers,timeout=80)
    r.raise_for_status()
    assert hashlib.md5(r.content).hexdigest()==source['md5']
    (out/('field-'+name+'.jpg')).write_bytes(r.content)
    print(name,len(r.content),source['url'],flush=True)
with ThreadPoolExecutor(3) as workers:
    list(workers.map(download,[('Diffuse','2k','loam'),('nor_gl','2k','loam-normal'),('arm','1k','loam-arm')]))

