// A scene as a short text for the address bar and the browser storage: JSON in base64url.
// The scene is the one that load() in workbench.js takes; nobody else knows how it is written down.

export function encode(scene) {
  const bytes = new TextEncoder().encode(JSON.stringify(scene));
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Throws if the text is not a scene: a link may be cut or typed by hand. */
export function decode(code) {
  const bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const scene = JSON.parse(new TextDecoder().decode(bytes));
  if (!Array.isArray(scene?.rows)) throw new Error('Not a scene');
  return scene;
}
