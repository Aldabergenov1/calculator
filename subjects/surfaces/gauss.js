/** Nodes and weights of Gauss and Legendre on [-1, 1]: exact for polynomials of the degree 2n - 1. */
export const gauss = (n) => Array.from({ length: n }, (_, k) => {
  let x = Math.cos((Math.PI * (k + 0.75)) / (n + 0.5)), slope = 1;
  for (let turn = 0; turn < 20; turn++) { // Newton's method for a root of the Legendre polynomial
    let [p, q] = [1, 0];
    for (let j = 1; j <= n; j++) [p, q] = [((2 * j - 1) * x * p - (j - 1) * q) / j, p];
    slope = (n * (x * p - q)) / (x * x - 1);
    x -= p / slope;
  }
  return [x, 2 / ((1 - x * x) * slope * slope)];
});
