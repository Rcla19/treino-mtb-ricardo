const listeners = new Set();

export const state = {
  athleteId: null,
  athlete: null,
  theme: localStorage.getItem('theme') || 'dark',
};

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setState(patch) {
  Object.assign(state, patch);
  for (const fn of listeners) fn(state);
}

export function toggleTheme() {
  const next = state.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('theme', next);
  document.documentElement.setAttribute('data-theme', next);
  setState({ theme: next });
}
