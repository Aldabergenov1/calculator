// Networks trained beforehand: a layer is a scale and two bytes for every weight, rows of weights end with the bias, tanh between the layers.

/** Layers of a saved network { scales, bytes } with the given sizes. */
export function unpack({ scales, bytes }, sizes) {
  const raw = atob(bytes); let at = 0;
  return sizes.slice(1).map((n, k) => { const w = new Float64Array(n * (sizes[k] + 1)); for (let i = 0; i < w.length; i++) w[i] = ((raw.charCodeAt(at++) * 256 + raw.charCodeAt(at++) - 32768) / 32767) * scales[k]; return { n, p: sizes[k], w }; });
}
export function outputs(net, x) { let a = x; net.forEach(({ n, p, w }, k) => { const b = new Array(n); for (let i = 0, c = 0; i < n; i++, c += p + 1) { let s = w[c + p]; for (let j = 0; j < p; j++) s += w[c + j] * a[j]; b[i] = k < net.length - 1 ? Math.tanh(s) : s; } a = b; }); return a; }
