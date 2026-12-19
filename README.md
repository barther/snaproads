# Snaproads

A small, offline road layout editor. Open `index.html` in a modern desktop browser. The app needs no build, packages, API keys or server. To serve it locally, run `python3 -m http.server 8080` in the project directory and open http://localhost:8080.

## Try it

1. Select **Curve**, choose a radius and direction, and click an orange plus on the example. The curve inherits the heading, lane count and lane width at that endpoint.
2. Click a road and edit a dimension. Follow the connected pieces as they move. Try changing the upper-left curve's radius to open the loop, then undo.
3. Switch between **To scale** and **Schematic**. The first draws physical road widths and radii in feet. The second simplifies roads to fixed-width centerlines at the same coordinates.
4. Open the project menu to start a new drawing, rename it, import JSON or reload the example. Click the grid to place a free piece. Click a plus without a tool selected to add a straight.

The current project autosaves in browser storage when available. Export project JSON before replacing a drawing or moving to another browser. PNG export captures the current viewport without selection outlines or handles. History is session-only.

| Control | Action |
| --- | --- |
| 1 through 6 | Straight, curve, T-junction, crossroads, lane taper, rail crossing |
| V or Escape | Select |
| R | Rotate a free piece 45 degrees |
| Drag a road | Move the whole placement tree |
| Drag empty space, H or hold Space | Pan |
| Wheel / F | Zoom at pointer / fit drawing |
| G / S | Toggle grid / snapping |
| Delete | Remove selection and detach its children in place |
| Ctrl or Cmd + Z / Shift + Z | Undo / redo |

## Model and tests

- `geometry.js` resolves each piece from its parent endpoint. Coordinates are local feet, positive x east and positive y south. Angles run clockwise from east. Linked pieces use the parent port for starting position, heading, lane count and width. Read `Roads.layout(project.pieces)` for resolved geometry. JSON stores placement instructions in parent-first order.
- `render.js` draws the model and implements hit testing. `app.js` handles the canvas, tools, history, storage, and import/export.
- Run `node --test` with a current Node.js runtime for the geometry tests.

## Limits

This starter supports two or four total lanes, symmetric two-way roads, right-angle junctions and perpendicular single-track crossings. The example is fictional. Snap targets are open ends. Overlaid roads do not automatically split or form intersections. Exact matching tips close geometrically, so a later edit can reopen a loop. There is no constraint solver to stretch a road across a gap.

This is a sketch tool. Striping, crosswalks, tapers and rail details are illustrations. Dimensions and input ranges are editor defaults. The app does not validate engineering standards, detect overlaps, compute swept paths, simulate traffic or certify clearance.
