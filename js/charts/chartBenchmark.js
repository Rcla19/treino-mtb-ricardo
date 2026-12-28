import { dbGetAllByIndex } from '../core/db.js';
import { formatDateBR } from '../core/utils.js';

export async function montar(canvas, { athleteId }) {
  const benchmarks = await dbGetAllByIndex('benchmarks', 'athleteId', athleteId);
  const bm = benchmarks[0];
  if (!bm) return;

  const pontos = [{ data: bm.baseline.data, tempoMin: bm.baseline.tempoMin }, ...bm.repeticoes]
    .sort((a, b) => a.data.localeCompare(b.data));

  if (canvas._chart) canvas._chart.destroy();
  canvas._chart = new window.Chart(canvas, {
    type: 'line',
    data: {
      labels: pontos.map((p) => formatDateBR(p.data)),
      datasets: [{ label: `${bm.nome} — tempo (min)`, data: pontos.map((p) => p.tempoMin), borderColor: '#4ff79d', tension: 0.3 }],
    },
    options: {
      plugins: { legend: { labels: { color: '#cfd8e3' } } },
      scales: {
        x: { ticks: { color: '#9aa7b8' }, grid: { display: false } },
        y: { ticks: { color: '#9aa7b8' }, grid: { color: 'rgba(255,255,255,0.05)' } },
      },
    },
  });
}
