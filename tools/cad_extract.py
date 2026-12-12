"""Run with FreeCAD 1.1 bin/python.exe, then run cad_pack.py using normal Python with NumPy."""
from pathlib import Path
import sys, os
bin_dir=Path(sys.executable).parent
os.add_dll_directory(str(bin_dir))
sys.path.append(str(bin_dir))
import FreeCAD as A, Part, MeshPart
base=Path(__file__).resolve().parents[1]
src=base.parent/'Greenguard final/output/GreenGuard-Rover/cad/neptune-assembly/GreenGuard_Neptune3Pro_Assembly_REVIEW.FCStd'
out=base/'qa/cad-source'
out.mkdir(exist_ok=True)
d=A.openDocument(str(src))
for o in d.Objects:
 if not hasattr(o,'Shape') or o.Shape.isNull():continue
 s=o.Shape.copy()
 mesh=MeshPart.meshFromShape(Shape=s,LinearDeflection=.12,AngularDeflection=.24,Relative=False)
 mesh.write(str(out/(o.Name+'.stl')))
 print(o.Name,mesh.CountFacets,s.BoundBox)
A.closeDocument(d.Name)
