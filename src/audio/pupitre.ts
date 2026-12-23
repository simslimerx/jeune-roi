/** Un ensemble d'instruments branché sur une sortie : la musique d'une humeur, ou les effets. */
import type { Banque } from './banque';
import type { NoteSon } from './composition';
import { FRAPPE, type Instrument } from './humeurs';
import { frequence } from './theorie';

interface Canal {
  gain: number;
  pan: number;
  /** Part envoyée à la réverbération. */
  salle: number;
  /** Coupe des aigus (Hz), si utile. */
  coupe?: number;
}

const CANAUX: Record<Instrument, Canal> = {
  luth: { gain: 0.3, pan: -0.15, salle: 0.3, coupe: 3800 },
  harpe: { gain: 0.3, pan: 0.25, salle: 0.4, coupe: 4200 },
  psalterion: { gain: 0.2, pan: 0.3, salle: 0.4, coupe: 4600 },
  flute: { gain: 0.12, pan: 0.1, salle: 0.45, coupe: 4500 },
  viele: { gain: 0.11, pan: -0.28, salle: 0.4, coupe: 2600 },
  bourdon: { gain: 0.07, pan: 0, salle: 0.2, coupe: 900 },
  nappe: { gain: 0.055, pan: 0, salle: 0.5, coupe: 1500 },
  cor: { gain: 0.17, pan: -0.1, salle: 0.5 },
  cloche: { gain: 0.15, pan: 0.2, salle: 0.6, coupe: 4500 },
  tambourin: { gain: 0.2, pan: 0.12, salle: 0.25 },
  tambour: { gain: 0.42, pan: 0.1, salle: 0.3 },
  timbale: { gain: 0.42, pan: -0.1, salle: 0.35 },
  ostinato: { gain: 0.2, pan: -0.2, salle: 0.25, coupe: 1900 },
};

/** Au-delà, les notes nouvelles sont ignorées : garde-fou, jamais atteint en marche normale. */
const MAX_VOIX = 80;

/** Une note pincée plus courte que ceci (s) est étouffée par la main au lieu de résonner. */
const ETOUFFE = 0.05;

export class Pupitre {
  private readonly canaux = new Map<Instrument, GainNode>();
  private readonly noeuds: AudioNode[] = [];
  private readonly sources = new Set<AudioScheduledSourceNode>();

  constructor(readonly banque: Banque, private readonly sec: AudioNode, private readonly envoi: AudioNode) {}

  get ctx(): BaseAudioContext {
    return this.banque.ctx;
  }

  get voix(): number {
    return this.sources.size;
  }

  /** Démarre une source et libère sa chaîne quand elle se tait. */
  lancer(source: AudioScheduledSourceNode, debut: number, fin: number, chaine: AudioNode, decalage = 0): void {
    this.sources.add(source);
    source.onended = () => {
      this.sources.delete(source);
      source.disconnect();
      chaine.disconnect();
    };
    if (decalage > 0 && 'playbackRate' in source) (source as AudioBufferSourceNode).start(debut, decalage);
    else source.start(debut);
    source.stop(fin);
  }

  private canal(instr: Instrument): GainNode {
    let entree = this.canaux.get(instr);
    if (entree) return entree;
    const c = CANAUX[instr];
    entree = this.ctx.createGain();
    entree.gain.value = c.gain;
    let bout: AudioNode = entree;
    if (c.coupe) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = c.coupe;
      f.Q.value = 0.4;
      bout.connect(f);
      this.noeuds.push(f);
      bout = f;
    }
    this.sortir(bout, c.pan, c.salle);
    this.canaux.set(instr, entree);
    this.noeuds.push(entree);
    return entree;
  }

  /** Relie un nœud au son direct et à la salle. */
  sortir(noeud: AudioNode, pan: number, salle: number): void {
    const envoi = this.ctx.createGain();
    envoi.gain.value = salle;
    noeud.connect(envoi).connect(this.envoi);
    this.noeuds.push(envoi);
    // Safari ancien n'a pas de StereoPannerNode : on reste alors au centre.
    if (pan !== 0 && typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      noeud.connect(p).connect(this.sec);
      this.noeuds.push(p);
    } else {
      noeud.connect(this.sec);
    }
  }

  /** Gain avec montée et descente adoucies. Rend aussi l'instant où tout est éteint. */
  private enveloppe(t: number, duree: number, niveau: number, montee: number, descente: number): { env: GainNode; fin: number } {
    const env = this.ctx.createGain();
    const m = Math.min(montee, duree * 0.6);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(niveau, t + m);
    env.gain.setTargetAtTime(0, t + Math.max(duree, m), descente / 3);
    return { env, fin: t + Math.max(duree, m) + descente * 2.4 };
  }

  jouer(n: NoteSon): void {
    if (this.sources.size >= MAX_VOIX) return;
    const { instr, t, duree, midi, force } = n;
    switch (instr) {
      case 'luth':
      case 'harpe':
      case 'psalterion': {
        const { tampon, vitesse } = this.banque.corde(instr, midi);
        this.echantillon(tampon, vitesse, t, force, instr, duree < ETOUFFE ? 0.06 : duree + (instr === 'harpe' ? 1.4 : 0.8));
        break;
      }
      case 'cloche': {
        const { tampon, vitesse } = this.banque.cloche(midi);
        this.echantillon(tampon, vitesse, t, force, instr);
        break;
      }
      case 'tambourin':
        this.echantillon(this.banque.percussion(midi === FRAPPE.dum ? 'dum' : midi === FRAPPE.tac ? 'tac' : 'grelots'), 1, t, midi === FRAPPE.grelots ? force * 0.35 : force, instr);
        break;
      case 'tambour':
        this.echantillon(this.banque.percussion('tambour'), 2 ** ((midi - 48) / 12), t, force, instr);
        break;
      case 'timbale': {
        // Reste dans une zone audible sur téléphone.
        this.echantillon(this.banque.percussion('timbale'), 2 ** (((midi < 41 ? midi + 12 : midi) - 45) / 12), t, force, instr);
        break;
      }
      case 'flute':
        this.flute(n);
        break;
      case 'viele':
        this.tenue(n, 'viele', 0.11, 0.16, 5.2, 9);
        break;
      case 'bourdon':
        this.tenue(n, 'bourdon', 1.6, 1.6);
        break;
      case 'nappe':
        // Deux voix désaccordées : leur battement suffit à animer la nappe, sans oscillateur de vibrato.
        this.tenue({ ...n, force: force * 0.7 }, 'cordes', 0.7, 0.9, 0, 0, -6);
        this.tenue({ ...n, force: force * 0.7 }, 'cordes', 0.8, 0.9, 0, 0, 6);
        break;
      case 'ostinato':
        this.tenue(n, 'viele', 0.018, 0.09);
        break;
      case 'cor':
        this.cor(n);
        break;
    }
  }

  /** Joue un échantillon ; `tenue` limite sa durée avec une extinction douce. */
  echantillon(tampon: AudioBuffer, vitesse: number, t: number, force: number, canal: Instrument | AudioNode, tenue = Infinity): void {
    const s = this.ctx.createBufferSource();
    s.buffer = tampon;
    s.playbackRate.value = vitesse;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(force, t);
    let fin = t + tampon.duration / vitesse;
    if (t + tenue + 0.3 < fin) {
      g.gain.setTargetAtTime(0, t + tenue, 0.08);
      fin = t + tenue + 0.6;
    }
    s.connect(g).connect(typeof canal === 'string' ? this.canal(canal) : canal);
    this.lancer(s, t, fin + 0.02, g);
  }

  /** Son tenu à onde harmonique, avec vibrato éventuel qui s'installe. */
  private tenue(n: NoteSon, onde: 'viele' | 'cordes' | 'bourdon', montee: number, descente: number, vibHz = 0, vibCents = 0, desaccord = 0): void {
    const { env, fin } = this.enveloppe(n.t, n.duree, n.force, montee, descente);
    const o = this.ctx.createOscillator();
    o.setPeriodicWave(this.banque.onde(onde));
    o.frequency.value = frequence(n.midi);
    o.detune.value = desaccord;
    o.connect(env).connect(this.canal(n.instr));
    if (vibCents > 0 && n.duree > 0.35) this.vibrato(o, n.t, fin, vibHz, vibCents);
    this.lancer(o, n.t, fin, env);
  }

  private vibrato(cible: OscillatorNode, t: number, fin: number, hz: number, cents: number): void {
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = hz;
    const prof = this.ctx.createGain();
    prof.gain.setValueAtTime(0, t);
    prof.gain.linearRampToValueAtTime(cents, t + 0.45);
    lfo.connect(prof).connect(cible.detune);
    this.lancer(lfo, t, fin, prof);
  }

  private flute(n: NoteSon): void {
    const f = frequence(n.midi);
    const { env, fin } = this.enveloppe(n.t, n.duree, n.force, 0.06, 0.12);
    const o = this.ctx.createOscillator();
    o.setPeriodicWave(this.banque.onde('flute'));
    // Le souffle fait monter la note de quelques cents à l'attaque.
    o.detune.setValueAtTime(-18, n.t);
    o.detune.linearRampToValueAtTime(0, n.t + 0.07);
    o.frequency.value = f;
    o.connect(env).connect(this.canal('flute'));
    if (n.duree > 0.35) this.vibrato(o, n.t, fin, 4.8, 11);
    this.lancer(o, n.t, fin, env);
    // Souffle : bruit étroit autour de la note.
    const b = this.ctx.createBufferSource();
    b.buffer = this.banque.bruit();
    b.loop = true;
    const filtre = this.ctx.createBiquadFilter();
    filtre.type = 'bandpass';
    filtre.frequency.value = f * 1.5;
    filtre.Q.value = 1.4;
    const s = this.enveloppe(n.t, n.duree, n.force * 0.1, 0.04, 0.1);
    b.connect(filtre).connect(s.env).connect(this.canal('flute'));
    this.lancer(b, n.t, s.fin, s.env);
  }

  private cor(n: NoteSon): void {
    const f = frequence(n.midi);
    const { env, fin } = this.enveloppe(n.t, n.duree, n.force, 0.09, 0.22);
    const o = this.ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f;
    o.detune.setValueAtTime(-25, n.t);
    o.detune.linearRampToValueAtTime(0, n.t + 0.1);
    // Le cuivre s'ouvre à l'attaque puis se referme.
    const filtre = this.ctx.createBiquadFilter();
    filtre.type = 'lowpass';
    filtre.Q.value = 0.5;
    const ouvert = Math.min(2400, f * (2.2 + n.force * 3));
    filtre.frequency.setValueAtTime(f * 1.2, n.t);
    filtre.frequency.linearRampToValueAtTime(ouvert, n.t + 0.12);
    filtre.frequency.setTargetAtTime(Math.min(ouvert, f * 2.6), n.t + 0.14, 0.25);
    o.connect(filtre).connect(env).connect(this.canal('cor'));
    this.lancer(o, n.t, fin, env);
  }

  /** Coupe tout. À n'appeler qu'une fois la sortie déjà muette. */
  arreter(): void {
    for (const s of this.sources) {
      s.onended = null;
      try {
        s.stop();
      } catch {
        /* source déjà arrêtée */
      }
      s.disconnect();
    }
    this.sources.clear();
    for (const n of this.noeuds) n.disconnect();
    this.noeuds.length = 0;
    this.canaux.clear();
  }
}
