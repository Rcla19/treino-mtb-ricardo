import { dbGetAllByIndex } from '../core/db.js';
import { state } from '../core/state.js';
import { formatDateBR, numeroBR, escapeHtml } from '../core/utils.js';

function getWhiteLabel() {
  return JSON.parse(localStorage.getItem('whiteLabelConfig') || '{}');
}

export async function gerarRelatorio() {
  const athleteId = state.athleteId;
  const athlete = state.athlete;
  const wl = getWhiteLabel();

  const [anamneses, exames, checkins, benchmarks, treinos] = await Promise.all([
    dbGetAllByIndex('anamnese', 'athleteId', athleteId),
    dbGetAllByIndex('exames', 'athleteId', athleteId),
    dbGetAllByIndex('checkins', 'athleteId', athleteId),
    dbGetAllByIndex('benchmarks', 'athleteId', athleteId),
    dbGetAllByIndex('treinosExecutados', 'athleteId', athleteId),
  ]);

  const anamnese = anamneses[0] || {};
  const ultimoExame = exames.sort((a, b) => (b.dataColeta || '').localeCompare(a.dataColeta || ''))[0];
  const ultimoCheckin = checkins.sort((a, b) => (b.data || '').localeCompare(a.data || ''))[0];
  const bm = benchmarks[0];
  const totalTreinos = treinos.length;
  const kmTotal = treinos.reduce((acc, t) => acc + (t.km || 0), 0);

  const html = `
  <!DOCTYPE html>
  <html lang="pt-BR">
  <head>
    <meta charset="UTF-8">
    <title>Relatório — ${escapeHtml(athlete?.nome || 'Atleta')}</title>
    <style>
      body { font-family: Arial, sans-serif; color: #111; padding: 32px; }
      h1 { font-size: 20px; border-bottom: 2px solid #333; padding-bottom: 8px; }
      h2 { font-size: 15px; margin-top: 24px; color: #2e5090; }
      table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 12px; }
      td, th { border: 1px solid #ccc; padding: 4px 8px; text-align: left; }
      .cabecalho { display: flex; justify-content: space-between; align-items: center; }
      .kpis { display: flex; gap: 24px; margin-top: 12px; }
      .kpis div { text-align: center; }
      .kpis strong { display: block; font-size: 18px; }
    </style>
  </head>
  <body>
    <div class="cabecalho">
      <div><h1>Relatório de Acompanhamento — ${escapeHtml(athlete?.nome || '')}</h1></div>
      <div>${wl.nomeTreinador ? `<strong>${escapeHtml(wl.nomeTreinador)}</strong><br>${escapeHtml(wl.cref || '')}` : ''}</div>
    </div>
    <p>Objetivo: ${escapeHtml(athlete?.objetivoTitulo || '—')} (${athlete?.objetivoData ? formatDateBR(athlete.objetivoData) : '—'})</p>

    <h2>Resumo de Saúde</h2>
    <table>
      <tr><td>Peso Inicial</td><td>${numeroBR(athlete?.pesoInicial, 1)} kg</td></tr>
      <tr><td>Peso Meta</td><td>${numeroBR(athlete?.pesoMeta, 1)} kg</td></tr>
      <tr><td>Peso Atual (último check-in)</td><td>${ultimoCheckin ? numeroBR(ultimoCheckin.pesoJejum, 1) + ' kg (' + formatDateBR(ultimoCheckin.data) + ')' : '—'}</td></tr>
      <tr><td>FC de Repouso Habitual</td><td>${anamnese.fcRepouso ?? '—'}</td></tr>
      <tr><td>Pressão Arterial Basal</td><td>${anamnese.pressaoBasal || '—'}</td></tr>
    </table>

    <h2>Último Exame Laboratorial</h2>
    ${ultimoExame ? `
      <p>Coleta em ${formatDateBR(ultimoExame.dataColeta)}</p>
      <table>
        <tr><th>Marcador</th><th>Valor</th><th>Referência</th></tr>
        ${ultimoExame.marcadores.map((m) => `<tr><td>${escapeHtml(m.nome)}</td><td>${numeroBR(m.valor, 2)} ${escapeHtml(m.unidade)}</td><td>${escapeHtml(m.referenciaLaudo || '—')}</td></tr>`).join('')}
      </table>` : '<p>Nenhum exame registrado.</p>'}

    <h2>Trecho de Referência (Benchmark)</h2>
    ${bm ? `<p>${escapeHtml(bm.nome)} — ${bm.distanciaKm} km / ${bm.elevacaoM} m. Baseline: ${bm.baseline.tempoMin} min (${formatDateBR(bm.baseline.data)}). Repetições registradas: ${bm.repeticoes.length}.</p>` : '<p>Sem benchmark cadastrado.</p>'}

    <h2>Aderência / Volume</h2>
    <div class="kpis">
      <div><strong>${totalTreinos}</strong>Treinos registrados</div>
      <div><strong>${numeroBR(kmTotal, 0)}</strong>Km acumulados</div>
    </div>
  </body>
  </html>`;

  const win = window.open('', '_blank');
  win.document.write(html);
  win.document.close();
  win.onload = () => win.print();
}
