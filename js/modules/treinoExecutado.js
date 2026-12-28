import { dbGetAllByIndex, dbAdd } from '../core/db.js';
import { state } from '../core/state.js';
import { todayISO, formatDateBR, numeroBR } from '../core/utils.js';

export async function render(container) {
  const athleteId = state.athleteId;
  const treinos = (await dbGetAllByIndex('treinosExecutados', 'athleteId', athleteId))
    .sort((a, b) => (b.data || '').localeCompare(a.data || ''));

  container.innerHTML = `
    <section class="view">
      <h1>Registro Pós-Treino</h1>

      <form id="form-treino" class="form-grid card">
        <label class="campo">
          <span>Data</span>
          <input type="date" name="data" value="${todayISO()}" required>
        </label>
        <label class="campo">
          <span>Tipo</span>
          <select name="tipo">
            <option value="bike">Bike</option>
            <option value="academia">Academia</option>
          </select>
        </label>
        <label class="campo">
          <span>Tempo (min)</span>
          <input type="number" name="tempo">
        </label>
        <label class="campo">
          <span>Distância (km)</span>
          <input type="number" step="0.1" name="km">
        </label>
        <label class="campo">
          <span>Altimetria (m)</span>
          <input type="number" name="altimetria">
        </label>
        <label class="campo">
          <span>FC média (bpm)</span>
          <input type="number" name="fcMedia">
        </label>
        <label class="campo campo-full">
          <span>Cargas (academia) — ex.: "Agachamento 60kg 4x8; Supino 40kg 3x10"</span>
          <input type="text" name="cargas">
        </label>
        <label class="campo campo-full">
          <span>Observações / Sensação</span>
          <textarea name="observacoes" rows="2"></textarea>
        </label>
        <div class="form-actions campo-full">
          <button type="submit" class="btn btn-primary">Registrar Treino</button>
          <span id="treino-status" class="status-msg"></span>
        </div>
      </form>

      <div class="card">
        <h2>Últimos treinos</h2>
        <table class="tabela-simples">
          <thead><tr><th>Data</th><th>Tipo</th><th>Tempo</th><th>Km</th><th>Altimetria</th><th>FC méd.</th><th>Origem</th></tr></thead>
          <tbody>
            ${treinos.slice(0, 30).map((t) => `
              <tr>
                <td>${formatDateBR(t.data)}</td>
                <td>${t.tipo}</td>
                <td>${t.tempo ?? '—'} min</td>
                <td>${numeroBR(t.km, 1)}</td>
                <td>${t.altimetria ?? '—'} m</td>
                <td>${t.fcMedia ?? '—'}</td>
                <td>${t.origem || 'manual'}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </section>`;

  container.querySelector('#form-treino').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    await dbAdd('treinosExecutados', {
      athleteId,
      data: f.get('data'),
      tipo: f.get('tipo'),
      tempo: parseFloat(f.get('tempo')) || null,
      km: parseFloat(f.get('km')) || null,
      altimetria: parseFloat(f.get('altimetria')) || null,
      fcMedia: parseFloat(f.get('fcMedia')) || null,
      cargas: f.get('cargas') || '',
      observacoes: f.get('observacoes') || '',
      origem: 'manual',
      criadoEm: new Date().toISOString(),
    });
    const statusEl = container.querySelector('#treino-status');
    statusEl.textContent = 'Registrado!';
    setTimeout(() => location.reload(), 600);
  });
}
