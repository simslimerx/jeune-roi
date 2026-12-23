/** Mise en forme des nombres et des durées (français, espaces insécables). */
const FIN = '\u202f';
const VIRGULE = ',';

/** Entier complet avec espaces : 1 234 567. */
export function complet(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  const r = Math.round(n);
  return (r < 0 ? '\u2212' : '') + String(Math.abs(r)).replace(/\B(?=(\d{3})+$)/g, FIN);
}

const UNITES: [number, string][] = [[1e12, 'B'], [1e9, 'Md'], [1e6, 'M'], [1e3, 'k']];

/**
 * Nombre abrégé : 840 · 9 840 · 12,4 k · 3,2 M. Tronqué vers zéro, jamais
 * arrondi au-dessus : l'or affiché est toujours vraiment là. `seuil` : on abrège à partir de là.
 */
export function abrege(n: number, seuil = 10_000): string {
  if (!Number.isFinite(n)) return '∞';
  const a = Math.abs(n);
  const signe = n < 0 && a >= 1 ? '\u2212' : '';
  if (a < seuil) return signe + complet(Math.floor(a));
  for (const [u, nom] of UNITES) {
    if (a < u) continue;
    const v = a / u;
    if (v >= 100) return `${signe}${complet(Math.floor(v))}\u00a0${nom}`;
    const d = Math.floor(v * 10 + 1e-9);
    return `${signe}${Math.floor(d / 10)}${d % 10 ? VIRGULE + (d % 10) : ''}\u00a0${nom}`;
  }
  return signe + complet(a);
}

/** Débit : une décimale sous 10, puis entier, puis abrégé. */
export function debit(n: number): string {
  const a = Math.abs(n);
  if (a >= 10_000) return abrege(n);
  const r = a < 10 ? Math.round(a * 10) / 10 : Math.round(a);
  if (r === 0) return '0';
  return (n < 0 ? '\u2212' : '') + (Number.isInteger(r) ? complet(r) : String(r).replace('.', VIRGULE));
}
export const signe = (n: number): string => (n > 0 && debit(n) !== '0' ? '+' : '') + debit(n);

export const pourcent = (x: number): string => `${Math.round(x * 100)}\u00a0%`;
export const bonus = (x: number): string => `${x >= 0 ? '+' : '\u2212'}${pourcent(Math.abs(x))}`;

export function duree(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  if (s < 60) return `${s}\u00a0s`;
  const m = Math.floor(s / 60);
  if (m < 60) return s % 60 && m < 5 ? `${m}\u00a0min ${s % 60}\u00a0s` : `${m}\u00a0min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}\u00a0h ${String(m % 60).padStart(2, '0')}` : `${h}\u00a0h`;
}
export const date = (ms: number): string =>
  new Date(ms).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
