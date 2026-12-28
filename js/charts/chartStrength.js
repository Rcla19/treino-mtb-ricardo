import { dbGetAllByIndex } from '../core/db.js';
import { formatDateBR } from '../core/utils.js';

function extrairPrimeiraCarga(texto) {
  if (!texto) return null;
  const m = texto.match(/(\d+(?:[.,]\d+)?)\s*kg/i);
  return m ? parseFloat(m[1].replace(',', '.')) : null;
}

function isQuartaFeira(dataISO) {
  return new Date(`${dataISO}T12:00:00`).getDay() === 3;
}

export async function montar(canvas, { athleteId }) {
  const treinos = (await dbGetAllByIndex('treinosExecutados', 'athleteId', athleteId))
    .sort((a, b) => a.data.localeCompare(b.data));

  const academia = treinos
    .filter((t) => t.tipo === 'academia' && extrairPrimeiraCarga(t.cargas) !== null)
    .map((t) => ({ data: t.data, carga: extrairPrimeiraCarga(t.cargas) }));

  const intervalados = treinos
    .filter((t) => t.tipo === 'bike' && isQuartaFeira(t.data) && t.fcMedia)
    .map((t) => ({ data: t.data, fc: t.fcMedia }));

  const labels = [...new Set([...academia.map((a) => a.data), ...intervalados.map((i) => i.data)])].sort();

  if (canvas._chart) canvas._chart.destroy();
  canvas._chart = new window.Chart(canvas, {
    type: 'line',
    data: {
      labels: labels.map(formatDateBR),
      datasets: [
        {
          label: 'Carga Academia (kg, 1ª carga registrada)',
          data: labels.map((d) => academia.find((a) => a.data === d)?.carga ?? null),
          borderColor: '#f7b24f', yAxisID: 'y', spanGaps: true,
        },
        {
          label: 'FC média — Intervalado de Quarta (bpm)',
          data: labels.map((d) => intervalados.find((i) => i.data === d)?.fc ?? null),
          borderColor: '#4f9df7', yAxisID: 'y1', spanGaps: true,
        },
      ],
    },
    options: {
      plugins: { legend: { labels: { color: '#cfd8e3' } } },
      scales: {
        x: { ticks: { color: '#9aa7b8', autoSkip: true, maxTicksLimit: 10 }, grid: { display: false } },
        y: { position: 'left', ticks: { color: '#f7b24f' }, grid: { color: 'rgba(255,255,255,0.05)' } },
        y1: { position: 'right', ticks: { color: '#4f9df7' }, grid: { display: false } },
      },
    },
  });
}
