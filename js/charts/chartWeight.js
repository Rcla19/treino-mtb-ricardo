import { dbGetAllByIndex } from '../core/db.js';
import { mediaMovel, formatDateBR } from '../core/utils.js';

let metasTemplateCache = null;
async function getMetasTemplate() {
  if (metasTemplateCache) return metasTemplateCache;
  const resp = await fetch('./data/templates/metas-peso.json');
  metasTemplateCache = await resp.json();
  return metasTemplateCache;
}

export async function montar(canvas, { athleteId, athlete }) {
  const checkins = (await dbGetAllByIndex('checkins', 'athleteId', athleteId))
    .filter((c) => c.pesoJejum)
    .sort((a, b) => a.data.localeCompare(b.data));

  const labels = checkins.map((c) => formatDateBR(c.data));
  const pesos = checkins.map((c) => c.pesoJejum);
  const movel = mediaMovel(pesos, 7);

  let metaPorData = [];
  if (athlete?.pesoInicial && athlete?.pesoMeta && checkins.length) {
    const tpl = await getMetasTemplate();
    const perdaTotal = athlete.pesoInicial - athlete.pesoMeta;
    metaPorData = labels.map((_, i) => {
      const fracaoMes = Math.min(1, (i / Math.max(1, labels.length - 1)) * tpl.duracaoMeses) / tpl.duracaoMeses;
      const idxMes = Math.min(tpl.fracoesAcumuladas.length - 1, Math.floor(fracaoMes * tpl.fracoesAcumuladas.length));
      const fracao = tpl.fracoesAcumuladas[idxMes] || 0;
      return Number((athlete.pesoInicial - perdaTotal * fracao).toFixed(1));
    });
  }

  if (canvas._chart) canvas._chart.destroy();
  canvas._chart = new window.Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: 'Peso (média móvel 7d)', data: movel, borderColor: '#4f9df7', tension: 0.3, pointRadius: 0 },
        ...(metaPorData.length ? [{ label: 'Meta', data: metaPorData, borderColor: '#f7b24f', borderDash: [6, 4], pointRadius: 0 }] : []),
      ],
    },
    options: {
      plugins: { legend: { labels: { color: '#cfd8e3' } } },
      scales: {
        x: { ticks: { color: '#9aa7b8', autoSkip: true, maxTicksLimit: 10 }, grid: { display: false } },
        y: { ticks: { color: '#9aa7b8' }, grid: { color: 'rgba(255,255,255,0.05)' } },
      },
    },
  });
}
