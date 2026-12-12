# Maize field

The scene combines deterministic local geometry, procedural maize textures, and the CC0 material [Brown Mud 03 from Poly Haven](https://polyhaven.com/a/brown_mud_03). Run tools/terrain.py to refresh those three material maps online. It verifies each file against the source checksum. The assembled simulator runs offline. The default simulated stand has nine central rows flanking eight selectable 12 m lanes. Another eight rows on each side extend the acreage. With a density multiplier of 1 and no missing plants, each row includes both endpoints and contains 61 individually positioned plants. Spacing is 0.75 m between rows and 0.20 m along a row before slight placement variation. Configuration changes regenerate the stand from a fixed seed. An independent seed places soil litter and groundcover.

The stalk center coordinates returned by the scene are shared with the sonar model. The vehicle samples the terrain height function, which the visible ground approximates using a finite grid. Wheel impressions are static marks in the earth. Distant cover plots and utility poles are scenic elements. Eight leaf and stem variants have detailed and economical meshes. The detailed meshes carry small ear husks, silks, vein detail, articulated leaf surfaces, stem joints and tassels. Disease survey adds blades carrying photographic textures from the [image credits](../LICENSES/IMAGERY.md). Six positions on each of the eight right-hand rows can trigger a close-up. Missing stems leave those positions empty. No planted labels enter inference. A shader moves plants using simulated seconds. Lighting, shadows, grass and scene detail can change observed camera values. This is not a calibrated agricultural or optical model.

Run these commands in the simulator root to check geometry or optionally regenerate textures.

    node qa/field-test.mjs
    python tools/field_textures.py

The second command requires NumPy, SciPy and Pillow. Runtime textures are already included. The Node check mocks texture loading and tests placement bounds, index ranges, finite geometry and stable instance counts across different positions, density, plant loss and quality levels. It does not measure rendered FPS. The test prints current triangle counts before culling. Low reduces shadow, foliage, terrain, background and texture filtering costs. These counts exclude the rover and UI.

