import { dbGetAllByIndex } from '../core/db.js';
import { state } from '../core/state.js';
import { listAthletes } from '../core/athlete.js';
import { obterPlano } from './periodizacao.js';
import { seloValidade } from './anamnese.js';
import { numeroBR, contagemRegressiva, formatDateBR, numeroSemanaDoPrograma, todayISO, escapeHtml } from '../core/utils.js';
import * as chartAdherence from '../charts/chartAdherence.js';
import * as chartWeight from '../charts/chartWeight.js';
import * as chartZones from '../charts/chartZones.js';
import * as chartStrength from '../charts/chartStrength.js';
import * as chartBenchmark from '../charts/chartBenchmark.js';
import * as chartFatigue from '../charts/chartFatigue.js';

async function calcularKpis(athlete, plano) {
  const athleteId = athlete.id;
  const [treinos, checkins] = await Promise.all([
    dbGetAllByIndex('treinosExecutados', 'athleteId', athleteId),
    dbGetAllByIndex('checkins', 'athleteId', athleteId),
  ]);

  const semanaAtual = numeroSemanaDoPrograma(athlete.dataInicioPrograma, todayISO()) || 1;
  const semanasConcluidas = plano.semanas.filter((s) => s.numero <= semanaAtual);
  const planejadoAcumulado = semanasConcluidas.reduce((acc, s) => acc + (s.horasPlanejadas || 0), 0);

  const horasPorSemana = {};
  let kmTotal = 0;
  let altimetriaTotal = 0;
  let horasTotal = 0;
  for (const t of treinos) {
    horasTotal += (t.tempo || 0) / 60;
    kmTotal += t.km || 0;
    altimetriaTotal += t.altimetria || 0;
    const semana = numeroSemanaDoPrograma(athlete.dataInicioPrograma, t.data);
    if (semana) horasPorSemana[semana] = (horasPorSemana[semana] || 0) + (t.tempo || 0) / 60;
  }
  const executadoAcumulado = Object.values(horasPorSemana).reduce((a, b) => a + b, 0);
  const aderenciaGeral = planejadoAcumulado > 0 ? (executadoAcumulado / planejadoAcumulado) * 100 : 0;

  const ultimoCheckin = checkins.sort((a, b) => (b.data || '').localeCompare(a.data || ''))[0];
  const faseAtual = plano.semanas.find((s) => s.numero === semanaAtual);

  return {
    aderenciaGeral,
    pesoAtual: ultimoCheckin?.pesoJejum ?? athlete.pesoInicial,
    pesoMeta: athlete.pesoMeta,
    horasTotal, kmTotal, altimetriaTotal,
    semanaAtual, faseAtual,
  };
}

export async function render(container) {
  const athlete = state.athlete;
  const plano = await obterPlano(athlete.id);
  const kpis = await calcularKpis(athlete, plano);

  container.innerHTML = `
    <section class="view">
      <div class="dashboard-header">
        <h1>Dashboard</h1>
        <button id="btn-visao-treinador" class="btn btn-secundario">Visão do Treinador</button>
      </div>

      <div class="kpis-grid">
        <div class="kpi-card">
          <span class="kpi-label">Aderência Geral</span>
          <strong class="kpi-valor">${numeroBR(kpis.aderenciaGeral, 0)}%</strong>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Peso Atual vs. Meta</span>
          <strong class="kpi-valor">${numeroBR(kpis.pesoAtual, 1)} / ${numeroBR(kpis.pesoMeta, 1)} kg</strong>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Volume Acumulado</span>
          <strong class="kpi-valor">${numeroBR(kpis.horasTotal, 1)}h · ${numeroBR(kpis.kmTotal, 0)}km · ${numeroBR(kpis.altimetriaTotal, 0)}m</strong>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Fase / Semana · Caminho da Fé</span>
          <strong class="kpi-valor">S${kpis.semanaAtual} — ${kpis.faseAtual?.faseNome || '—'}</strong>
          <span class="kpi-sub">${contagemRegressiva(athlete.objetivoData)}</span>
        </div>
      </div>

      <div id="area-visao-treinador" class="card" style="display:none;"></div>

      <div class="graficos-grid">
        <div class="card"><h2>1. Planejado vs. Executado</h2><canvas id="g1"></canvas></div>
        <div class="card"><h2>2. Evolução de Peso</h2><canvas id="g2"></canvas></div>
        <div class="card"><h2>3. Distribuição de Intensidade (Z1-Z5)</h2><canvas id="g3"></canvas></div>
        <div class="card"><h2>4. Força e Intervalados</h2><canvas id="g4"></canvas></div>
        <div class="card"><h2>5. Evolução no Benchmark</h2><canvas id="g5"></canvas></div>
        <div class="card"><h2>6. Fadiga vs. Recuperação</h2><canvas id="g6"></canvas></div>
      </div>
    </section>`;

  const ctx = { athleteId: athlete.id, athlete, plano };
  await chartAdherence.montar(container.querySelector('#g1'), ctx);
  await chartWeight.montar(container.querySelector('#g2'), ctx);
  await chartZones.montar(container.querySelector('#g3'), ctx);
  await chartStrength.montar(container.querySelector('#g4'), ctx);
  await chartBenchmark.montar(container.querySelector('#g5'), ctx);
  await chartFatigue.montar(container.querySelector('#g6'), ctx);

  container.querySelector('#btn-visao-treinador').addEventListener('click', async () => {
    const area = container.querySelector('#area-visao-treinador');
    const visivel = area.style.display !== 'none';
    if (visivel) { area.style.display = 'none'; return; }

    const todos = await listAthletes();
    const linhas = await Promise.all(todos.map(async (a) => {
      const planoA = await obterPlano(a.id);
      const k = await calcularKpis(a, planoA);
      const anamneses = await dbGetAllByIndex('anamnese', 'athleteId', a.id);
      const acompanhamentos = await dbGetAllByIndex('acompanhamentoMedico', 'athleteId', a.id);
      const cardio = acompanhamentos.filter((m) => m.tipo === 'cardiologista').sort((x, y) => (y.data || '').localeCompare(x.data || ''))[0];
      const selo = seloValidade(cardio?.data);
      const corAderencia = k.aderenciaGeral >= 90 ? 'verde' : k.aderenciaGeral >= 70 ? 'amarelo' : 'vermelho';
      return `
        <tr>
          <td>${escapeHtml(a.nome)}</td>
          <td><span class="selo selo-${corAderencia}">${numeroBR(k.aderenciaGeral, 0)}%</span></td>
          <td>${numeroBR(k.pesoAtual, 1)} / ${numeroBR(k.pesoMeta, 1)} kg</td>
          <td><span class="selo selo-${selo.cor}">${selo.texto}</span></td>
        </tr>`;
    }));

    area.innerHTML = `
      <h2>Visão do Treinador — Todos os Atletas</h2>
      <table class="tabela-simples">
        <thead><tr><th>Atleta</th><th>Aderência</th><th>Peso Atual/Meta</th><th>Cardiologista</th></tr></thead>
        <tbody>${linhas.join('')}</tbody>
      </table>`;
    area.style.display = 'block';
  });
}
