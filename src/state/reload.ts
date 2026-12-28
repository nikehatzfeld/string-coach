/**
 * Après une mise à jour du site, une page restée ouverte peut demander des fichiers qui n'existent plus
 * (modules, worker de rendu de la partition) : on recharge une fois pour prendre la nouvelle version.
 */
const KEY = 'string-coach:reloaded';

export function reloadOnce(): boolean {
  try {
    if (sessionStorage.getItem(KEY)) return false;
    sessionStorage.setItem(KEY, '1');
  } catch {
    return false;
  }
  location.reload();
  return true;
}

/** Après un démarrage réussi, on autorise à nouveau un rechargement automatique. */
export function clearReloadFlag(delayMs = 30000): void {
  setTimeout(() => {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }, delayMs);
}
