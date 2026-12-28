import { dbGetAllByIndex } from '../core/db.js';
import { formatDateBR, numeroSemanaDoPrograma } from '../core/utils.js';

function semanasDeDescarga(plano) {
  const descarga = new Set();
  for (const fase of new Set(plano.semanas.map((s) => s.faseId))) {
    const semanasFase = plano.semanas.filter((s) => s.faseId === fase);
    const ciclo = semanasFase[0]?.ciclo;
    if (!ciclo) continue;
    const intervalo = ciclo === '3:1' ? 4 : ciclo === '2:1' ? 3 : null;
    if (!intervalo) continue;
    semanasFase.forEach((s, i) => {
      if ((i + 1) % intervalo === 0) descarga.add(s.numero);
    });
  }
  return descarga;
}

export async function montar(canvas, { athleteId, athlete, plano }) {
  const checkins = (await dbGetAllByIndex('checkins', 'athleteId', athleteId))
    .sort((a, b) => a.data.localeCompare(b.data));
  const descarga = semanasDeDescarga(plano);

  const labels = checkins.map((c) => formatDateBR(c.data));
  const fcRepouso = checkins.map((c) => c.fcRepouso ?? null);
  const disposicao = checkins.map((c) => c.disposicao ?? null);
  const marcaDescarga = checkins.map((c) => {
    const semana = numeroSemanaDoPrograma(athlete.dataInicioPrograma, c.data);
    return semana && descarga.has(semana) ? 1 : 0;
  });

  if (canvas._chart) canvas._chart.destroy();
  canvas._chart = new window.Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { type: 'bar', label: 'Semana de descarga', data: marcaDescarga, backgroundColor: 'rgba(255,255,255,0.08)', yAxisID: 'y2', barPercentage: 1, categoryPercentage: 1 },
        { type: 'line', label: 'FC de Repouso (bpm)', data: fcRepouso, borderColor: '#f74f6a', yAxisID: 'y', tension: 0.3, spanGaps: true },
        { type: 'line', label: 'Disposição (1-10)', data: disposicao, borderColor: '#4ff79d', yAxisID: 'y1', tension: 0.3, spanGaps: true },
      ],
    },
    options: {
      plugins: { legend: { labels: { color: '#cfd8e3' } } },
      scales: {
        x: { ticks: { color: '#9aa7b8', autoSkip: true, maxTicksLimit: 10 }, grid: { display: false } },
        y: { position: 'left', ticks: { color: '#f74f6a' }, grid: { color: 'rgba(255,255,255,0.05)' } },
        y1: { position: 'right', min: 0, max: 10, ticks: { color: '#4ff79d' }, grid: { display: false } },
        y2: { display: false, min: 0, max: 1 },
      },
    },
  });
}
