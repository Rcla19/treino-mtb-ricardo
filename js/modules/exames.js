import { dbGetAllByIndex, dbAdd } from '../core/db.js';
import { state } from '../core/state.js';
import { formatDateBR, numeroBR, escapeHtml } from '../core/utils.js';

let marcadoresDict = null;
async function getDicionario() {
  if (marcadoresDict) return marcadoresDict;
  const resp = await fetch('./data/templates/exames-marcadores.json');
  const json = await resp.json();
  marcadoresDict = json.marcadores;
  return marcadoresDict;
}

function normaliza(txt) {
  return txt
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function extrairTextoPdf(file) {
  if (!window.pdfjsLib) {
    throw new Error('PDF.js não carregou (CDN indisponível ou bloqueada). Recarregue a página ou use "Colar texto".');
  }
  if (!window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
  }
  const buf = await file.arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
  let texto = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    texto += content.items.map((it) => it.str).join(' ') + '\n';
  }
  return texto;
}

function buscarDataColeta(textoNorm) {
  const m = textoNorm.match(/(\d{2})[\/\-](\d{2})[\/\-](\d{4})/);
  if (!m) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function buscarValor(textoNorm, sinonimos) {
  for (const sin of sinonimos) {
    const sinNorm = normaliza(sin);
    const idx = textoNorm.indexOf(sinNorm);
    if (idx === -1) continue;
    const janela = textoNorm.slice(idx, idx + sinNorm.length + 60);
    const valorMatch = janela.match(/(\d{1,4}(?:[.,]\d{1,2})?)/g);
    if (valorMatch) {
      const candidato = valorMatch.find((v) => v !== sinNorm);
      if (candidato) return parseFloat(candidato.replace(',', '.'));
    }
  }
  return null;
}

async function parsePdfParaMarcadores(file) {
  const textoBruto = await extrairTextoPdf(file);
  const textoNorm = normaliza(textoBruto);
  const dicionario = await getDicionario();
  const dataColeta = buscarDataColeta(textoNorm);

  const encontrados = [];
  for (const marcador of dicionario) {
    const valor = buscarValor(textoNorm, marcador.sinonimos);
    if (valor !== null) {
      encontrados.push({
        id: marcador.id,
        nome: marcador.nome,
        valor,
        unidade: marcador.unidade,
        refMin: marcador.refMin,
        refMax: marcador.refMax,
        referenciaLaudo: `${marcador.refMin}-${marcador.refMax} ${marcador.unidade}`,
      });
    }
  }
  return { dataColeta, encontrados, textoVazio: textoBruto.trim().length === 0 };
}

function linhaTabela(m, idx) {
  return `
    <tr data-idx="${idx}">
      <td>${escapeHtml(m.nome)}</td>
      <td><input type="number" step="0.01" class="input-valor" value="${escapeHtml(m.valor)}"></td>
      <td><input type="text" class="input-unidade" value="${escapeHtml(m.unidade)}"></td>
      <td><input type="text" class="input-referencia" value="${escapeHtml(m.referenciaLaudo)}"></td>
      <td><button type="button" class="btn-remover-linha" title="Remover">&times;</button></td>
    </tr>`;
}

function barraTermometro(valor, refMin, refMax) {
  const faixaTotal = refMax - refMin || 1;
  const margem = faixaTotal * 0.4;
  const escalaMin = refMin - margem;
  const escalaMax = refMax + margem;
  const pct = ((valor - escalaMin) / (escalaMax - escalaMin)) * 100;
  const pctRefIni = ((refMin - escalaMin) / (escalaMax - escalaMin)) * 100;
  const pctRefFim = ((refMax - escalaMin) / (escalaMax - escalaMin)) * 100;
  const status = valor < refMin ? 'baixo' : valor > refMax ? 'elevado' : 'normal';
  return `
    <div class="termometro">
      <div class="termometro-faixa" style="left:${pctRefIni}%; width:${pctRefFim - pctRefIni}%"></div>
      <div class="termometro-ponteiro termometro-${status}" style="left:${Math.min(100, Math.max(0, pct))}%"></div>
    </div>`;
}

export async function render(container) {
  const athleteId = state.athleteId;
  const exames = (await dbGetAllByIndex('exames', 'athleteId', athleteId))
    .sort((a, b) => (b.dataColeta || '').localeCompare(a.dataColeta || ''));

  container.innerHTML = `
    <section class="view">
      <h1>Exames Laboratoriais</h1>

      <div class="card">
        <h2>Novo Exame</h2>
        <input type="file" id="input-pdf-exame" accept="application/pdf">
        <p class="hint">Processamento 100% local no navegador (PDF.js). Se o PDF for digitalizado (sem texto), use "Colar texto" ou preencha manualmente abaixo.</p>
        <textarea id="texto-colado" rows="3" placeholder="Ou cole aqui o texto do laudo..."></textarea>
        <button id="btn-processar-texto" class="btn btn-secundario">Processar texto colado</button>
        <div id="area-revisao"></div>
      </div>

      <div class="card">
        <h2>Histórico de Exames</h2>
        <div id="lista-exames">
          ${exames.length === 0 ? '<p class="hint">Nenhum exame registrado ainda.</p>' : ''}
          ${exames.map((e) => `
            <details class="exame-item">
              <summary>${formatDateBR(e.dataColeta)} — ${e.marcadores.length} marcador(es)</summary>
              <table class="tabela-exame">
                <thead><tr><th>Marcador</th><th>Valor</th><th>Referência</th><th></th></tr></thead>
                <tbody>
                  ${e.marcadores.map((m) => `
                    <tr>
                      <td>${escapeHtml(m.nome)}</td>
                      <td>${numeroBR(m.valor, 2)} ${escapeHtml(m.unidade)}</td>
                      <td>${escapeHtml(m.referenciaLaudo || '—')}</td>
                      <td>${barraTermometro(m.valor, m.refMin, m.refMax)}</td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </details>`).join('')}
        </div>
      </div>

      <div class="card">
        <h2>Evolução Temporal</h2>
        <select id="select-marcador-evolucao"></select>
        <canvas id="chart-evolucao-exame" height="260"></canvas>
      </div>
    </section>`;

  function montarAreaRevisao(resultado) {
    const area = container.querySelector('#area-revisao');
    if (resultado.textoVazio) {
      area.innerHTML = `<p class="alerta-amarelo">PDF sem texto selecionável (provavelmente escaneado). Cole o texto do laudo manualmente acima, ou preencha os marcadores à mão.</p>`;
      return;
    }
    if (resultado.encontrados.length === 0) {
      area.innerHTML = `<p class="alerta-amarelo">Nenhum marcador reconhecido automaticamente. Use "+ Adicionar outro exame" para incluir manualmente.</p>`;
    }
    area.innerHTML = `
      <form id="form-revisao-exame">
        <label class="campo">
          <span>Data da coleta</span>
          <input type="date" id="data-coleta-exame" value="${escapeHtml(resultado.dataColeta || '')}" required>
        </label>
        <table class="tabela-exame tabela-revisao">
          <thead><tr><th>Marcador</th><th>Valor</th><th>Unidade</th><th>Referência do laudo</th><th></th></tr></thead>
          <tbody id="tbody-revisao">
            ${resultado.encontrados.map(linhaTabela).join('')}
          </tbody>
        </table>
        <button type="button" id="btn-add-marcador" class="btn btn-secundario">+ Adicionar outro exame</button>
        <button type="submit" class="btn btn-primary">Salvar Exame</button>
      </form>`;

    area._marcadoresBase = resultado.encontrados;

    area.querySelector('#btn-add-marcador').addEventListener('click', async () => {
      const dicionario = await getDicionario();
      const nome = prompt('Nome do marcador:');
      if (!nome) return;
      const match = dicionario.find((d) => normaliza(d.nome) === normaliza(nome));
      const novo = match
        ? { ...match, valor: 0, referenciaLaudo: `${match.refMin}-${match.refMax} ${match.unidade}` }
        : { id: normaliza(nome).replace(/\s+/g, '_'), nome, valor: 0, unidade: '', refMin: 0, refMax: 0, referenciaLaudo: '' };
      area._marcadoresBase.push(novo);
      const tbody = area.querySelector('#tbody-revisao');
      tbody.insertAdjacentHTML('beforeend', linhaTabela(novo, area._marcadoresBase.length - 1));
    });

    area.querySelector('#tbody-revisao').addEventListener('click', (ev) => {
      if (!ev.target.classList.contains('btn-remover-linha')) return;
      ev.target.closest('tr').remove();
    });

    area.querySelector('#form-revisao-exame').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const linhas = [...area.querySelectorAll('#tbody-revisao tr')];
      const marcadores = linhas.map((tr, i) => {
        const base = area._marcadoresBase[Number(tr.dataset.idx)] || {};
        return {
          id: base.id,
          nome: base.nome,
          valor: parseFloat(tr.querySelector('.input-valor').value),
          unidade: tr.querySelector('.input-unidade').value,
          refMin: base.refMin ?? 0,
          refMax: base.refMax ?? 0,
          referenciaLaudo: tr.querySelector('.input-referencia').value,
        };
      });
      await dbAdd('exames', {
        athleteId,
        dataColeta: container.querySelector('#data-coleta-exame').value,
        marcadores,
        criadoEm: new Date().toISOString(),
      });
      location.reload();
    });
  }

  container.querySelector('#input-pdf-exame').addEventListener('change', async (ev) => {
    const file = ev.target.files[0];
    if (!file) return;
    try {
      const resultado = await parsePdfParaMarcadores(file);
      montarAreaRevisao(resultado);
    } catch (e) {
      container.querySelector('#area-revisao').innerHTML = `<p class="alerta-amarelo">${escapeHtml(e.message)}</p>`;
    }
  });

  container.querySelector('#btn-processar-texto').addEventListener('click', async () => {
    const texto = container.querySelector('#texto-colado').value;
    if (!texto.trim()) return;
    const textoNorm = normaliza(texto);
    const dicionario = await getDicionario();
    const dataColeta = buscarDataColeta(textoNorm);
    const encontrados = [];
    for (const marcador of dicionario) {
      const valor = buscarValor(textoNorm, marcador.sinonimos);
      if (valor !== null) {
        encontrados.push({
          id: marcador.id, nome: marcador.nome, valor, unidade: marcador.unidade,
          refMin: marcador.refMin, refMax: marcador.refMax,
          referenciaLaudo: `${marcador.refMin}-${marcador.refMax} ${marcador.unidade}`,
        });
      }
    }
    montarAreaRevisao({ dataColeta, encontrados, textoVazio: false });
  });

  // Gráfico de evolução temporal por marcador
  const dicionario = await getDicionario();
  const selecao = container.querySelector('#select-marcador-evolucao');
  const idsPresentes = new Set();
  exames.forEach((e) => e.marcadores.forEach((m) => idsPresentes.add(m.id)));
  selecao.innerHTML = [...idsPresentes].map((id) => {
    const marc = dicionario.find((d) => d.id === id);
    return `<option value="${escapeHtml(id)}">${escapeHtml(marc ? marc.nome : id)}</option>`;
  }).join('') || '<option value="">Sem dados ainda</option>';

  async function desenharEvolucao(marcadorId) {
    const canvas = container.querySelector('#chart-evolucao-exame');
    if (!marcadorId) return;
    const pontos = exames
      .filter((e) => e.marcadores.some((m) => m.id === marcadorId))
      .sort((a, b) => (a.dataColeta || '').localeCompare(b.dataColeta || ''))
      .map((e) => ({
        data: e.dataColeta,
        valor: e.marcadores.find((m) => m.id === marcadorId).valor,
      }));
    const refMarc = dicionario.find((d) => d.id === marcadorId) || {};
    if (canvas._chart) canvas._chart.destroy();
    canvas._chart = new window.Chart(canvas, {
      type: 'line',
      data: {
        labels: pontos.map((p) => formatDateBR(p.data)),
        datasets: [
          { label: refMarc.nome || marcadorId, data: pontos.map((p) => p.valor), borderColor: '#4f9df7', tension: 0.3 },
        ],
      },
      options: {
        plugins: { legend: { labels: { color: '#cfd8e3' } } },
        scales: {
          x: { ticks: { color: '#9aa7b8' }, grid: { color: 'rgba(255,255,255,0.05)' } },
          y: { ticks: { color: '#9aa7b8' }, grid: { color: 'rgba(255,255,255,0.05)' } },
        },
      },
    });
  }

  selecao.addEventListener('change', (ev) => desenharEvolucao(ev.target.value));
  if (idsPresentes.size > 0) desenharEvolucao([...idsPresentes][0]);
}
