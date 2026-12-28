import { dumpAllStores, restoreAllStores } from '../core/db.js';

export async function exportarBackup() {
  const dump = await dumpAllStores();
  const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `backup-treino-mtb-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importarBackup(file) {
  const texto = await file.text();
  const dump = JSON.parse(texto);
  await restoreAllStores(dump);
}
