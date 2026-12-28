import { dbGetAllByIndex } from '../core/db.js';
import { fcZona, resolverFcMax } from '../core/utils.js';

const CORES_ZONA = { Z1: '#4fa0f7', Z2: '#4ff79d', Z3: '#f7e34f', Z4: '#f7b24f', Z5: '#f74f6a' };

export async function montar(canvas, { athleteId, athlete }) {
  const [treinos, acompanhamentos] = await Promise.all([
    dbGetAllByIndex('treinosExecutados', 'athleteId', athleteId),
    dbGetAllByIndex('acompanhamentoMedico', 'athleteId', athleteId),
  ]);
  const ergo = acompanhamentos.filter((a) => a.tipo === 'ergometrico').sort((a, b) => (b.data || '').localeCompare(a.data || ''))[0];
  const fcMax = resolverFcMax(ergo?.fcMaxObtida, athlete?.nascimento);

  const bikeComFc = treinos.filter((t) => t.tipo === 'bike' && t.fcMedia);
  const porMes = {};
  for (const t of bikeComFc) {
    const mes = t.data.slice(0, 7);
    const zona = fcZona(t.fcMedia, fcMax);
    porMes[mes] = porMes[mes] || { Z1: 0, Z2: 0, Z3: 0, Z4: 0, Z5: 0 };
    porMes[mes][zona] += t.tempo || 0;
  }

  const meses = Object.keys(porMes).sort();
  const zonas = ['Z1', 'Z2', 'Z3', 'Z4', 'Z5'];
  const datasets = zonas.map((z) => ({
    label: z,
    backgroundColor: CORES_ZONA[z],
    data: meses.map((m) => {
      const total = zonas.reduce((acc, zz) => acc + porMes[m][zz], 0) || 1;
      return Number(((porMes[m][z] / total) * 100).toFixed(1));
    }),
  }));

  if (canvas._chart) canvas._chart.destroy();
  canvas._chart = new window.Chart(canvas, {
    type: 'bar',
    data: { labels: meses, datasets },
    options: {
      plugins: { legend: { labels: { color: '#cfd8e3' } } },
      scales: {
        x: { stacked: true, ticks: { color: '#9aa7b8' }, grid: { display: false } },
        y: { stacked: true, max: 100, ticks: { color: '#9aa7b8' }, grid: { color: 'rgba(255,255,255,0.05)' } },
      },
    },
  });
}
