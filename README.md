# 8TV Model Poser

**Redchanit Secret Base** has 16 camera views. Find Camdroid, Camdroid (Combat) and Camdroid (Open Fortress) in Cast. Choose a color under Look, then use Pose to scrub a clip or insert editable timeline keys. Search Props for Maxwell or Combat SMG. The classic robot and Mercenary motion data come from Open Fortress. The facility is adapted from secret_facility.bsp and Team Fortress 2 assets.

**Vivian** wears the green 8 by default. Select her and open **Color & outfit** to switch between the 8 and clover on either the sweater or the GCCX work jacket. Both sweater versions support color changes.

Build a shot with the cast and sets of **8TV News** and **Fly Leno**. Pose characters, dress the set, cut between cameras and export a still or a short animation. The editor runs in your browser using WebGL 2.

![The opening newsroom scene with Vivian waving, the cast library on the left and expressions and clothing on the right](screenshots/studio.png)

**New** starts a fresh newsroom take with Vivian smiling and waving, the default camera and an empty timeline. If that take name is already saved, the editor picks the next available number. Reopening the editor still resumes your latest autosave.

## Render filters

Open **Filters** at the top right of the viewport. Choose **8TV News · PS1** for the stream’s 270-line pixel grid, snapped vertices, partial affine textures, vertex lighting, distance fog and dithered 15-bit color. **N64** uses a 240-line frame with three-point texture filtering. **16-bit arcade**, **Four-tone handheld** and **Cel shading** offer other styles.

Mix **CRT scanlines** and **Pixel dither** into any renderer. **Reset** restores Standard. Filters save with the scene and apply to stills and movies. They leave model exports and editor controls unchanged.

## Make your first shot

1. **Pick a set.** Open **Maps** and click a thumbnail. Choose **Empty studio** for a cutout. Use the menu in the upper left of the viewport to try the set's camera angles. Seasonal decorations are optional.
2. **Cast the scene.** Drag a character or prop onto the floor or a tabletop. Click a scene row to select an object when it's behind another one. Use **Move**, **Rotate** or **Scale** to adjust it.
3. **Choose a look.** Open **Look** to change expressions, colors and headwear. Options depend on the character. Santa cap trim + pom-pom fits Vio, Green, Blue, Red and all Shadow looks. For example, select Anon to switch between red and green.
4. **Pose the character.** Press **B**, pick a preset and click a yellow joint. Drag the colored rings to rotate it. Use the inspector for exact axis values or to change a limb's length. Press **H** to hide guides.
5. **Save the scene.** Give your take a name and press **Ctrl+S**. Use **Open** to return to a named scene or a recent autosave.

![Pose mode showing Vivian’s selectable joints, rotation rings and local axis controls](screenshots/pose.png)

### Drag to select

Drag up or down the **Scene** rows to select objects. Drag across empty space in the **Timeline** diamond lane to select keys. Hold **Ctrl** or **Cmd** to add a range. Use **Shift-drag** to start on a diamond, camera or light while keeping ordinary drags available for moving keys or piloting devices. On touch screens enable **Multi** to sweep rows. Move near the top or bottom of a long Scene list to scroll while selecting.

## Try a one-second camera cut

Open **Timeline**. At the default 24 fps, frame 24 is one second into the shot.

1. At frame 0, select **Default camera** beside FOV and press **K** to record the scene.
2. Go to frame 24. Change Vivian's pose, click **+ Camera** to copy the current view and lower its FOV for a close-up. Auto key records the shot.
3. Return to frame 0 and press **Space**. The camera cuts at frame 24. **Interpolate** blends movement and lens changes between keys. Turn it off to hold each pose until the next key.

**Auto key** starts when you open Timeline or place a key. Pose a character, adjust a light or move a shot camera to record the edit. With no keys selected, edits create or update a key at the playhead. If your first edit is after frame 0, the starting pose is preserved at frame 0. Once a take has keys, collapsing Timeline keeps editing active.

- **Selected keys** take priority. Changes to position, rotation and scale carry across the selection as relative adjustments. Appearance and lighting values are assigned to the edited controls. Other controls keep their animation. Scrub to clear the selection.
- **Previous key** writes changed controls to the most recent key at or before the playhead. If there is no earlier key, an edit creates one at the playhead.
- **Manual** keeps the original workflow. Press **K** or click **Key** to capture the whole scene. This shortcut also works in automatic modes.
- **Work camera** lets you look around without recording a shot change. Maps and seasonal decorations apply across the scene. Deleting a layer removes it from the entire take.

![The second camera at frame 24 with two timeline keys, FOV settings and the light library](screenshots/timeline.png)

## Cameras and lighting

Drag **+ Camera** or a light from the library onto the set to place it. Drag an existing camera or light from **Scene** into the viewport to pilot it. Use **V** to inspect the set through the Work camera or return to the shot. Use the perspective dropdown to switch shots.

For a visible beam choose **Volumetric**. Adjust density, color, power, range and cone angle in the inspector. The beam approximates scattering without shadow occlusion.

| Action | Desktop controls |
| --- | --- |
| Look around and fly | Left-drag and WASD. Z rises, X descends, Shift speeds up |
| Orbit, pan, dolly | Alt-drag, right-drag, mouse wheel |
| Frame selection or show joints | F or hold Ctrl |
| Select, move, rotate, scale | Q, G, E, R |
| Select multiple objects | Shift-click or Ctrl-click |
| Copy, cut, paste, duplicate | Ctrl+C, Ctrl+X, Ctrl+V, Ctrl+D |
| Undo or redo | Ctrl+Z or Ctrl+Y |
| Step one frame | Left or right arrow |

On phones and tablets, switch panels with the bottom tabs. Drag to orbit, pinch to zoom and slide two fingers to pan. **Camera** locks out editing during navigation. Use **Multi** for multiple selections and **Actions** for clipboard commands.

## Export and storage

- **Export image** offers PNG, JPEG and WebP with presets, custom dimensions and optional size targets. Choose Empty studio and transparent PNG for a character cutout.
- **Export animation** renders the shot cameras without guides. GIF, WebM and MP4 availability depends on the browser and its encoders. Video exports are silent. Lower the resolution or duration if a file exceeds your target.
- **Export model** saves a set, character, prop or visible scene as GLB, glTF, OBJ or STL. Pick the current pose or reference pose. Use GLB for a single file with materials and textures.
- **Sessions** stay in this browser profile at the same site address. The editor uses IndexedDB with a browser storage fallback. It keeps five recent autosaves. Clearing site data or ending a private session can erase saves. Exported images and videos are finished renders and cannot restore an editable scene.

**Maxwell** is bundled as a static character. Click or drag him into the scene. [Maxwell the cat (Dingus)](https://sketchfab.com/3d-models/maxwell-the-cat-dingus-2ca7f3c1957847d6a145fc35de9046b0) by bean (alwayshasbean), CC Attribution. The bundled Voices of the Void conversion uses a scaled and retextured mesh. Please retain the credit when sharing work.

The Great Nimpini opens as a bundled 17-joint wizard with Rest, Walk and Dig clips. Use Look → Cardboard cutout to switch to the original sprite.

## Run locally

With a current Node.js LTS installation, run the following from the repository root.

```sh
npm ci
npm run build
npm run preview
```

Open the local URL printed by Vite. For editing, use `npm run dev`. The production site lives in `docs/` and uses relative URLs so it can run under a GitHub Pages project path or at a domain root. Serve the folder over HTTP or HTTPS. Opening the HTML directly from disk prevents the library from loading.

## How it works

Three.js renders the scene. The library contains 35 listed cast entries, 27 sets and 134 listed props. Some cast entries switch rigs when you change colors. Nimpini also supports a camera-facing sprite. Models and textures load as needed. The timeline samples scene keys for playback and export. Rendering, encoding and saving happen on your device.

The included art comes from 8TV News and Fly Leno. Browser assets are downloadable. This repository grants no blanket license to redistribute the artwork. See [dependency notices](public/licenses/) for the bundled libraries. The [asset inventory](assets.sha256) records the SHA-256 digest of each library file. Run `npm run verify` after building to compare the library and the Pages copy against it.

