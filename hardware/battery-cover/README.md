# USB-C battery cover (HORI NSX-261)

A replacement battery cover with an opening above the USB-C port, so the cable can stay plugged in while the cover is fitted.

- `battery_cover.py`: the generator. All dimensions are parameters at the top of the file. Run `python3 battery_cover.py` (needs numpy, and Pillow for the previews).
- `battery_cover.stl`: ready to slice. It is already oriented with the arch up.
- `outline_1to1.svg`: the plan outline at 1:1 scale for a paper fit check.

## Fit check before printing

Print `outline_1to1.svg` at 100% and check that the 50 mm line measures 50 mm. Lay the original cover face-up on the outline, with its hooks toward the top and the end that goes toward the pointed tip on the left. The edges and hook positions should line up within about 0.5 mm. If they don't, change `L`, `W` or `HOOK_XS` and run the script again.

It fits like the HORI cover: two hooks on one edge, and a screw tab on the other that drops into the body's screw pocket. To fit it, tilt it in hook edge first, lower the other edge so the tab drops into the pocket, then fit the screw. Nothing should need pressing: if the cover won't sit down on its own, adjust the shape rather than forcing it.

Use the screw from the HORI cover. A small washer under its tab keeps it captive, and pries off. Any screw of the same thread, about 8 mm long, also works. Tighten it only until it's snug: if there's a gap under the tab, the screw will bend the cover to close it.

## Printing

- Use PETG. A PLA print cracked across the USB-C hole when it was pressed in; PETG bends instead of snapping.
- Use a 0.2 mm layer height, 3 walls and 100% infill. The part is mostly walls anyway.
- Turn on supports, tree type, from the build plate only. They hold up the underside of the arch. The screw tab's boss stands on the plate.
- It takes about 36 minutes in Bambu Studio's default profile.

## What to adjust after the first print

| Symptom | Parameter |
|---|---|
| Middle stands proud of the body at one end | Raise that end's radius: `R_TIP` (pointed end, 20.5 mm) or `R_SPK` (speaker end, 34 mm). Lower it if the edges lift instead. |
| Pointed-end corners stand proud, or press on the rim | `EDGE_DROP` (2.5 mm): raise it if the corners stand proud, lower it if they press on the rim |
| Rails along the inside edges hit something | `RAIL_DROP` (smaller), or `RAIL_X0`/`RAIL_X1` to shorten them |
| Too long or too short for the recess | `L`, `W` |
| Hooks don't catch, or won't go under the lip | `HOOK_DROP`, `HOOK_OUT`, `HOOK_XS` |
| Screw edge stands proud because the tab hits the pocket floor first | `BOSS_DROP` (smaller) |
| Big gap between the tab and the pocket floor | `BOSS_DROP` (larger) |
| Tab doesn't line up with the screw hole in the pocket | `TAB_X` (along the length), `SCREW_OUT` (outward) |
| Boss won't go into the round cup around the insert | `BOSS_D` or `BOSS_TIP_D` (smaller), or `SCREW_OUT` to move it |
| Screw head sits too high or too deep | `SEAT_DROP` |
| Screw won't go through, or the head pulls through | `SCREW_D` |
| Plug doesn't fit through, or the hole isn't over the port | `HOLE_LEN`, `HOLE_WID`, `HOLE_X`, `HOLE_Y` |
