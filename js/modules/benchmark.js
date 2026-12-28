import { dbGetAllByIndex, dbAdd, dbPut } from '../core/db.js';
import { state } from '../core/state.js';
import { formatDateBR, numeroBR, escapeHtml } from '../core/utils.js';

async function carregarOuCriarBenchmarkBase(athleteId) {
  const existentes = await dbGetAllByIndex('benchmarks', 'athleteId', athleteId);
  if (existentes.length > 0) return existentes;
  const base = {
    athleteId,
    nome: 'Subida de Referência (a nomear)',
    distanciaKm: 3.5,
    elevacaoM: 176,
    baseline: { data: '2026-12-22', tempoMin: 29, velMediaKmh: 7.2, esforco: 92, fcMedia: null },
    repeticoes: [],
  };
  const id = await dbAdd('benchmarks', base);
  return [{ ...base, id }];
}

export async function render(container) {
  const athleteId = state.athleteId;
  const benchmarks = await carregarOuCriarBenchmarkBase(athleteId);
  const bm = benchmarks[0];

  container.innerHTML = `
    <section class="view">
      <h1>Trecho de Referência (Benchmark)</h1>

      <div class="card">
        <form id="form-nome-benchmark" class="form-grid">
          <label class="campo campo-full">
            <span>Nome do trecho</span>
            <input type="text" name="nome" value="${escapeHtml(bm.nome)}">
          </label>
          <div class="form-actions campo-full"><button type="submit" class="btn btn-secundario">Salvar Nome</button></div>
        </form>
        <div class="kpis-benchmark">
          <div><strong>${bm.distanciaKm} km</strong><span>Distância</span></div>
          <div><strong>${bm.elevacaoM} m</strong><span>Elevação</span></div>
          <div><strong>${bm.baseline.tempoMin} min</strong><span>Baseline (${formatDateBR(bm.baseline.data)})</span></div>
          <div><strong>${bm.baseline.velMediaKmh} km/h</strong><span>Vel. média base</span></div>
          <div><strong>${bm.baseline.esforco}</strong><span>Esforço relativo base</span></div>
        </div>
      </div>

      <div class="card">
        <h2>Registrar nova repetição</h2>
        <form id="form-repeticao" class="form-grid">
          <label class="campo"><span>Data</span><input type="date" name="data" required></label>
          <label class="campo"><span>Tempo (min)</span><input type="number" step="0.1" name="tempoMin" required></label>
          <label class="campo"><span>Velocidade média (km/h)</span><input type="number" step="0.1" name="velMediaKmh"></label>
          <label class="campo"><span>Esforço relativo</span><input type="number" name="esforco"></label>
          <label class="campo"><span>FC média (bpm)</span><input type="number" name="fcMedia"></label>
          <div class="form-actions campo-full"><button type="submit" class="btn btn-primary">Registrar</button></div>
        </form>
      </div>

      <div class="card">
        <h2>Evolução</h2>
        <canvas id="chart-benchmark" height="260"></canvas>
        <table class="tabela-simples">
          <thead><tr><th>Data</th><th>Tempo</th><th>Vel. média</th><th>Esforço</th><th>FC méd.</th><th>Δ vs. baseline</th></tr></thead>
          <tbody>
            <tr class="linha-baseline">
              <td>${formatDateBR(bm.baseline.data)}</td>
              <td>${bm.baseline.tempoMin} min</td>
              <td>${bm.baseline.velMediaKmh} km/h</td>
              <td>${bm.baseline.esforco}</td>
              <td>${bm.baseline.fcMedia ?? '—'}</td>
              <td>baseline</td>
            </tr>
            ${bm.repeticoes.map((r) => `
              <tr>
                <td>${formatDateBR(r.data)}</td>
                <td>${numeroBR(r.tempoMin, 1)} min</td>
                <td>${numeroBR(r.velMediaKmh, 1)} km/h</td>
                <td>${r.esforco ?? '—'}</td>
                <td>${r.fcMedia ?? '—'}</td>
                <td>${numeroBR(r.tempoMin - bm.baseline.tempoMin, 1)} min</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </section>`;

  container.querySelector('#form-nome-benchmark').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    bm.nome = new FormData(ev.target).get('nome');
    await dbPut('benchmarks', bm);
  });

  container.querySelector('#form-repeticao').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    bm.repeticoes.push({
      data: f.get('data'),
      tempoMin: parseFloat(f.get('tempoMin')),
      velMediaKmh: parseFloat(f.get('velMediaKmh')) || null,
      esforco: parseFloat(f.get('esforco')) || null,
      fcMedia: parseFloat(f.get('fcMedia')) || null,
    });
    await dbPut('benchmarks', bm);
    location.reload();
  });

  const canvas = container.querySelector('#chart-benchmark');
  const pontos = [{ data: bm.baseline.data, tempoMin: bm.baseline.tempoMin }, ...bm.repeticoes]
    .sort((a, b) => a.data.localeCompare(b.data));
  // eslint-disable-next-line no-new
  new window.Chart(canvas, {
    type: 'line',
    data: {
      labels: pontos.map((p) => formatDateBR(p.data)),
      datasets: [{ label: 'Tempo no trecho (min)', data: pontos.map((p) => p.tempoMin), borderColor: '#4f9df7', tension: 0.3 }],
    },
    options: {
      plugins: { legend: { labels: { color: '#cfd8e3' } } },
      scales: {
        x: { ticks: { color: '#9aa7b8' }, grid: { color: 'rgba(255,255,255,0.05)' } },
        y: { reverse: false, ticks: { color: '#9aa7b8' }, grid: { color: 'rgba(255,255,255,0.05)' } },
      },
    },
  });
}
