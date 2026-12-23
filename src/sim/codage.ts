/**
 * Codage compact pour la sauvegarde : entiers à longueur variable (varint),
 * suites répétées (RLE), base64. Écrit à la main pour ne dépendre ni du
 * navigateur (btoa) ni de Node (Buffer).
 */

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const INVERSE = new Uint8Array(128).fill(255);
for (let i = 0; i < 64; i++) INVERSE[ALPHABET.charCodeAt(i)] = i;

function versBase64(o: number[]): string {
  const morceaux: string[] = [];
  let s = '';
  for (let i = 0; i < o.length; i += 3) {
    const n = (o[i] << 16) | ((o[i + 1] ?? 0) << 8) | (o[i + 2] ?? 0);
    s += ALPHABET[n >> 18] + ALPHABET[(n >> 12) & 63];
    if (i + 1 < o.length) s += ALPHABET[(n >> 6) & 63];
    if (i + 2 < o.length) s += ALPHABET[n & 63];
    if (s.length > 8192) {
      morceaux.push(s);
      s = '';
    }
  }
  return morceaux.join('') + s;
}

function depuisBase64(s: string): Uint8Array {
  const o = new Uint8Array(Math.floor((s.length * 3) / 4));
  let n = 0;
  let bits = 0;
  let k = 0;
  for (let i = 0; i < s.length; i++) {
    const v = INVERSE[s.charCodeAt(i) & 127];
    if (v === 255) throw new Error('Sauvegarde abîmée : caractère inattendu.');
    n = ((n << 6) | v) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      o[k++] = (n >> bits) & 255;
    }
  }
  return o;
}

/** Écrit des entiers positifs (jusqu'à 2^53). */
export class Ecrivain {
  private readonly o: number[] = [];
  entier(v: number): void {
    while (v >= 128) {
      this.o.push((v % 128) + 128);
      v = Math.floor(v / 128);
    }
    this.o.push(v);
  }
  fin(): string {
    return versBase64(this.o);
  }
}

export class Lecteur {
  private readonly o: Uint8Array;
  private i = 0;
  constructor(s: string) {
    this.o = depuisBase64(s);
  }
  get fini(): boolean {
    return this.i >= this.o.length;
  }
  entier(): number {
    let v = 0;
    for (let f = 1; ; f *= 128) {
      if (this.i >= this.o.length) throw new Error('Sauvegarde abîmée : données tronquées.');
      const b = this.o[this.i++];
      v += (b & 127) * f;
      if (b < 128) return v;
    }
  }
}

/** Longueurs des suites alternées 0, 1, 0, 1... des cases dont le bit `masque` est levé. La fin à 0 est omise. */
export function coderBits(t: Uint8Array, masque: number): string {
  const e = new Ecrivain();
  let etat = false;
  let debut = 0;
  for (let i = 0; i < t.length; i++) {
    if ((t[i] & masque) !== 0 !== etat) {
      e.entier(i - debut);
      debut = i;
      etat = !etat;
    }
  }
  if (etat) e.entier(t.length - debut);
  return e.fin();
}

/** Appelle fn(i) pour chaque case à 1, dans l'ordre. */
export function lireBits(s: string, taille: number, fn: (i: number) => void): void {
  const l = new Lecteur(s);
  let i = 0;
  for (let un = false; !l.fini; un = !un) {
    const fin = i + l.entier();
    if (fin > taille) throw new Error('Sauvegarde abîmée : plus de cases que la carte.');
    if (un) for (; i < fin; i++) fn(i);
    i = fin;
  }
}

/** Suites (valeur, longueur). La fin à 0 est omise. */
export function coderValeurs(t: ArrayLike<number>, n = t.length): string {
  const e = new Ecrivain();
  while (n > 0 && t[n - 1] === 0) n--;
  for (let i = 0; i < n; ) {
    let j = i + 1;
    while (j < n && t[j] === t[i]) j++;
    e.entier(t[i]);
    e.entier(j - i);
    i = j;
  }
  return e.fin();
}

/** Appelle fn(i, valeur) pour chaque valeur non nulle, dans l'ordre. */
export function lireValeurs(s: string, taille: number, fn: (i: number, v: number) => void): void {
  const l = new Lecteur(s);
  for (let i = 0; !l.fini; ) {
    const v = l.entier();
    const fin = i + l.entier();
    if (fin > taille) throw new Error('Sauvegarde abîmée : suite trop longue.');
    if (v !== 0) for (let k = i; k < fin; k++) fn(k, v);
    i = fin;
  }
}
