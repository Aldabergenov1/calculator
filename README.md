# Sketch

**[Open the site](https://aldabergenov1.github.io/calculator/)**

A calculator that draws what you type. One program, several modes:

- **Functions**: graphs, tangents, areas, series, differential equations. The picture under the graph shares its x axis, so the slope of one is the height of the other.
- **Matrices**: a matrix moves the plane or space; kernels, eigenvectors, least squares, singular values.
- **Surfaces**: a map with level lines beside the same land in space; gradients, multiple integrals, vector fields.
- **Trajectories**: differential equations typed as they are written, `y' = x - y`: the field of slopes, a solution through a point that can be dragged, and what happens after a change of the unknown.
- **Bits**: `p = (0.5, 0.25, 0.25)`, `bits(p)`, `H(p)`: a distribution as columns whose area is the entropy, and the tree of the best questions under it.
- **Channel**: `f = 0.1`, `send(f)`, `hamming(f)`, `cliff(f, 100)`: a picture through noise, the codes that mend it and the limit no code passes.
- **Qubit**: `a = ket(60deg)`, `measure(a, ket(0))`, `pair(45deg)`, `through(damp(0.4))`: states in the Bloch ball, measurements, entangled pairs and quantum channels.
- **Learning**: `D = classes(20, f)`, `g = perceptron(D, 50)`, `Eout(g, f)`: a sample, what is learned from it and how often it is wrong in the world the sample came from.
- **Chance**: `X = die(6)`, `P(X > 4 | X > 2)`: the exact probability next to a thousand experiments that repeat themselves from a seed.

Points can be dragged, every scene is a link, any step can be undone. In Russian and English, on a computer and on a phone.

```
npm test         # formulas, every line of the guides, examples, translations
npm run build    # calculator.html, one file that opens with a double click
```

No dependencies. For development serve the folder (`python -m http.server`): the page is ES modules.

| Folder | What is in it |
|---|---|
| `engine/` | everything without a subject: formulas, rows, gestures, scenes in steps, links, undo; the parts are listed at the top of `workbench.js` |
| `subjects/` | the modes, one folder each: figures, panels, guide, examples, translations |
| `modes.mjs` | a course takes only the modes it needs, with the files they borrow from each other |
| `test/harness.mjs` | how tests talk to a mode; the courses use it too |

## Adding things

A figure is one record in the table of its mode: arguments, color, the line under the row and the painters. Its line in `guide.js` is a test as well: every formula of the guide is computed and drawn.

```js
tangent: {
  args: 2, bind: 'x', color: rate,
  make: ([f, a]) => ({ f, at: a, value: f(a), slope: slopeAt(f, a), handles: [onGraph(1, f, a)] }),
  describe: ({ slope }) => T`наклон ${show(slope)}`,
  draw(plane, { at, value, slope }) { … },
},
```

A mode is a folder in `subjects/` and a line in `subjects/index.js`; the contract is the comment at `start()` in `engine/workbench.js`.

The font is CMU Serif (OFL, `vendor/cmu/OFL.txt`).
