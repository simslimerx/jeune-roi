/**
 * Une partie entière, du château au couronnement puis une Ère, sur trois mondes,
 * avec le résolveur simple. Voir sim-conquerant.ts. CONQUETE=1 affiche le journal.
 */
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, SiteKind } from '../src/contracts';
import type { WorldConfig } from '../src/contracts';
import { DATA } from '../src/data';
import { recomputeAll } from '../src/sim';
import { caseDe, couronner, jouer, montrer } from './sim-conquerant';

const MONDES: [string, WorldConfig][] = [
  ['8 capitales', { seed: 42, villages: 400, camps: 60, capitals: 8 }],
  ['1 capitale', { seed: 7, villages: 50, camps: 60, capitals: 1 }],
  ['20 capitales', { seed: 2024, villages: 300, camps: 140, capitals: 20 }],
];

describe('du château au couronnement, par les armes', () => {
  it.each(MONDES)('%s', (_, config) => {
    const c = jouer(config);
    const { s } = c;
    try {
      couronner(c);

      // 3. Une Ère.
      const e = s.startEra();
      if (!e.ok) throw new Error(e.reason);
      const rivales = e.siteIds.map((id) => s.state.world.sites[id]).filter((x) => x.kind === SiteKind.Capitale);
      c.noter(`Ère 1 : ${rivales.length} capitale(s), tier ${rivales.map((x) => x.tier).join()} + ${DATA.eras[0].tierBonus}`);
      for (const k of rivales) c.noter(`capitale d'Ère prise avec ${c.prendre(k)} soldats, armes ${s.weaponTier().tier}`);
      expect(s.eraStatus()).toMatchObject({ era: 1, remainingInEra: 0 });
      expect(s.summary().eras).toBe(1);
      expect(s.state.cheat.autoWin).toBe(false);
      expect(recomputeAll(s)).toEqual([]);
    } finally {
      montrer(c);
    }
  }, 600_000);
});

describe('du château au couronnement, sans aucune bataille', () => {
  it('tout contre de l’or', () => {
    const c = jouer(MONDES[0][1]);
    const { s } = c;
    try {
      c.monter(4);
      let depense = 0;
      for (const k of [...c.restants(SiteKind.Camp).filter((x) => !x.island).slice(0, 3), ...c.restants(SiteKind.Fort).filter((x) => !x.island).slice(0, 2), ...c.restants(SiteKind.Capitale)]) {
        c.approcher(k);
        const prix = s.bribeCost(k.id);
        if (!s.reachSite(k.id).via && !k.island) c.couloir((i) => [i - 1, i + 1, i - MAP_SIZE, i + MAP_SIZE].some((j) => s.state.world.guardOf[j] === k.id));
        if (!s.reachSite(k.id).via) c.naviguer(caseDe(k));
        expect(s.reachSite(k.id).via, `lieu ${k.id}`).not.toBeNull();
        expect(s.bribeSite(k.id)).toEqual({ ok: true });
        depense += prix;
        c.noter(`${['', 'camp', 'fort', 'capitale'][k.kind]} de tier ${k.tier}${k.island ? ' (île)' : ''} soumis pour ${Math.round(prix).toLocaleString('fr')} or`);
      }
      c.noter(`COURONNEMENT, ${Math.round(depense).toLocaleString('fr')} or en soumissions`);
      expect(s.state.crowned).toBe(true);
      expect(s.summary()).toMatchObject({ battlesWon: 0, battlesLost: 0, capitals: 8 });
      expect(recomputeAll(s)).toEqual([]);
    } finally {
      montrer(c);
    }
  }, 600_000);
});
