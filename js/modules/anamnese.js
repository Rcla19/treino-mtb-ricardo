import { dbGetAllByIndex, dbPut } from '../core/db.js';
import { state, setState } from '../core/state.js';
import { updateAthlete } from '../core/athlete.js';
import { todayISO, diasEntre, formatDateBR, escapeHtml } from '../core/utils.js';

export function seloValidade(dataISO) {
  if (!dataISO) return { cor: 'vermelho', texto: 'Sem registro' };
  const dias = diasEntre(dataISO, todayISO());
  if (dias <= 365) return { cor: 'verde', texto: `Em dia (${formatDateBR(dataISO)})` };
  if (dias <= 425) return { cor: 'amarelo', texto: `Vencendo (${formatDateBR(dataISO)})` };
  return { cor: 'vermelho', texto: `Vencido (${formatDateBR(dataISO)})` };
}

async function loadAnamnese(athleteId) {
  const all = await dbGetAllByIndex('anamnese', 'athleteId', athleteId);
  return all.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0] || null;
}

async function loadMedico(athleteId, tipo) {
  const all = await dbGetAllByIndex('acompanhamentoMedico', 'athleteId', athleteId);
  return all.filter((m) => m.tipo === tipo).sort((a, b) => (b.data || '').localeCompare(a.data || ''))[0] || null;
}

function campoTexto(id, label, value = '', type = 'text', extra = '') {
  return `
    <label class="campo">
      <span>${label}</span>
      <input id="${id}" name="${id}" type="${type}" value="${escapeHtml(value ?? '')}" ${extra}>
    </label>`;
}

function campoArea(id, label, value = '') {
  return `
    <label class="campo campo-full">
      <span>${label}</span>
      <textarea id="${id}" name="${id}" rows="2">${escapeHtml(value ?? '')}</textarea>
    </label>`;
}

export async function render(container) {
  const athleteId = state.athleteId;
  const athlete = state.athlete;
  const anamnese = await loadAnamnese(athleteId);
  const cardio = await loadMedico(athleteId, 'cardiologista');
  const ergo = await loadMedico(athleteId, 'ergometrico');

  const seloCardio = seloValidade(cardio?.data);
  const seloErgo = seloValidade(ergo?.data);

  const a = anamnese || {};

  container.innerHTML = `
    <section class="view">
      <h1>Anamnese e Perfil Clínico</h1>

      <div class="alertas-validade">
        <span class="selo selo-${seloCardio.cor}">Cardiologista: ${seloCardio.texto}</span>
        <span class="selo selo-${seloErgo.cor}">Teste Ergométrico: ${seloErgo.texto}</span>
      </div>

      <form id="form-anamnese" class="form-grid card">
        <h2>Dados Biométricos</h2>
        ${campoTexto('nome', 'Nome', athlete?.nome || '')}
        ${campoTexto('nascimento', 'Data de Nascimento', athlete?.nascimento || '', 'date')}
        ${campoTexto('altura', 'Altura (m)', athlete?.altura || '', 'number', 'step="0.01" min="1" max="2.5"')}
        ${campoTexto('pesoInicial', 'Peso Inicial (kg)', athlete?.pesoInicial ?? '', 'number', 'step="0.1" min="30" max="250" required')}
        ${campoTexto('pesoMeta', 'Peso Meta (kg)', athlete?.pesoMeta ?? '', 'number', 'step="0.1" min="30" max="250" required')}
        ${campoTexto('circunferenciaAbdominal', 'Circunferência Abdominal (cm)', a.circunferenciaAbdominal ?? '', 'number', 'step="0.1"')}
        ${campoTexto('fcRepouso', 'FC de Repouso Habitual (bpm)', a.fcRepouso ?? '', 'number')}
        ${campoTexto('pressaoBasal', 'Pressão Arterial Basal (ex.: 120/80)', a.pressaoBasal ?? '')}

        <h2>Histórico Clínico</h2>
        ${campoArea('doencasCronicas', 'Doenças Crônicas / Condições', a.doencasCronicas ?? '')}
        ${campoArea('medicamentos', 'Medicamentos em Uso', a.medicamentos ?? '')}
        ${campoArea('historicoLesoes', 'Histórico de Cirurgias / Lesões Articulares (joelhos, lombar, ombros, quadril)', a.historicoLesoes ?? '')}
        ${campoArea('alergias', 'Alergias / Restrições', a.alergias ?? '')}

        <h2>Estilo de Vida</h2>
        ${campoTexto('nivelEstresse', 'Nível de Estresse Profissional (1-10)', a.nivelEstresse ?? '', 'number', 'min="1" max="10"')}
        ${campoTexto('horasSono', 'Média de Horas de Sono', a.horasSono ?? '', 'number', 'step="0.5"')}
        ${campoArea('habitos', 'Hábitos (álcool, fumo, alimentação, etc.)', a.habitos ?? '')}

        <h2>Acompanhamento Médico</h2>
        ${campoTexto('cardioData', 'Data da última consulta com Cardiologista', cardio?.data ?? '', 'date')}
        ${campoTexto('cardioMedico', 'Nome do Cardiologista', cardio?.medico ?? '')}
        ${campoArea('cardioObs', 'Observações / Liberação para esforço intenso', cardio?.observacoes ?? '')}
        ${campoTexto('ergoData', 'Data do último Teste Ergométrico/Ergoespirométrico', ergo?.data ?? '', 'date')}
        ${campoTexto('ergoFcMax', 'FC Máxima obtida no teste (bpm)', ergo?.fcMaxObtida ?? '', 'number')}

        <div class="form-actions campo-full">
          <button type="submit" class="btn btn-primary">Salvar Anamnese</button>
          <span id="anamnese-status" class="status-msg"></span>
        </div>
      </form>
    </section>`;

  container.querySelector('#form-anamnese').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const get = (k) => f.get(k);

    const updatedAthlete = {
      ...athlete,
      nome: get('nome'),
      nascimento: get('nascimento'),
      altura: parseFloat(get('altura')) || null,
      pesoInicial: parseFloat(get('pesoInicial')) || null,
      pesoMeta: parseFloat(get('pesoMeta')) || null,
    };
    await updateAthlete(updatedAthlete);
    setState({ athlete: updatedAthlete });

    const anamneseRecord = {
      ...(anamnese || {}),
      athleteId,
      circunferenciaAbdominal: parseFloat(get('circunferenciaAbdominal')) || null,
      fcRepouso: parseFloat(get('fcRepouso')) || null,
      pressaoBasal: get('pressaoBasal'),
      doencasCronicas: get('doencasCronicas'),
      medicamentos: get('medicamentos'),
      historicoLesoes: get('historicoLesoes'),
      alergias: get('alergias'),
      nivelEstresse: parseFloat(get('nivelEstresse')) || null,
      horasSono: parseFloat(get('horasSono')) || null,
      habitos: get('habitos'),
      updatedAt: new Date().toISOString(),
    };
    await dbPut('anamnese', anamneseRecord);

    if (get('cardioData')) {
      // put() aciona o autoIncrement quando o registro é novo (sem "id"), e atualiza quando já existe.
      await dbPut('acompanhamentoMedico', {
        ...(cardio || {}),
        athleteId,
        tipo: 'cardiologista',
        data: get('cardioData'),
        medico: get('cardioMedico'),
        observacoes: get('cardioObs'),
      });
    }
    if (get('ergoData')) {
      await dbPut('acompanhamentoMedico', {
        ...(ergo || {}),
        athleteId,
        tipo: 'ergometrico',
        data: get('ergoData'),
        fcMaxObtida: parseFloat(get('ergoFcMax')) || null,
      });
    }

    const statusEl = container.querySelector('#anamnese-status');
    statusEl.textContent = 'Salvo com sucesso.';
    setTimeout(() => { statusEl.textContent = ''; }, 3000);
  });
}
