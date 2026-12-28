import { openDB } from './core/db.js';
import { loadActiveAthlete } from './core/athlete.js';
import { state, toggleTheme } from './core/state.js';
import { registerRoute, initRouter, navigate } from './core/router.js';

import * as dashboard from './modules/dashboard.js';
import * as anamnese from './modules/anamnese.js';
import * as exames from './modules/exames.js';
import * as periodizacao from './modules/periodizacao.js';
import * as checkin from './modules/checkin.js';
import * as treinoExecutado from './modules/treinoExecutado.js';
import * as strava from './modules/strava.js';
import * as benchmark from './modules/benchmark.js';
import * as config from './modules/config.js';

const NAV_ITEMS = [
  { path: '#/dashboard', label: 'Dashboard', icon: 'layout-dashboard' },
  { path: '#/anamnese', label: 'Anamnese', icon: 'heart-pulse' },
  { path: '#/exames', label: 'Exames', icon: 'flask-conical' },
  { path: '#/periodizacao', label: 'Periodização', icon: 'calendar-range' },
  { path: '#/checkin', label: 'Check-in', icon: 'clipboard-check' },
  { path: '#/treino', label: 'Treino', icon: 'bike' },
  { path: '#/strava', label: 'Strava', icon: 'refresh-cw' },
  { path: '#/benchmark', label: 'Benchmark', icon: 'trending-up' },
  { path: '#/config', label: 'Config', icon: 'settings' },
];

function montarShell() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <header class="app-topbar">
      <div class="marca">
        <span class="marca-icone" data-lucide="bike"></span>
        <span class="marca-texto">Treino MTB</span>
      </div>
      <div class="topbar-acoes">
        <span id="atleta-ativo-nome" class="atleta-ativo"></span>
        <button id="btn-tema" class="btn-icone" title="Alternar tema"><span data-lucide="moon"></span></button>
      </div>
    </header>

    <nav class="app-nav" id="app-nav">
      ${NAV_ITEMS.map((item) => `
        <a href="${item.path}" data-nav-link="${item.path}" class="nav-link">
          <span data-lucide="${item.icon}"></span>
          <span class="nav-label">${item.label}</span>
        </a>`).join('')}
    </nav>

    <main id="view-root" class="app-main"></main>
  `;

  document.getElementById('btn-tema').addEventListener('click', toggleTheme);
}

function registrarRotas() {
  registerRoute('#/dashboard', dashboard.render);
  registerRoute('#/anamnese', anamnese.render);
  registerRoute('#/exames', exames.render);
  registerRoute('#/periodizacao', periodizacao.render);
  registerRoute('#/checkin', checkin.render);
  registerRoute('#/treino', treinoExecutado.render);
  registerRoute('#/strava', strava.render);
  registerRoute('#/benchmark', benchmark.render);
  registerRoute('#/config', config.render);
}

async function registrarServiceWorker() {
  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('./sw.js');
    } catch (e) {
      console.warn('Falha ao registrar Service Worker:', e);
    }
  }
}

async function bootstrap() {
  document.documentElement.setAttribute('data-theme', state.theme);

  await openDB();
  await loadActiveAthlete();
  if ('storage' in navigator && 'persist' in navigator.storage) {
    await navigator.storage.persist().catch(() => {});
  }

  montarShell();
  registrarRotas();
  document.getElementById('atleta-ativo-nome').textContent = state.athlete?.nome || '';
  initRouter(document.getElementById('view-root'));

  if (window.lucide) window.lucide.createIcons();
  document.getElementById('app-nav').addEventListener('click', (ev) => {
    const link = ev.target.closest('[data-nav-link]');
    if (!link) return;
    ev.preventDefault();
    navigate(link.getAttribute('data-nav-link'));
  });

  window.addEventListener('hashchange', () => {
    if (window.lucide) window.lucide.createIcons();
  });

  await registrarServiceWorker();
}

bootstrap();
