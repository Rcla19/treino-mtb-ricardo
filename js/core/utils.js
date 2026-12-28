export function formatDateBR(isoDate) {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export function diasEntre(isoA, isoB) {
  const a = new Date(isoA);
  const b = new Date(isoB);
  return Math.round((b - a) / 86400000);
}

export function idade(nascimentoISO) {
  const nasc = new Date(nascimentoISO);
  const hoje = new Date();
  let anos = hoje.getFullYear() - nasc.getFullYear();
  const m = hoje.getMonth() - nasc.getMonth();
  if (m < 0 || (m === 0 && hoje.getDate() < nasc.getDate())) anos--;
  return anos;
}

export function contagemRegressiva(dataAlvoISO) {
  const dias = diasEntre(todayISO(), dataAlvoISO);
  if (dias <= 0) return 'Data atingida';
  const meses = Math.floor(dias / 30);
  const diasRestantes = dias % 30;
  return `${dias} dias (≈ ${meses}m ${diasRestantes}d)`;
}

export function paceParaKmH(paceMinPorKm) {
  if (!paceMinPorKm || paceMinPorKm <= 0) return 0;
  return 60 / paceMinPorKm;
}

export function kmHParaPace(kmh) {
  if (!kmh || kmh <= 0) return 0;
  return 60 / kmh;
}

export function fcZona(fc, fcMax) {
  if (!fc || !fcMax) return null;
  const pct = fc / fcMax;
  if (pct < 0.6) return 'Z1';
  if (pct < 0.7) return 'Z2';
  if (pct < 0.8) return 'Z3';
  if (pct < 0.9) return 'Z4';
  return 'Z5';
}

export function mediaMovel(valores, janela = 7) {
  const out = [];
  for (let i = 0; i < valores.length; i++) {
    const ini = Math.max(0, i - janela + 1);
    const fatia = valores.slice(ini, i + 1).filter((v) => typeof v === 'number');
    out.push(fatia.length ? fatia.reduce((a, b) => a + b, 0) / fatia.length : null);
  }
  return out;
}

export function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function clamp(valor, min, max) {
  return Math.min(max, Math.max(min, valor));
}

export function numeroBR(valor, casas = 1) {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return '—';
  return Number(valor).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

export function numeroSemanaDoPrograma(dataInicioISO, dataISO) {
  if (!dataInicioISO || !dataISO) return null;
  const dias = diasEntre(dataInicioISO, dataISO);
  if (dias < 0) return null;
  return clamp(Math.floor(dias / 7) + 1, 1, 32);
}

export function resolverFcMax(fcMaxObtidaErgometrico, nascimentoISO) {
  if (fcMaxObtidaErgometrico) return fcMaxObtidaErgometrico;
  if (nascimentoISO) return 220 - idade(nascimentoISO);
  return 220;
}

/**
 * Escapa texto antes de inseri-lo em HTML (innerHTML), seja como conteúdo de
 * tag ou como valor de atributo. Usar sempre que o texto vier de um campo
 * livre (formulário, CSV/GPX importado, texto extraído de PDF), para evitar
 * que ele seja interpretado como marcação/script em vez de texto puro.
 */
export function escapeHtml(valor) {
  if (valor === null || valor === undefined) return '';
  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
