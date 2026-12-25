# ClownWatch

Authoring mode: native. Edit design.json for layout and reference.json for identity/source metadata.

Native source/resources are maintained directly. Builds package them without regenerating code.

Source and asset rights remain as documented in notices/. Do not add signing keys, PRG output or caches here.

The editable tongue preview uses a flat-top U-shaped polygon matching the native drawFace geometry. A full ellipse must not be used because it protrudes above the mouth line. While the preserved native ClownWatch source is present, the web preview mirrors its vertical color gradient (12% brightness at the top to 100% at the bottom) and side/lower outlines. The gradient follows the tongue layer color, and screenshot export uses the same Scene renderer. This native preview adapter is not a general gradient property for arbitrary controls or regenerated local/AI engineering. Rebuild with npm run build after editing design.json. scripts/sync-clownwatch.mjs retains the corrected outline when refreshing from the sibling native project.

Verification: production build passed; browser-rendered pixel checks reproduce the old above-mouth bulge and confirm it is absent with the U-shaped outline, while the upper body and rounded lower tip remain filled. The bundled eight production Monkey C files were compared byte-for-byte with the original project and are identical. See [corrected preview](../../../docs/screenshots/clownwatch-tongue-preview-fixed.png).

Gradient verification: browser screenshot pixels brighten from RGB(19,38,57) near the top through RGB(42,85,128) to RGB(76,152,228) near the lower tip. Changing the tongue to purple updates both overlapping fill layers consistently. Removing the preserved native source selects the ordinary solid-shape renderer. Production native sources and generated bundle code remain unchanged.
