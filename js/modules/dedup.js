function diferencaMinutos(isoA, isoB) {
  return Math.abs(new Date(isoA) - new Date(isoB)) / 60000;
}

function dentroTolerancia(a, b, tolerancia) {
  if (a == null || b == null) return true;
  if (a === 0 && b === 0) return true;
  const base = Math.max(Math.abs(a), Math.abs(b), 1e-6);
  return Math.abs(a - b) / base <= tolerancia;
}

function scoreRiqueza(atividade) {
  let score = 0;
  if (atividade.fc) score += 10;
  if (Array.isArray(atividade.sensores)) score += atividade.sensores.length;
  if (atividade.altimetria) score += 1;
  return score;
}

/**
 * Agrupa atividades que provavelmente são a mesma saída gravada em dois aparelhos
 * (ex.: Garmin Edge 840 Solar + Vivoactive 3), com base em início próximo e
 * distância/duração semelhantes.
 */
export function detectarGrupos(atividades, { janelaMin = 10, tolerancia = 0.10 } = {}) {
  const ordenadas = [...atividades].sort((a, b) => new Date(a.inicio) - new Date(b.inicio));
  const usados = new Set();
  const grupos = [];

  for (const a of ordenadas) {
    if (usados.has(a.id)) continue;
    const grupo = [a];
    for (const b of ordenadas) {
      if (b.id === a.id || usados.has(b.id)) continue;
      if (
        diferencaMinutos(a.inicio, b.inicio) <= janelaMin &&
        dentroTolerancia(a.distancia, b.distancia, tolerancia) &&
        dentroTolerancia(a.duracao, b.duracao, tolerancia)
      ) {
        grupo.push(b);
      }
    }
    if (grupo.length > 1) {
      grupo.forEach((item) => usados.add(item.id));
      grupos.push(grupo);
    }
  }
  return grupos;
}

export function escolherPrincipal(grupo) {
  return [...grupo].sort((a, b) => scoreRiqueza(b) - scoreRiqueza(a))[0];
}

/**
 * Aplica a regra de deduplicação a uma lista de atividades, retornando
 * a mesma lista com `statusDedup` ('principal' | 'duplicata' | 'unica') e
 * `duplicataDe` preenchidos, sem removê-las fisicamente.
 */
export function aplicarDeduplicacao(atividades, opts) {
  const grupos = detectarGrupos(atividades, opts);
  const marcadas = new Map(atividades.map((a) => [a.id, { ...a, statusDedup: 'unica', duplicataDe: null }]));

  for (const grupo of grupos) {
    const principal = escolherPrincipal(grupo);
    for (const item of grupo) {
      const atual = marcadas.get(item.id);
      if (item.id === principal.id) {
        atual.statusDedup = 'principal';
      } else {
        atual.statusDedup = 'duplicata';
        atual.duplicataDe = principal.id;
      }
    }
  }
  return [...marcadas.values()];
}

export function somenteValidasParaVolume(atividadesMarcadas) {
  return atividadesMarcadas.filter((a) => a.statusDedup !== 'duplicata');
}
