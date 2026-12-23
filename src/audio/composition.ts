/**
 * Compositeur génératif, déterministe par graine et sans aucun lien avec Web Audio.
 *
 * La musique est faite de MOUVEMENTS (1 à 2 minutes) séparés par un silence. Chaque mouvement
 * tire un mode, un tempo, une mesure, deux motifs (A et B) et un ordre d'instruments, puis déroule
 * une forme (A ouvert, A fermé, B, A varié...). Une phrase dure quatre mesures : motif, motif
 * transposé sur l'accord, variation, cadence. Les motifs changent à chaque mouvement.
 */
import type { Rng } from '../contracts';
import { choisir, creerAlea, entre } from './alea';
import { BATAILLE, FRAPPE, HYMNE, RANGS, bornerRang, type Couleur, type Humeur, type Instrument, type Reglage } from './humeurs';
import { PROGRESSIONS, midiDeDegre, plusProcheDansAccord, type Cadence } from './theorie';

export interface NoteSon {
  /** Secondes. Relatif au bloc dans un `Bloc`, absolu à la sortie du planificateur. */
  t: number;
  duree: number;
  instr: Instrument;
  midi: number;
  force: number; // 0..1
}

export interface Bloc {
  duree: number;
  notes: NoteSon[];
}

export interface Compositeur {
  suivant(): Bloc;
}

/** Note de mélodie : position et longueur en croches, hauteur en degré. */
interface NoteMelodie {
  pos: number;
  long: number;
  degre: number;
}

interface Motif {
  rythme: readonly number[];
  pas: readonly number[];
}

type TypePhrase = 'intro' | 'A' | 'B' | 'repos' | 'coda';
interface Etape {
  type: TypePhrase;
  cadence: Cadence;
}

interface Mouvement {
  couleur: Couleur;
  croche: number; // secondes
  croches: number; // croches par mesure
  motifs: Record<'A' | 'B', Motif>;
  /** Première réalisation de chaque thème, reprise et variée ensuite. */
  themes: Partial<Record<'A' | 'B', NoteMelodie[]>>;
  arpege: readonly (readonly [number, number])[];
  accompagnement: Instrument;
  melodistes: Instrument[];
  tambourin: number; // -1 = absent, sinon numéro de motif
  nappe: boolean;
  forme: Etape[];
}

const RYTHMES: Record<number, readonly (readonly number[])[]> = {
  6: [[2, 2, 2], [3, 1, 2], [4, 2], [2, 1, 1, 2], [3, 3], [2, 4], [1, 1, 2, 2]],
  8: [[2, 2, 4], [3, 1, 2, 2], [4, 2, 2], [2, 2, 2, 2], [3, 1, 4], [4, 3, 1], [2, 1, 1, 4]],
};

/** Arpèges : [croche, note de l'accord] (0 basse, 1 quinte, 2 octave, 3 dixième). */
const ARPEGES: Record<number, readonly (readonly (readonly [number, number])[])[]> = {
  6: [
    [[0, 0], [2, 1], [4, 2]],
    [[0, 0], [2, 2], [3, 1], [4, 3]],
    [[0, 0], [1, 1], [2, 2], [4, 1]],
    [[0, 0], [3, 1], [4, 2]],
  ],
  8: [
    [[0, 0], [2, 1], [4, 2], [6, 1]],
    [[0, 0], [3, 1], [4, 2], [6, 3]],
    [[0, 0], [2, 2], [4, 1], [6, 3]],
    [[0, 0], [1, 1], [2, 2], [4, 3], [6, 1]],
  ],
};

const TAMBOURINS: Record<number, readonly (readonly (readonly [number, number, number])[])[]> = {
  6: [
    [[0, FRAPPE.dum, 0.7], [3, FRAPPE.tac, 0.35], [4, FRAPPE.tac, 0.45]],
    [[0, FRAPPE.dum, 0.65], [2, FRAPPE.tac, 0.4], [4, FRAPPE.tac, 0.3], [5, FRAPPE.grelots, 0.25]],
    [[0, FRAPPE.dum, 0.6], [4, FRAPPE.grelots, 0.35]],
  ],
  8: [
    [[0, FRAPPE.dum, 0.65], [4, FRAPPE.tac, 0.4], [6, FRAPPE.grelots, 0.25]],
    [[0, FRAPPE.dum, 0.6], [3, FRAPPE.dum, 0.35], [4, FRAPPE.tac, 0.45]],
    [[0, FRAPPE.dum, 0.55], [6, FRAPPE.tac, 0.3]],
  ],
};

/** Étendue confortable de chaque instrument mélodique (MIDI). Plafond à 84 : jamais d'aigu perçant. */
const TESSITURE: Partial<Record<Instrument, readonly [number, number]>> = {
  luth: [55, 79],
  psalterion: [62, 84],
  flute: [65, 84],
  viele: [55, 77],
};

const FORMES: readonly (readonly [TypePhrase, Cadence][])[] = [
  [['intro', 'ouverte'], ['A', 'ouverte'], ['A', 'fermee'], ['B', 'ouverte'], ['A', 'fermee'], ['repos', 'ouverte'], ['B', 'ouverte'], ['A', 'fermee'], ['coda', 'fermee']],
  [['A', 'ouverte'], ['A', 'fermee'], ['repos', 'ouverte'], ['B', 'ouverte'], ['B', 'fermee'], ['A', 'fermee'], ['coda', 'fermee']],
  [['intro', 'fermee'], ['A', 'ouverte'], ['B', 'fermee'], ['repos', 'fermee'], ['A', 'ouverte'], ['B', 'ouverte'], ['A', 'fermee'], ['coda', 'fermee']],
];

function creerMotif(rng: Rng, croches: number): Motif {
  const rythme = choisir(rng, RYTHMES[croches]!);
  const sens = rng() < 0.5 ? 1 : -1;
  // Surtout des pas conjoints, un saut de temps en temps.
  const pas = rythme.map((_, i) => (i === 0 ? 0 : (rng() < 0.72 ? 1 : rng() < 0.7 ? 2 : 3) * (rng() < 0.68 ? sens : -sens)));
  return { rythme, pas };
}

/** Garde la ligne entre une tierce sous la tonique et l'octave, par rebond. */
function rebondir(degre: number): number {
  let d = degre;
  if (d > 7) d = 14 - d;
  if (d < -2) d = -4 - d;
  return Math.max(-2, Math.min(7, d));
}

/** Phrase de quatre mesures à partir d'un motif et d'une suite d'accords. */
export function composerPhrase(rng: Rng, motif: Motif, accords: readonly number[], cadence: Cadence, croches: number): NoteMelodie[] {
  const notes: NoteMelodie[] = [];
  let degre = choisir(rng, [2, 4, 4, 7]);
  const variante = creerMotif(rng, croches);
  for (let m = 0; m < 3; m++) {
    const rythme = m === 2 ? variante.rythme : motif.rythme;
    // Troisième mesure : contour renversé, pour relancer la phrase.
    const pas = m === 2 ? variante.pas.map((p) => -p) : motif.pas;
    let pos = m * croches;
    for (let i = 0; i < rythme.length; i++) {
      degre = rebondir(degre + pas[i]!);
      if (i === 0) degre = rebondir(plusProcheDansAccord(degre + (m > 0 ? choisir(rng, [-1, 0, 1]) : 0), accords[m]!));
      notes.push({ pos, long: rythme[i]!, degre });
      pos += rythme[i]!;
    }
  }
  notes.push(...composerCadence(rng, degre, cadence, accords[3]!, croches));
  return notes;
}

function composerCadence(rng: Rng, depuis: number, cadence: Cadence, accord: number, croches: number): NoteMelodie[] {
  const debut = 3 * croches;
  const but = cadence === 'fermee' ? (depuis >= 5 ? 7 : 0) : plusProcheDansAccord(Math.max(1, Math.min(5, depuis)), accord);
  const reste = croches - 2;
  // Cadence ancienne : la sensible descend d'un pas avant de rejoindre la finale.
  if (cadence === 'fermee' && rng() < 0.3) {
    return [
      { pos: debut, long: 1, degre: but - 1 },
      { pos: debut + 1, long: 1, degre: but - 2 },
      { pos: debut + 2, long: reste, degre: but },
    ];
  }
  const approche = depuis >= but ? 1 : -1;
  return [
    { pos: debut, long: 2, degre: but + approche },
    { pos: debut + 2, long: reste, degre: but },
  ];
}

/** Reprise variée : mêmes temps forts, quelques notes de passage ou simplifications, nouvelle cadence. */
function varierPhrase(rng: Rng, theme: readonly NoteMelodie[], accords: readonly number[], cadence: Cadence, croches: number, taux: number): NoteMelodie[] {
  const corps = theme.filter((n) => n.pos < 3 * croches);
  const notes: NoteMelodie[] = [];
  for (let i = 0; i < corps.length; i++) {
    const n = corps[i]!;
    const suite = corps[i + 1];
    const r = rng();
    const tete = n.pos % croches === 0;
    const degre = tete ? rebondir(plusProcheDansAccord(n.degre, accords[Math.floor(n.pos / croches)]!)) : n.degre;
    if (r < taux && n.long >= 2 && suite) {
      const passage = suite.degre === degre ? degre + 1 : degre + Math.sign(suite.degre - degre);
      notes.push({ pos: n.pos, long: n.long - 1, degre }, { pos: n.pos + n.long - 1, long: 1, degre: rebondir(passage) });
    } else if (r > 1 - taux * 0.6 && !tete && notes.length > 0) {
      notes[notes.length - 1]!.long += n.long; // note tenue : la ligne respire
    } else {
      notes.push({ ...n, degre });
    }
  }
  const dernier = notes[notes.length - 1]?.degre ?? 2;
  notes.push(...composerCadence(rng, dernier, cadence, accords[3]!, croches));
  return notes;
}

const trier = (notes: NoteSon[]): NoteSon[] => {
  for (const n of notes) if (n.t < 0) n.t = 0;
  return notes.sort((a, b) => a.t - b.t);
};

/** Musique d'ambiance (rangs et hymne). */
class CompositeurAmbiance implements Compositeur {
  private mouvement: Mouvement | null = null;
  private etape = 0;
  private numero = 0;
  private derniereCouleur = -1;

  constructor(private readonly r: Reglage, private readonly rng: Rng) {}

  private nouveauMouvement(): Mouvement {
    const { r, rng } = this;
    let c = 0;
    if (this.numero > 0) {
      do c = Math.floor(rng() * r.couleurs.length);
      while (c === this.derniereCouleur && r.couleurs.length > 1);
    }
    this.derniereCouleur = c;
    // Le premier instrument de la liste ouvre l'humeur : le changement de rang s'entend tout de suite.
    const melodistes = [...r.melodie];
    if (this.numero > 0) for (let i = melodistes.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [melodistes[i], melodistes[j]] = [melodistes[j]!, melodistes[i]!];
    }
    const croches = choisir(rng, r.temps) * 2;
    this.numero++;
    return {
      couleur: r.couleurs[c]!,
      croche: 30 / entre(rng, r.tempo[0], r.tempo[1]),
      croches,
      motifs: { A: creerMotif(rng, croches), B: creerMotif(rng, croches) },
      themes: {},
      arpege: choisir(rng, ARPEGES[croches]!),
      accompagnement: this.numero === 1 ? r.accompagnement[0]! : choisir(rng, r.accompagnement),
      melodistes,
      tambourin: rng() < r.tambourin ? Math.floor(rng() * TAMBOURINS[croches]!.length) : -1,
      nappe: rng() < r.nappe,
      forme: choisir(rng, FORMES).map(([type, cadence]) => ({ type, cadence })),
    };
  }

  suivant(): Bloc {
    if (!this.mouvement || this.etape >= this.mouvement.forme.length) {
      this.mouvement = this.nouveauMouvement();
      this.etape = 0;
    }
    const m = this.mouvement;
    const e = m.forme[this.etape]!;
    const bloc = this.phrase(m, e, this.etape);
    this.etape++;
    return bloc;
  }

  private phrase(m: Mouvement, e: Etape, index: number): Bloc {
    const { r, rng } = this;
    const notes: NoteSon[] = [];
    const { croche, croches, couleur } = m;
    const chantee = e.type === 'A' || e.type === 'B';
    const mesures = chantee ? 4 : 2;
    const suite = choisir(rng, PROGRESSIONS[couleur.mode][e.cadence]);
    const accords = mesures === 4 ? suite : [suite[2]!, suite[3]!];
    const duree = mesures * croches * croche;
    const jeu = () => entre(rng, -0.008, 0.012); // petite souplesse humaine
    const haut = (d: number) => midiDeDegre(couleur.tonique, couleur.mode, d);

    // ── Bourdon : tonique et quinte, un long souffle par phrase, qui se tait parfois.
    if (r.bourdon > 0 && e.type !== 'coda' && rng() < 0.85) {
      const f = r.bourdon * entre(rng, 0.8, 1);
      notes.push({ t: 0, duree: duree + 0.6, instr: 'bourdon', midi: haut(0), force: f });
      notes.push({ t: 0, duree: duree + 0.6, instr: 'bourdon', midi: haut(4), force: f * 0.6 });
    }

    // ── Accompagnement en arpèges ouverts.
    const plein = chantee ? r.densite : r.densite * 0.8;
    for (let k = 0; k < mesures; k++) {
      const t0 = k * croches * croche;
      const fond = accords[k]! > 4 ? accords[k]! - 7 : accords[k]!;
      if (e.type === 'coda' && k === mesures - 1) {
        // Dernier accord égrené, laissé sonner.
        [0, 4, 7, 9].forEach((d, i) =>
          notes.push({ t: t0 + i * croche * 0.5, duree: 3, instr: m.accompagnement, midi: haut(d), force: 0.55 - i * 0.07 }));
        break;
      }
      for (const [pos, element] of m.arpege) {
        if (pos > 0 && rng() > plein) continue;
        const d = fond + [0, 4, 7, 9][element]!;
        notes.push({
          t: t0 + pos * croche + jeu(), duree: croche * 3, instr: m.accompagnement, midi: haut(d),
          force: (pos === 0 ? 0.55 : 0.36) * entre(rng, 0.85, 1.1),
        });
      }
    }

    // ── Mélodie, avec thème repris et varié.
    const muette = chantee && index > 0 && rng() < r.respiration;
    if (chantee) {
      const cle = e.type as 'A' | 'B';
      const theme = m.themes[cle];
      const ligne = theme
        ? varierPhrase(rng, theme, accords, e.cadence, croches, r.ornement + 0.12)
        : (m.themes[cle] = composerPhrase(rng, m.motifs[cle], accords, e.cadence, croches));
      const soliste = m.melodistes[(cle === 'A' ? 0 : 1) % m.melodistes.length]!;
      if (!muette) {
        this.chanter(notes, ligne, soliste, couleur, croche, 1);
        if (rng() < r.contrechant) this.contrechanter(notes, accords, soliste === 'viele' ? 'flute' : 'viele', m);
      } else if (rng() < r.contrechant) {
        this.contrechanter(notes, accords, 'viele', m);
      }
    }

    // ── Tambourin : jamais pendant l'introduction ni les repos, et il se tait parfois.
    if (m.tambourin >= 0 && chantee && rng() < 0.8) {
      for (let k = 0; k < mesures; k++) {
        for (const [pos, frappe, f] of TAMBOURINS[croches]![m.tambourin]!) {
          if (pos > 0 && rng() < 0.18) continue;
          notes.push({ t: (k * croches + pos) * croche + jeu(), duree: 0.3, instr: 'tambourin', midi: frappe, force: f * entre(rng, 0.8, 1.1) });
        }
      }
    }

    // ── Nappe de cordes : quintes ouvertes et une voix médiane.
    if (m.nappe && e.type !== 'intro') {
      for (let k = 0; k < mesures; k++) {
        const fond = accords[k]! > 4 ? accords[k]! - 7 : accords[k]!;
        const long = croches * croche;
        for (const [d, f] of [[0, 0.5], [4, 0.45], [9, 0.35]] as const) {
          notes.push({ t: k * long, duree: long + 0.25, instr: 'nappe', midi: haut(fond + d), force: f });
        }
      }
    }

    // ── Cloches au début d'une section ou sur la cadence.
    if (rng() < r.cloches && e.type !== 'intro') {
      const surFin = e.cadence === 'fermee' && chantee;
      notes.push({ t: surFin ? (3 * croches + 2) * croche : 0, duree: 4, instr: 'cloche', midi: haut(surFin ? 7 : 11), force: entre(rng, 0.35, 0.5) });
    }

    // ── Cor lointain : quinte tenue sur la cadence.
    if (chantee && rng() < r.cor) {
      notes.push({ t: 2 * croches * croche, duree: croches * croche * 0.9, instr: 'cor', midi: haut(4), force: 0.3 });
      notes.push({ t: 3 * croches * croche, duree: croches * croche * 0.8, instr: 'cor', midi: haut(e.cadence === 'fermee' ? 7 : 4), force: 0.34 });
    }

    const silence = e.type === 'coda' ? entre(rng, r.silence[0], r.silence[1]) : 0;
    return { duree: duree + silence, notes: trier(notes) };
  }

  private chanter(notes: NoteSon[], ligne: readonly NoteMelodie[], instr: Instrument, couleur: Couleur, croche: number, volume: number): void {
    const { rng } = this;
    const hauteurs = ligne.map((n) => midiDeDegre(couleur.tonique, couleur.mode, n.degre));
    const [bas, sommet] = TESSITURE[instr] ?? [55, 81];
    // Une seule transposition d'octave pour toute la phrase : le contour est préservé.
    let octave = 0;
    while (Math.min(...hauteurs) + octave < bas && Math.max(...hauteurs) + octave + 12 <= sommet) octave += 12;
    while (Math.max(...hauteurs) + octave > sommet) octave -= 12;
    const total = ligne[ligne.length - 1]!.pos + ligne[ligne.length - 1]!.long;
    ligne.forEach((n, i) => {
      const arc = 0.58 + 0.24 * Math.sin((Math.PI * n.pos) / total); // la phrase enfle puis retombe
      const derniere = i === ligne.length - 1;
      notes.push({
        t: n.pos * croche + entre(rng, -0.006, 0.016),
        duree: n.long * croche * (derniere ? 0.85 : 0.97),
        instr, midi: hauteurs[i]! + octave, force: arc * entre(rng, 0.9, 1.06) * volume,
      });
    });
  }

  /** Seconde voix en notes longues, sur les notes de l'accord. */
  private contrechanter(notes: NoteSon[], accords: readonly number[], instr: Instrument, m: Mouvement): void {
    let degre = choisir(this.rng, [4, 2]);
    accords.forEach((a, k) => {
      degre = Math.max(0, Math.min(6, plusProcheDansAccord(degre, a)));
      const base = instr === 'flute' ? 12 : 0;
      let midi = midiDeDegre(m.couleur.tonique, m.couleur.mode, degre) + base;
      if (instr === 'viele' && midi < 55) midi += 12;
      notes.push({ t: k * m.croches * m.croche, duree: m.croches * m.croche * 0.95, instr, midi, force: 0.34 });
    });
  }
}

/** Bataille : tambours, ostinato de cordes graves, appels de cor. L'intensité monte et redescend. */
class CompositeurBataille implements Compositeur {
  private n = 0;
  private couleur: Couleur = BATAILLE.couleurs[0]!;
  private croche = 0.28;
  private ostinato: number[] = [];
  private tambours: [number, number][] = [];
  private appel: { pos: number; long: number; degre: number }[] = [];

  constructor(private readonly rng: Rng) {}

  private renouveler(): void {
    const { rng } = this;
    if (this.n > 0) this.couleur = choisir(rng, BATAILLE.couleurs);
    this.croche = 30 / entre(rng, BATAILLE.tempo[0], BATAILLE.tempo[1]);
    this.ostinato = choisir(rng, [
      [0, 0, 2, 0, 4, 0, 2, 1], [0, 0, 0, 2, 1, 0, 0, -1], [0, 4, 0, 2, 0, 4, 2, 1], [0, 0, 4, 4, 2, 2, 1, 1],
    ]).slice();
    if (rng() < 0.5) this.ostinato[Math.floor(1 + rng() * 6)] = choisir(rng, [2, 4, 1]);
    this.tambours = choisir(rng, [
      [[0, 0.9], [3, 0.5], [4, 0.7], [6, 0.45], [7, 0.4]],
      [[0, 0.9], [2, 0.4], [3, 0.55], [6, 0.7]],
      [[0, 0.9], [3, 0.6], [6, 0.6]],
    ] as [number, number][][]);
    this.appel = [];
    let pos = 0;
    let d = choisir(rng, [0, 4]);
    for (const long of choisir(rng, [[3, 1, 4, 8], [2, 2, 4, 8], [6, 2, 8], [3, 1, 2, 2, 8]])) {
      this.appel.push({ pos, long, degre: d });
      pos += long;
      d = choisir(rng, [4, 7, 5, 2].filter((x) => x !== d));
    }
  }

  suivant(): Bloc {
    const { rng } = this;
    if (this.n % 8 === 0) this.renouveler();
    const intensite = [1, 2, 2, 3, 1, 2, 3, 3][this.n % 8]!;
    this.n++;
    const c = this.croche;
    const notes: NoteSon[] = [];
    const accords = choisir(rng, PROGRESSIONS[this.couleur.mode][intensite === 3 ? 'fermee' : 'ouverte']);
    const haut = (d: number) => midiDeDegre(this.couleur.tonique, this.couleur.mode, d);
    for (let k = 0; k < 4; k++) {
      const t0 = k * 8 * c;
      const fond = accords[k]! > 3 ? accords[k]! - 7 : accords[k]!;
      this.ostinato.forEach((d, i) => {
        if (intensite === 1 && i % 2 === 1) return;
        notes.push({ t: t0 + i * c, duree: c * 0.7, instr: 'ostinato', midi: haut(fond + d), force: (i % 4 === 0 ? 0.62 : 0.42) * entre(rng, 0.9, 1.1) });
      });
      for (const [pos, f] of this.tambours) {
        if (pos > 0 && intensite === 1 && rng() < 0.5) continue;
        notes.push({ t: t0 + pos * c, duree: 0.6, instr: pos === 0 ? 'timbale' : 'tambour', midi: pos === 0 ? haut(0) - 12 : 48, force: f * (0.65 + intensite * 0.1) });
      }
      if (k === 3 && intensite >= 2) {
        // Roulement court vers la phrase suivante.
        for (let i = 0; i < 4; i++) notes.push({ t: t0 + (6 + i * 0.5) * c, duree: 0.3, instr: 'tambour', midi: 48, force: 0.25 + i * 0.09 });
      }
      if (intensite === 3) {
        notes.push({ t: t0, duree: 8 * c * 0.95, instr: 'nappe', midi: haut(fond + 4), force: 0.5 });
        notes.push({ t: t0, duree: 8 * c * 0.95, instr: 'nappe', midi: haut(fond + 7), force: 0.42 });
      }
    }
    if (intensite >= 2) {
      const depart = intensite === 3 ? 0 : 16;
      for (const a of this.appel) {
        if (depart + a.pos >= 32) break;
        const note = { t: (depart + a.pos) * c, duree: a.long * c * 0.92, instr: 'cor' as const, force: 0.62 };
        notes.push({ ...note, midi: haut(a.degre) });
        if (intensite === 3) notes.push({ ...note, midi: haut(a.degre - 3), force: 0.42 });
      }
    }
    return { duree: 32 * c, notes: trier(notes) };
  }
}

/** Couronnement : une fanfare (une seule fois), puis l'hymne. */
class CompositeurCouronnement implements Compositeur {
  private fanfareJouee = false;
  private readonly hymne: Compositeur;

  constructor(private readonly rng: Rng) {
    this.hymne = new CompositeurAmbiance(HYMNE, rng);
  }

  suivant(): Bloc {
    if (this.fanfareJouee) return this.hymne.suivant();
    this.fanfareJouee = true;
    const { rng } = this;
    const c = 30 / 84;
    const notes: NoteSon[] = [];
    const haut = (d: number) => midiDeDegre(50, 'mixolydien', d);
    const accords = choisir(rng, [[0, 3, 0, 6, 3, 0], [0, 6, 3, 0, 3, 0], [0, 4, 3, 6, 3, 0]]);
    const rythme = choisir(rng, [[3, 1, 4], [2, 2, 4], [3, 1, 2, 2]]);
    let d = 4;
    accords.forEach((a, k) => {
      const t0 = k * 8 * c;
      const fond = a > 4 ? a - 7 : a;
      const fin = k === accords.length - 1;
      let pos = 0;
      for (const long of fin ? [10] : rythme) {
        d = plusProcheDansAccord(fin ? 7 : Math.min(8, d + choisir(rng, [0, 2, 3, -2])), a);
        const duree = long * c * 0.9;
        notes.push({ t: t0 + pos * c, duree, instr: 'cor', midi: haut(d), force: 0.72 });
        notes.push({ t: t0 + pos * c, duree, instr: 'cor', midi: haut(plusProcheDansAccord(d - 2, a)), force: 0.5 });
        pos += long;
      }
      for (const [x, f] of [[0, 0.5], [4, 0.45], [9, 0.4]] as const) {
        notes.push({ t: t0, duree: (fin ? 12 : 8) * c, instr: 'nappe', midi: haut(fond + x), force: f });
      }
      notes.push({ t: t0, duree: 1.4, instr: 'timbale', midi: haut(fond) - 12, force: 0.7 });
      if (!fin) notes.push({ t: t0 + 6 * c, duree: 1, instr: 'timbale', midi: haut(0) - 12, force: 0.4 });
      if (k % 2 === 0 || fin) notes.push({ t: t0, duree: 4, instr: 'cloche', midi: haut(fin ? 7 : 11), force: 0.5 });
    });
    return { duree: (accords.length * 8 + 8) * c, notes: trier(notes) };
  }
}

/** Compositeur d'une humeur. `silence` rend `null`. */
export function creerCompositeur(humeur: Humeur, graine: number): Compositeur | null {
  const rng = creerAlea(graine);
  switch (humeur.kind) {
    case 'rang':
      return new CompositeurAmbiance(RANGS[bornerRang(humeur.rank)]!, rng);
    case 'bataille':
      return new CompositeurBataille(rng);
    case 'couronnement':
      return new CompositeurCouronnement(rng);
    case 'silence':
      return null;
  }
}

export function gainHumeur(humeur: Humeur): number {
  if (humeur.kind === 'rang') return RANGS[bornerRang(humeur.rank)]!.gain;
  if (humeur.kind === 'couronnement') return HYMNE.gain;
  return BATAILLE.gain;
}
