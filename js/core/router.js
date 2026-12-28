const routes = new Map();
let rootEl = null;
let currentCleanup = null;

export function registerRoute(path, renderFn) {
  routes.set(path, renderFn);
}

export function initRouter(root, defaultPath = '#/dashboard') {
  rootEl = root;
  window.addEventListener('hashchange', dispatch);
  if (!location.hash) location.hash = defaultPath;
  dispatch();
}

export function navigate(path) {
  if (location.hash === path) {
    dispatch();
  } else {
    location.hash = path;
  }
}

async function dispatch() {
  const path = location.hash || '#/dashboard';
  const render = routes.get(path) || routes.get('#/dashboard');
  if (!render) return;

  if (typeof currentCleanup === 'function') {
    try { currentCleanup(); } catch (_) { /* no-op */ }
  }
  rootEl.innerHTML = '';
  document.querySelectorAll('[data-nav-link]').forEach((el) => {
    el.classList.toggle('active', el.getAttribute('data-nav-link') === path);
  });
  const result = await render(rootEl);
  currentCleanup = typeof result === 'function' ? result : null;
}
