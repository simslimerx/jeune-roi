import { describe, expect, it } from 'vitest';
import type { SfxName } from '../src/contracts';
import { LimiteurDebit, MAX_EFFETS, REGLES } from '../src/audio/debit';
import { NOMS_EFFETS } from '../src/audio/effets';
import { AUDIO, MOTEUR } from '../src/audio/index';
import { courbeVolume } from '../src/audio/moteur';

describe('limitation du débit', () => {
  it('50 achats instantanés donnent un tintement et une seule bourse', () => {
    const l = new LimiteurDebit();
    const joues = Array.from({ length: 50 }, () => l.demander('achat', 1)).filter((d) => d !== null);
    expect(joues.map((d) => d.nom)).toEqual(['achat', 'achat-lot']);
  });

  it('50 achats étalés sur une seconde restent sous six sons', () => {
    const l = new LimiteurDebit();
    const joues = Array.from({ length: 50 }, (_, i) => l.demander('achat', 1 + i * 0.02)).filter((d) => d !== null);
    expect(joues.length).toBeLessThan(6);
    expect(joues.some((d) => d.nom === 'achat-lot')).toBe(true);
  });

  it('des achats calmes sonnent tous, à pleine force', () => {
    const l = new LimiteurDebit();
    for (let i = 0; i < 10; i++) expect(l.demander('achat', i * 2)).toEqual({ nom: 'achat', force: 1 });
  });

  it('étouffe les répétitions rapprochées puis s’en remet', () => {
    const l = new LimiteurDebit();
    const f = Array.from({ length: 12 }, (_, i) => l.demander('epee', i * 0.1)!.force);
    expect(f[0]).toBe(1);
    expect(f[4]).toBeLessThan(f[1]!);
    expect(Math.min(...f)).toBeGreaterThanOrEqual(0.4);
    expect(l.demander('epee', 10)!.force).toBe(1);
  });

  it('respecte l’écart minimal de chaque effet et borne la polyphonie', () => {
    for (const nom of NOMS_EFFETS) {
      const l = new LimiteurDebit();
      const t: number[] = [];
      for (let i = 0; i < 2000; i++) if (l.demander(nom, i / 200)?.nom === nom) t.push(i / 200);
      for (let i = 1; i < t.length; i++) expect(t[i]! - t[i - 1]!).toBeGreaterThanOrEqual(REGLES[nom].ecart - 1e-9);
    }
    const l = new LimiteurDebit();
    const ordinaires = NOMS_EFFETS.filter((n) => !REGLES[n].important);
    expect(ordinaires.length).toBeGreaterThan(MAX_EFFETS);
    expect(ordinaires.filter((n) => l.demander(n, 0)).length).toBe(MAX_EFFETS);
    expect(l.demander('raid', 0)).not.toBeNull();
  });
});

describe('API sans Web Audio (Node)', () => {
  it('tous les appels sont sans effet et sans erreur', () => {
    const tout = () => {
      AUDIO.setMood({ kind: 'rang', rank: 3 });
      AUDIO.setMusicVolume(0.5);
      AUDIO.setSfxVolume(Number.NaN);
      for (const n of NOMS_EFFETS) AUDIO.sfx(n);
      AUDIO.sfx('inconnu' as SfxName);
      AUDIO.suspend();
      AUDIO.resume();
      AUDIO.setMood({ kind: 'silence' });
    };
    expect(tout).not.toThrow();
    expect(() => AUDIO.unlock()).not.toThrow();
    expect(tout).not.toThrow();
    expect(MOTEUR.diagnostic()).toMatchObject({ etat: 'absent', couches: 0, minuteur: false });
  });

  it('la courbe de volume est bornée et monotone', () => {
    expect([courbeVolume(-1), courbeVolume(0), courbeVolume(1), courbeVolume(9), courbeVolume(Number.NaN)]).toEqual([0, 0, 1, 1, 0]);
    expect(courbeVolume(0.5)).toBeLessThan(courbeVolume(0.6));
  });
});
