// Colors for canvas. The same themes for the markup are set by variables in style.css.
const THEMES = {
  light: {
    paper: '#fff', ink: '#1b2330', grid: '#e4e8ed', axis: '#a3adba', label: '#5b6675',
    series: ['#c2410c', '#0369a1', '#7e22ce', '#15803d', '#a16207', '#be185d', '#0f766e', '#6b5e52'], // colors of the rows, in this order
  },
  dark: {
    paper: '#141a22', ink: '#e6eaf0', grid: '#28313e', axis: '#5d6a7b', label: '#9aa6b5',
    series: ['#f0804a', '#4fb3e8', '#c08bf5', '#5cc67f', '#e0b23f', '#f277ab', '#4fd1c5', '#b8a898'],
  },
};

export const colors = { ...THEMES.light };

export function applyTheme(name) {
  Object.assign(colors, THEMES[name] || THEMES.light);
  document.documentElement.dataset.theme = THEMES[name] ? name : 'light';
}

const parts = (hex) => { const full = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1); return [0, 2, 4].map((k) => parseInt(full.slice(k, k + 2), 16)); };
/** Color between two hexadecimal ones as [red, green, blue]; t = 0 is the first. */
export function blend(a, b, t) { const [p, q] = [parts(a), parts(b)]; return p.map((v, k) => v + (q[k] - v) * t); }
/** [red, green, blue] -> a color of CSS, darker if light < 1. */
export const css = (color, light = 1) => `rgb(${color.map((v) => Math.round(v * light)).join(', ')})`;

export const systemTheme = () => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
