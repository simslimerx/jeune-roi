/** Page de démonstration du son (son.html). */
import type { Rank } from '../contracts';
import { NOMS_EFFETS } from './effets';
import { cleHumeur, type Humeur } from './humeurs';
import { AUDIO, MOTEUR } from './index';
import { rendre } from './rendu';
import { TEXTES } from './textes.fr';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const etat = element('etat');
let courante = TEXTES.silence;
let cachee = false;

function bouton(parent: HTMLElement, texte: string, attribut: string, valeur: string, action: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = texte;
  b.setAttribute(attribut, valeur);
  b.addEventListener('click', () => {
    AUDIO.unlock();
    action();
    rafraichir();
  });
  parent.append(b);
  return b;
}

const humeurs: [string, Humeur][] = [
  ...TEXTES.rangs.map((nom, i): [string, Humeur] => [`${i + 1}. ${nom}`, { kind: 'rang', rank: i as Rank }]),
  [TEXTES.bataille, { kind: 'bataille' }],
  [TEXTES.couronnement, { kind: 'couronnement' }],
  [TEXTES.silence, { kind: 'silence' }],
];
const zoneHumeurs = element('humeurs');
for (const [nom, h] of humeurs) {
  const b = bouton(zoneHumeurs, nom, 'data-humeur', cleHumeur(h), () => {
    courante = nom;
    AUDIO.setMood(h);
    for (const autre of zoneHumeurs.children) autre.setAttribute('aria-pressed', String(autre === b));
  });
  b.setAttribute('aria-pressed', 'false');
}
for (const nom of NOMS_EFFETS) bouton(element('effets'), TEXTES.effets[nom], 'data-effet', nom, () => AUDIO.sfx(nom));

element('rafale').addEventListener('click', () => {
  AUDIO.unlock();
  for (let i = 0; i < 50; i++) setTimeout(() => AUDIO.sfx('achat'), i * 20);
});
const pause = element('pause');
pause.addEventListener('click', () => {
  cachee = !cachee;
  if (cachee) AUDIO.suspend();
  else AUDIO.resume();
  pause.textContent = cachee ? TEXTES.enPause : TEXTES.pause;
  rafraichir();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) AUDIO.suspend();
  else if (!cachee) AUDIO.resume();
});

const curseurs = [['volume-musique', (v: number) => AUDIO.setMusicVolume(v)], ['volume-effets', (v: number) => AUDIO.setSfxVolume(v)]] as const;
for (const [id, regler] of curseurs) {
  const c = element<HTMLInputElement>(id);
  const appliquer = () => regler(Number(c.value) / 100);
  c.addEventListener('input', appliquer);
  appliquer();
}

function rafraichir(): void {
  const d = MOTEUR.diagnostic();
  if (typeof AudioContext === 'undefined') etat.textContent = TEXTES.indisponible;
  else if (d.etat === 'absent') etat.textContent = TEXTES.attente;
  else etat.textContent = cachee ? TEXTES.suspendu : TEXTES.etat(courante, d.voix);
}
rafraichir();
setInterval(rafraichir, 500);

// Accès pour les mesures automatiques.
Object.assign(window, { __son: { AUDIO, MOTEUR, rendre, NOMS_EFFETS } });
