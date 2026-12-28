import { dbGetAllByIndex } from '../core/db.js';
import { numeroSemanaDoPrograma } from '../core/utils.js';

function corSemaforo(pct) {
  if (pct >= 90 && pct <= 110) return '#4ff79d';
  if (pct < 70 || pct > 115) return '#f74f6a';
  return '#f7b24f';
}

export async function montar(canvas, { athleteId, athlete, plano }) {
  const treinos = await dbGetAllByIndex('treinosExecutados', 'athleteId', athleteId);
  const horasPorSemana = new Array(33).fill(0);

  for (const t of treinos) {
    const semana = numeroSemanaDoPrograma(athlete.dataInicioPrograma, t.data);
    if (semana) horasPorSemana[semana] += (t.tempo || 0) / 60;
  }

  const labels = plano.semanas.map((s) => `S${s.numero}`);
  const planejado = plano.semanas.map((s) => s.horasPlanejadas || 0);
  const executado = plano.semanas.map((s) => Number(horasPorSemana[s.numero].toFixed(1)));
  const cores = plano.semanas.map((s, i) => {
    const plan = planejado[i] || 1;
    return corSemaforo((executado[i] / plan) * 100);
  });

  if (canvas._chart) canvas._chart.destroy();
  canvas._chart = new window.Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Planejado (h)', data: planejado, backgroundColor: 'rgba(255,255,255,0.15)' },
        { label: 'Executado (h)', data: executado, backgroundColor: cores },
      ],
    },
    options: {
      plugins: { legend: { labels: { color: '#cfd8e3' } } },
      scales: {
        x: { ticks: { color: '#9aa7b8', autoSkip: true, maxTicksLimit: 16 }, grid: { display: false } },
        y: { ticks: { color: '#9aa7b8' }, grid: { color: 'rgba(255,255,255,0.05)' } },
      },
    },
  });
}
