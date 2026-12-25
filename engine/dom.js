// Small helpers for the page.
export const $ = (id) => document.getElementById(id);

export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/** Makes a button one of several, of which one is on. */
export function radio(button, on) { button.setAttribute('role', 'radio'); button.setAttribute('aria-checked', on); return button; }
