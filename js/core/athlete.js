import { dbAdd, dbGetAll, dbGet, dbPut } from './db.js';
import { setState } from './state.js';

const ACTIVE_ATHLETE_KEY = 'activeAthleteId';

async function fetchSeed() {
  const resp = await fetch('./data/seed/atleta-ricardo.json');
  return resp.json();
}

export async function ensureSeedAthlete() {
  const all = await dbGetAll('athletes');
  if (all.length > 0) return all;
  const seed = await fetchSeed();
  const id = await dbAdd('athletes', seed);
  return dbGetAll('athletes');
}

export async function listAthletes() {
  return dbGetAll('athletes');
}

export async function getAthlete(id) {
  return dbGet('athletes', id);
}

export async function updateAthlete(athlete) {
  await dbPut('athletes', athlete);
  return athlete;
}

export async function createAthlete(partial) {
  const novo = {
    nome: partial.nome || 'Novo Atleta',
    nascimento: partial.nascimento || null,
    altura: partial.altura || null,
    pesoInicial: null,
    pesoMeta: null,
    objetivoTitulo: partial.objetivoTitulo || '',
    objetivoData: partial.objetivoData || null,
    equipamentos: partial.equipamentos || [],
    cicloCarga: partial.cicloCarga || { fase1: '3:1', fase2: '2:1', fase3: '2:1' },
    dataInicioPrograma: partial.dataInicioPrograma || new Date().toISOString().slice(0, 10),
  };
  const id = await dbAdd('athletes', novo);
  return getAthlete(id);
}

export async function setActiveAthlete(id) {
  localStorage.setItem(ACTIVE_ATHLETE_KEY, String(id));
  const athlete = await getAthlete(id);
  setState({ athleteId: id, athlete });
  return athlete;
}

export async function loadActiveAthlete() {
  const all = await ensureSeedAthlete();
  const savedId = Number(localStorage.getItem(ACTIVE_ATHLETE_KEY));
  const athlete = all.find((a) => a.id === savedId) || all[0];
  setState({ athleteId: athlete.id, athlete });
  return athlete;
}
