import { dbGetAllByIndex, dbAdd, dbPut } from '../core/db.js';
import { state } from '../core/state.js';
import { escapeHtml } from '../core/utils.js';

let templateCache = null;
async function getTemplate() {
  if (templateCache) return templateCache;
  const resp = await fetch('./data/templates/periodizacao-8meses.json');
  templateCache = await resp.json();
  return templateCache;
}

function faseDaSemana(template, semana) {
  return template.fases.find((f) => semana >= f.semanaInicio && semana <= f.semanaFim);
}

function quartaFeiraDaSemana(template, semana, fase) {
  if (fase.id === 1) return template.quartaFeiraPorFase['1'];
  if (fase.id === 2) return semana % 2 === 0 ? template.quartaFeiraPorFase['2_par'] : template.quartaFeiraPorFase['2_impar'];
  if (fase.id === 3) return template.quartaFeiraPorFase['3'];
  return template.quartaFeiraPorFase['4'];
}

function sabadoDaSemana(template, fase) {
  return template.sabadoPorFase[String(fase.id)];
}

const HORAS_PLANEJADAS_PADRAO_POR_FASE = { 1: 6, 2: 7, 3: 8, 4: 5 };

export function gerarSemanas(template) {
  const semanas = [];
  for (let s = 1; s <= 32; s++) {
    const fase = faseDaSemana(template, s);
    semanas.push({
      numero: s,
      faseId: fase.id,
      faseNome: fase.nome,
      ciclo: fase.ciclo,
      quarta: quartaFeiraDaSemana(template, s, fase),
      sabado: sabadoDaSemana(template, fase),
      academia: fase.focoAcademia,
      horasPlanejadas: HORAS_PLANEJADAS_PADRAO_POR_FASE[fase.id],
      observacao: '',
    });
  }
  return semanas;
}

async function carregarOuCriarPlano(athleteId) {
  const existentes = await dbGetAllByIndex('periodizacao', 'athleteId', athleteId);
  if (existentes.length > 0) return existentes[0];
  const template = await getTemplate();
  const plano = { athleteId, templateId: '8meses-32semanas', semanas: gerarSemanas(template) };
  const id = await dbAdd('periodizacao', plano);
  return { ...plano, id };
}

const CORES_FASE = { 1: '#4f9df7', 2: '#f7b24f', 3: '#4ff79d', 4: '#f74f8f' };

export async function render(container) {
  const athleteId = state.athleteId;
  const plano = await carregarOuCriarPlano(athleteId);
  const template = await getTemplate();

  container.innerHTML = `
    <section class="view">
      <h1>Periodização — 8 Meses (32 Semanas)</h1>

      <div class="legenda-fases">
        ${template.fases.map((f) => `<span class="legenda-item"><i style="background:${CORES_FASE[f.id]}"></i>Fase ${f.id}: ${f.nome}${f.ciclo ? ` (ciclo ${f.ciclo})` : ''}</span>`).join('')}
      </div>

      <div class="card tabela-periodizacao-wrap">
        <table class="tabela-periodizacao">
          <thead>
            <tr>
              <th>Semana</th><th>Fase</th><th>Quarta (Bike)</th><th>Sábado (Longão)</th><th>Academia</th><th>Horas planej.</th><th>Observação</th>
            </tr>
          </thead>
          <tbody>
            ${plano.semanas.map((s) => `
              <tr style="border-left: 4px solid ${CORES_FASE[s.faseId]}">
                <td>${s.numero}</td>
                <td>${escapeHtml(s.faseNome)}</td>
                <td>${escapeHtml(s.quarta.label)}</td>
                <td>${escapeHtml(s.sabado.label)}</td>
                <td>${escapeHtml(s.academia)}</td>
                <td><input type="number" step="0.5" class="input-horas" data-semana="${s.numero}" value="${escapeHtml(s.horasPlanejadas ?? '')}"></td>
                <td><input type="text" class="input-obs" data-semana="${s.numero}" value="${escapeHtml(s.observacao || '')}" placeholder="Anotação livre..."></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </section>`;

  container.querySelectorAll('.input-obs').forEach((input) => {
    input.addEventListener('change', async (ev) => {
      const numero = Number(ev.target.dataset.semana);
      const semana = plano.semanas.find((s) => s.numero === numero);
      semana.observacao = ev.target.value;
      await dbPut('periodizacao', plano);
    });
  });

  container.querySelectorAll('.input-horas').forEach((input) => {
    input.addEventListener('change', async (ev) => {
      const numero = Number(ev.target.dataset.semana);
      const semana = plano.semanas.find((s) => s.numero === numero);
      semana.horasPlanejadas = parseFloat(ev.target.value) || 0;
      await dbPut('periodizacao', plano);
    });
  });
}

export async function obterPlano(athleteId) {
  return carregarOuCriarPlano(athleteId);
}
