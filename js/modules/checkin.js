import { dbGetAllByIndex, dbAdd } from '../core/db.js';
import { state } from '../core/state.js';
import { todayISO, formatDateBR, numeroBR } from '../core/utils.js';

export async function render(container) {
  const athleteId = state.athleteId;
  const checkins = (await dbGetAllByIndex('checkins', 'athleteId', athleteId))
    .sort((a, b) => (b.data || '').localeCompare(a.data || ''));

  container.innerHTML = `
    <section class="view">
      <h1>Check-in Diário</h1>

      <form id="form-checkin" class="form-grid card">
        <label class="campo">
          <span>Data</span>
          <input type="date" name="data" value="${todayISO()}" required>
        </label>
        <label class="campo">
          <span>Peso em jejum (kg)</span>
          <input type="number" step="0.1" name="pesoJejum" required>
        </label>
        <label class="campo">
          <span>FC de repouso (bpm)</span>
          <input type="number" name="fcRepouso">
        </label>
        <label class="campo">
          <span>Horas de sono</span>
          <input type="number" step="0.5" name="horasSono">
        </label>
        <label class="campo">
          <span>Qualidade do sono (1-10)</span>
          <input type="number" min="1" max="10" name="qualidadeSono">
        </label>
        <label class="campo">
          <span>Disposição / Estresse (1-10)</span>
          <input type="number" min="1" max="10" name="disposicao">
        </label>
        <label class="campo">
          <span>Dor muscular (1-10)</span>
          <input type="number" min="1" max="10" name="dorMuscular">
        </label>
        <div class="form-actions campo-full">
          <button type="submit" class="btn btn-primary">Registrar Check-in</button>
          <span id="checkin-status" class="status-msg"></span>
        </div>
      </form>

      <div class="card">
        <h2>Últimos registros</h2>
        <table class="tabela-simples">
          <thead><tr><th>Data</th><th>Peso</th><th>FC rep.</th><th>Sono</th><th>Disposição</th><th>Dor</th></tr></thead>
          <tbody>
            ${checkins.slice(0, 20).map((c) => `
              <tr>
                <td>${formatDateBR(c.data)}</td>
                <td>${numeroBR(c.pesoJejum, 1)} kg</td>
                <td>${c.fcRepouso ?? '—'}</td>
                <td>${c.horasSono ?? '—'}h (${c.qualidadeSono ?? '—'})</td>
                <td>${c.disposicao ?? '—'}</td>
                <td>${c.dorMuscular ?? '—'}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </section>`;

  container.querySelector('#form-checkin').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    await dbAdd('checkins', {
      athleteId,
      data: f.get('data'),
      pesoJejum: parseFloat(f.get('pesoJejum')),
      fcRepouso: parseFloat(f.get('fcRepouso')) || null,
      horasSono: parseFloat(f.get('horasSono')) || null,
      qualidadeSono: parseFloat(f.get('qualidadeSono')) || null,
      disposicao: parseFloat(f.get('disposicao')) || null,
      dorMuscular: parseFloat(f.get('dorMuscular')) || null,
      criadoEm: new Date().toISOString(),
    });
    const statusEl = container.querySelector('#checkin-status');
    statusEl.textContent = 'Registrado!';
    setTimeout(() => location.reload(), 600);
  });
}
