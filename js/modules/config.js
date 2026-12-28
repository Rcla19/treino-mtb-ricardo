import { listAthletes, createAthlete, setActiveAthlete } from '../core/athlete.js';
import { state } from '../core/state.js';
import { exportarBackup, importarBackup } from './backup.js';
import { gerarRelatorio } from './relatorio.js';
import { escapeHtml } from '../core/utils.js';

function getWhiteLabel() {
  return JSON.parse(localStorage.getItem('whiteLabelConfig') || '{}');
}
function setWhiteLabel(cfg) {
  localStorage.setItem('whiteLabelConfig', JSON.stringify(cfg));
}

export async function render(container) {
  const athletes = await listAthletes();
  const wl = getWhiteLabel();

  container.innerHTML = `
    <section class="view">
      <h1>Configurações</h1>

      <div class="card">
        <h2>Atletas</h2>
        <table class="tabela-simples">
          <thead><tr><th>Nome</th><th>Objetivo</th><th></th></tr></thead>
          <tbody>
            ${athletes.map((a) => `
              <tr>
                <td>${escapeHtml(a.nome)}</td>
                <td>${escapeHtml(a.objetivoTitulo || '—')}</td>
                <td><button class="btn btn-secundario btn-selecionar-atleta" data-id="${a.id}" ${a.id === state.athleteId ? 'disabled' : ''}>
                  ${a.id === state.athleteId ? 'Ativo' : 'Selecionar'}</button></td>
              </tr>`).join('')}
          </tbody>
        </table>
        <form id="form-novo-atleta" class="form-grid">
          <label class="campo"><span>Nome do novo atleta</span><input type="text" name="nome" required></label>
          <div class="form-actions campo-full"><button type="submit" class="btn btn-primary">+ Adicionar Atleta</button></div>
        </form>
      </div>

      <div class="card">
        <h2>Identidade do Relatório (White-Label)</h2>
        <form id="form-white-label" class="form-grid">
          <label class="campo"><span>Nome do Treinador</span><input type="text" name="nomeTreinador" value="${escapeHtml(wl.nomeTreinador || '')}"></label>
          <label class="campo"><span>CREF</span><input type="text" name="cref" value="${escapeHtml(wl.cref || '')}"></label>
          <div class="form-actions campo-full"><button type="submit" class="btn btn-secundario">Salvar</button></div>
        </form>
        <button id="btn-gerar-relatorio" class="btn btn-primary">Gerar Relatório Resumo (PDF/Impressão)</button>
      </div>

      <div class="card">
        <h2>Backup</h2>
        <button id="btn-exportar-backup" class="btn btn-secundario">Exportar Backup (.json)</button>
        <label class="btn btn-secundario" style="display:inline-block; cursor:pointer;">
          Importar Backup (.json)
          <input type="file" id="input-importar-backup" accept="application/json" style="display:none;">
        </label>
        <span id="backup-status" class="status-msg"></span>
      </div>
    </section>`;

  container.querySelectorAll('.btn-selecionar-atleta').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await setActiveAthlete(Number(btn.dataset.id));
      location.reload();
    });
  });

  container.querySelector('#form-novo-atleta').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const nome = new FormData(ev.target).get('nome');
    const novo = await createAthlete({ nome });
    await setActiveAthlete(novo.id);
    location.reload();
  });

  container.querySelector('#form-white-label').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    setWhiteLabel({ nomeTreinador: f.get('nomeTreinador'), cref: f.get('cref') });
  });

  container.querySelector('#btn-gerar-relatorio').addEventListener('click', () => gerarRelatorio());
  container.querySelector('#btn-exportar-backup').addEventListener('click', () => exportarBackup());
  container.querySelector('#input-importar-backup').addEventListener('change', async (ev) => {
    const file = ev.target.files[0];
    if (!file) return;
    await importarBackup(file);
    container.querySelector('#backup-status').textContent = 'Backup importado! Recarregando...';
    setTimeout(() => location.reload(), 1000);
  });
}
