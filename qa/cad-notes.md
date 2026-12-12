# GreenGuard model provenance

The runtime GLB is a metre-scale adaptation of GreenGuard-Rover commit 9a06268. Its assembly frame comes from GreenGuard_Neptune3Pro_Assembly_REVIEW.FCStd. The print-ready STLs replace the older nine printed pieces using 17 unique files and two copies of the key. All 39 FreeCAD reference shapes remain separate. The runtime hides the simple wheel, phone and GPS patch envelopes in favor of detailed geometry. These modeled details, including fasteners, lens trim, logos and the phone camera offset, are illustrative.

The conversion maps CAD (x, y, z) in mm to (y, z + 12, -x) / 1000 in metres, matching the supplied Left and Right labels. It reverses triangle winding to preserve outward normals. The axle centres sit at x = +/-0.1335, y = 0.035 and z = +/-0.100. The front rocker pivots through (0, .042, -.100) around the longitudinal axis. The camera on the nose projects from the detailed lens face 4.6 mm forward of the nominal CAD lens. The phone carrier and both mast sections turn together around the mast axis, with the phone raised 1 mm to clear the thicker lower jaw. The side camera looks right. Simulation-only offsets do not establish the fit of real parts.

The placements in tools/cad_pack.py are inferred by registering the print parts against the CAD floor planes, mounting holes, axle joints and cover edges. The floor is at CAD z=70 mm. Hanger bores align with the pivot at z=30 mm. The rocker was unrotated from the print bed. The two keys span the x=-65 mm chassis seam. Mesh simplification affects the two high-density tub surfaces only. This file is for visualization, not manufacturing.

## Rebuild

Keep the original December checkout alongside the simulator in ../Greenguard final/output/GreenGuard-Rover. From the simulator root run

    & 'C:\Program Files\FreeCAD 1.1\bin\python.exe' tools/cad_extract.py
    python -m pip install numpy fast-simplification==0.2.0
    python tools/cad_pack.py
    node qa/cad-test.mjs

The intermediate meshes go to qa/cad-source and the per-part provenance report goes to qa/cad-report.json. Node 26 was used to verify the runtime geometry, sensor directions, wheel and rocker transforms, and component labels. See the source repository LICENSES directory for CAD and reference component terms. Rebuilding is optional and does not change the source assembly.
