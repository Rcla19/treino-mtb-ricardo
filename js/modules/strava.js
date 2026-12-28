import { dbGetAllByIndex, dbPut } from '../core/db.js';
import { state } from '../core/state.js';
import { formatDateBR, numeroBR, escapeHtml } from '../core/utils.js';
import { aplicarDeduplicacao } from './dedup.js';

const CFG_KEY = 'stravaConfig';
const TIPOS_ACEITOS = ['MountainBikeRide', 'Ride', 'VirtualRide', 'WeightTraining'];

function getConfig() {
  return JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
}
function setConfig(cfg) {
  localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
}

function montarUrlAutorizacao(cfg) {
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: 'code',
    approval_prompt: 'force',
    scope: 'activity:read_all',
  });
  return `https://www.strava.com/oauth/authorize?${params.toString()}`;
}

async function trocarCodigoPorToken(cfg, code) {
  // O Client Secret nunca fica no navegador: a troca passa pelo proxy (api/strava-proxy.js).
  const resp = await fetch(cfg.proxyUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, clientId: cfg.clientId }),
  });
  if (!resp.ok) throw new Error('Falha ao trocar código por token no proxy.');
  return resp.json();
}

async function buscarAtividadesStrava(accessToken, { perPage = 50, page = 1 } = {}) {
  const resp = await fetch(
    `https://www.strava.com/api/v3/athlete/activities?per_page=${perPage}&page=${page}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!resp.ok) throw new Error('Falha ao buscar atividades no Strava.');
  return resp.json();
}

function normalizarAtividadeStrava(raw, athleteId) {
  return {
    id: `strava_${raw.id}`,
    athleteId,
    raw,
    tipo: raw.type,
    inicio: raw.start_date_local,
    duracao: raw.moving_time / 60,
    distancia: raw.distance / 1000,
    altimetria: raw.total_elevation_gain,
    fc: raw.has_heartrate ? raw.average_heartrate : null,
    sensores: raw.has_heartrate ? ['fc'] : [],
    statusDedup: 'unica',
    duplicataDe: null,
  };
}

function parseCsv(texto) {
  const linhas = texto.split(/\r?\n/).filter((l) => l.trim());
  const cabecalho = linhas[0].split(',').map((h) => h.trim().toLowerCase());
  const idx = (nomes) => cabecalho.findIndex((h) => nomes.some((n) => h.includes(n)));
  const iData = idx(['date', 'data']);
  const iDist = idx(['distance', 'distância', 'distancia']);
  const iDur = idx(['moving time', 'elapsed time', 'duração', 'duracao', 'tempo']);
  const iElev = idx(['elevation', 'elevação', 'elevacao', 'altimetria']);
  const iFc = idx(['heart rate', 'fc média', 'frequência cardíaca']);
  const iNome = idx(['name', 'nome']);

  return linhas.slice(1).map((linha, i) => {
    const campos = linha.split(',');
    return {
      id: `csv_${Date.now()}_${i}`,
      inicio: campos[iData] ? new Date(campos[iData]).toISOString() : null,
      distancia: parseFloat(campos[iDist]) || 0,
      duracao: parseFloat(campos[iDur]) || 0,
      altimetria: parseFloat(campos[iElev]) || 0,
      fc: iFc >= 0 ? parseFloat(campos[iFc]) || null : null,
      nome: iNome >= 0 ? campos[iNome] : 'Atividade importada (CSV)',
      tipo: 'Ride',
      sensores: iFc >= 0 && campos[iFc] ? ['fc'] : [],
    };
  });
}

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (v) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseGpx(texto) {
  const doc = new DOMParser().parseFromString(texto, 'application/xml');
  const pontos = [...doc.querySelectorAll('trkpt')];
  if (pontos.length === 0) return null;

  let distancia = 0;
  let elevGanho = 0;
  let elevAnterior = null;
  for (let i = 0; i < pontos.length; i++) {
    const lat = parseFloat(pontos[i].getAttribute('lat'));
    const lon = parseFloat(pontos[i].getAttribute('lon'));
    const eleNode = pontos[i].querySelector('ele');
    const ele = eleNode ? parseFloat(eleNode.textContent) : null;
    if (i > 0) {
      const latA = parseFloat(pontos[i - 1].getAttribute('lat'));
      const lonA = parseFloat(pontos[i - 1].getAttribute('lon'));
      distancia += haversine(latA, lonA, lat, lon);
    }
    if (ele !== null && elevAnterior !== null && ele > elevAnterior) elevGanho += ele - elevAnterior;
    elevAnterior = ele;
  }
  const tempos = [...doc.querySelectorAll('trkpt time')].map((t) => new Date(t.textContent));
  const inicio = tempos[0] ? tempos[0].toISOString() : null;
  const duracaoMin = tempos.length > 1 ? (tempos[tempos.length - 1] - tempos[0]) / 60000 : null;

  return {
    id: `gpx_${Date.now()}`,
    inicio,
    distancia: distancia / 1000,
    duracao: duracaoMin,
    altimetria: elevGanho,
    fc: null,
    sensores: [],
    tipo: 'Ride',
    nome: 'Atividade importada (GPX)',
  };
}

export async function render(container) {
  const athleteId = state.athleteId;
  const cfg = getConfig();
  const params = new URLSearchParams(location.search);
  const code = params.get('code');

  let atividades = await dbGetAllByIndex('atividadesStrava', 'athleteId', athleteId);
  atividades = atividades.sort((a, b) => (b.inicio || '').localeCompare(a.inicio || ''));

  container.innerHTML = `
    <section class="view">
      <h1>Integração Strava</h1>

      <div class="card">
        <h2>Configuração (API v3 OAuth)</h2>
        <form id="form-strava-config" class="form-grid">
          <label class="campo"><span>Client ID</span><input type="text" name="clientId" value="${escapeHtml(cfg.clientId || '')}"></label>
          <label class="campo"><span>Redirect URI</span><input type="text" name="redirectUri" value="${escapeHtml(cfg.redirectUri || location.origin + location.pathname)}"></label>
          <label class="campo campo-full"><span>URL do proxy (troca de token — ver api/strava-proxy.js)</span><input type="text" name="proxyUrl" value="${escapeHtml(cfg.proxyUrl || '')}"></label>
          <div class="form-actions campo-full">
            <button type="submit" class="btn btn-secundario">Salvar Configuração</button>
          </div>
        </form>
        <p class="hint">O Client Secret nunca entra aqui: ele fica só no seu proxy (Vercel/Cloudflare Worker), ver <code>api/strava-proxy.js</code>.</p>
        <button id="btn-conectar-strava" class="btn btn-primary" ${!cfg.clientId ? 'disabled' : ''}>Conectar com Strava</button>
        <button id="btn-buscar-atividades" class="btn btn-primary" ${!localStorage.getItem('stravaAccessToken') ? 'disabled' : ''}>Buscar Atividades</button>
        <span id="strava-status" class="status-msg"></span>
      </div>

      <div class="card">
        <h2>Importação alternativa (CSV / GPX) — offline</h2>
        <input type="file" id="input-csv-gpx" accept=".csv,.gpx">
        <p class="hint">Passa pelo mesmo filtro de deduplicação. Útil quando a API não está configurada.</p>
      </div>

      <div class="card">
        <h2>Atividades (após deduplicação)</h2>
        <table class="tabela-simples">
          <thead><tr><th>Data</th><th>Tipo</th><th>Km</th><th>Tempo</th><th>Altimetria</th><th>FC</th><th>Status</th></tr></thead>
          <tbody id="tbody-atividades-strava">
            ${atividades.map(linhaAtividade).join('')}
          </tbody>
        </table>
      </div>
    </section>`;

  function linhaAtividade(a) {
    const badge = a.statusDedup === 'duplicata'
      ? '<span class="selo selo-amarelo">duplicata ignorada</span>'
      : a.statusDedup === 'principal'
        ? '<span class="selo selo-verde">principal</span>'
        : '';
    return `
      <tr class="${a.statusDedup === 'duplicata' ? 'linha-duplicata' : ''}">
        <td>${a.inicio ? formatDateBR(a.inicio.slice(0, 10)) : '—'}</td>
        <td>${escapeHtml(a.tipo || '—')}</td>
        <td>${numeroBR(a.distancia, 1)}</td>
        <td>${numeroBR(a.duracao, 0)} min</td>
        <td>${a.altimetria ?? '—'} m</td>
        <td>${a.fc ?? '—'}</td>
        <td>${badge}</td>
      </tr>`;
  }

  async function salvarEExibir(novasAtividades) {
    const todasBrutas = [...atividades, ...novasAtividades];
    const dedup = aplicarDeduplicacao(todasBrutas, { janelaMin: 10, tolerancia: 0.10 });
    for (const a of dedup) await dbPut('atividadesStrava', { ...a, athleteId });
    atividades = dedup.sort((a, b) => (b.inicio || '').localeCompare(a.inicio || ''));
    container.querySelector('#tbody-atividades-strava').innerHTML = atividades.map(linhaAtividade).join('');
    const nIgnoradas = atividades.filter((a) => a.statusDedup === 'duplicata').length;
    const statusEl = container.querySelector('#strava-status');
    statusEl.textContent = nIgnoradas > 0 ? `${nIgnoradas} duplicata(s) detectada(s) e ignorada(s) no volume.` : 'Nenhuma duplicata detectada.';
  }

  container.querySelector('#form-strava-config').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    setConfig({ clientId: f.get('clientId'), redirectUri: f.get('redirectUri'), proxyUrl: f.get('proxyUrl') });
    location.reload();
  });

  container.querySelector('#btn-conectar-strava').addEventListener('click', () => {
    location.href = montarUrlAutorizacao(getConfig());
  });

  container.querySelector('#btn-buscar-atividades').addEventListener('click', async () => {
    const token = localStorage.getItem('stravaAccessToken');
    const statusEl = container.querySelector('#strava-status');
    try {
      statusEl.textContent = 'Buscando...';
      const raw = await buscarAtividadesStrava(token);
      const filtradas = raw.filter((a) => TIPOS_ACEITOS.includes(a.type));
      const normalizadas = filtradas.map((a) => normalizarAtividadeStrava(a, athleteId));
      await salvarEExibir(normalizadas);
    } catch (e) {
      statusEl.textContent = `Erro: ${e.message}`;
    }
  });

  container.querySelector('#input-csv-gpx').addEventListener('change', async (ev) => {
    const file = ev.target.files[0];
    if (!file) return;
    const texto = await file.text();
    let importadas = [];
    if (file.name.endsWith('.gpx')) {
      const g = parseGpx(texto);
      if (g) importadas = [g];
    } else {
      importadas = parseCsv(texto);
    }
    await salvarEExibir(importadas.map((a) => ({ ...a, athleteId })));
  });

  if (code && cfg.proxyUrl) {
    const statusEl = container.querySelector('#strava-status');
    statusEl.textContent = 'Trocando código por token...';
    try {
      const tokenData = await trocarCodigoPorToken(cfg, code);
      localStorage.setItem('stravaAccessToken', tokenData.access_token);
      localStorage.setItem('stravaRefreshToken', tokenData.refresh_token || '');
      statusEl.textContent = 'Conectado! Clique em "Buscar Atividades".';
      history.replaceState(null, '', location.pathname + location.hash);
    } catch (e) {
      statusEl.textContent = `Erro na troca de token: ${e.message}`;
    }
  }
}
