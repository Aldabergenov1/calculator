// Figures that know how they look: a rule of language.shapes with painters next to make().
//
//   under(plane, shape, now)   below the graphs
//   draw(plane, shape, now)    above them
//   over(plane, shape, now)    above everything, for instance a magnifying glass
// now is the one of subject.draw() with two more fields: item, the row of the figure, and nth, its number among the figures of this type.
// The order of the table is the order of drawing: what is declared later lies above. So the whole figure is one record:
// arguments, color, line under the row (see start() in workbench.js) and picture.

/** Shapes of the visible rows of the given types, in the order of rows. */
export const ofType = (items, ...types) => items.filter((it) => types.includes(it.shape?.type)).map((it) => it.shape);

/** Draws one layer: 'under', 'draw', 'over' or any other name that a subject gives to its painters. */
export function paint(plane, shapes, now, layer = 'draw') {
  for (const [type, rule] of Object.entries(shapes)) {
    if (!rule[layer]) continue;
    now.items.filter((it) => it.shape?.type === type).forEach((item, nth) => { plane.fade = item.fade; rule[layer](plane, item.shape, { ...now, item, nth }); });
  }
  plane.fade = 1;
}
