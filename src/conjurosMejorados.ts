import type { Personaje } from './types';

/**
 * Regla de la casa: aprender un conjuro que ya tienes (por otra clase, rasgo o dote) no lo duplica.
 * Se convierte en «Nombre +», «Nombre ++»…: se ve una sola vez, en el grupo con mejor ataque/CD,
 * y su texto es editable (cada partida mejora distinto). Al quitar uno se vuelve al estado anterior.
 * Vale para todos los conjuros (se probó primero con Bola de fuego).
 * Si hay empate de ataque/CD, el jugador elige dónde va (p.ubicacionMejorados).
 */
const clave = (n: string) => n.toLocaleLowerCase('es');
export const esMejorable = (_nombre: string) => true;

export const nombreMejorado = (nombre: string, plus: number) => (plus > 0 ? `${nombre} ${'+'.repeat(plus)}` : nombre);

/** Índices de p.conjuros con el mismo conjuro (mejorable). */
/** Los conjuros con cargas nunca se juntan con otros: van siempre aparte. */
export const conCargas = (c: { fijo?: { cargas?: unknown } }) => !!c.fijo?.cargas;
export const copias = (p: Personaje, nombre: string) => p.conjuros.map((c, i) => (clave(c.nombre) === clave(nombre) && !conCargas(c) ? i : -1)).filter((i) => i >= 0);

/**
 * Qué copia se ve de cada conjuro repetido y cuántos «+» lleva.
 * `potencia(i)` = [ataque, CD] del grupo de la copia i: gana la mayor (a igualdad, la primera).
 */
export function resolverMejorados(p: Personaje, _potencia?: (i: number) => [number, number], _grupo?: (i: number) => string): { ocultos: Set<number>; plus: Map<number, number>; empates: Map<number, number[]> } {
  // Todas las copias se convierten en «+» (cada una en su grupo, con su ataque y CD) y comparten el texto mejorado.
  const ocultos = new Set<number>(), plus = new Map<number, number>(), empates = new Map<number, number[]>();
  const vistos = new Set<string>();
  p.conjuros.forEach((c) => {
    const k = clave(c.nombre);
    if (vistos.has(k) || !esMejorable(c.nombre) || conCargas(c)) return;
    vistos.add(k);
    const idx = copias(p, c.nombre);
    if (idx.length < 2) return;
    idx.forEach((i) => plus.set(i, idx.length - 1));
  });
  return { ocultos, plus, empates };
}

export function fijarUbicacion(x: Personaje, nombre: string, grupo: string) { x.ubicacionMejorados = { ...(x.ubicacionMejorados ?? {}), [clave(nombre)]: grupo }; }

/** Texto de la versión mejorada (nivel de «+»): el guardado o, si no hay, el del conjuro base. */
export const textoMejorado = (p: Personaje, nombre: string, plus: number, base: string) => p.mejorasConjuro?.[clave(nombre)]?.[plus - 1] ?? base;
export function fijarTextoMejorado(x: Personaje, nombre: string, plus: number, texto: string) {
  const m = { ...(x.mejorasConjuro ?? {}) };
  const l = [...(m[clave(nombre)] ?? [])];
  while (l.length < plus - 1) l.push(l[l.length - 1] ?? '');
  l[plus - 1] = texto;
  m[clave(nombre)] = l;
  x.mejorasConjuro = m;
}

/** Quita la última copia que se puede quitar (la añadida a mano más reciente) y recorta los textos guardados. */
export function quitarCopia(x: Personaje, nombre: string): boolean {
  const idx = copias(x, nombre).filter((i) => !x.conjuros[i].origen);
  if (!idx.length) return false;
  x.conjuros.splice(idx[idx.length - 1], 1);
  const quedan = copias(x, nombre).length - 1;
  const k = clave(nombre);
  if (x.mejorasConjuro?.[k]) {
    const m = { ...x.mejorasConjuro };
    if (quedan > 0) m[k] = m[k].slice(0, quedan); else delete m[k];
    x.mejorasConjuro = m;
  }
  return true;
}

/** Quita (u oculta) una copia concreta de un conjuro repetido: «Bola de fuego ++» pasa a «Bola de fuego +». */
export function quitarCopiaIdx(x: Personaje, i: number, ocultar: boolean) {
  const c = x.conjuros[i];
  if (!c) return;
  x.conjuros.splice(i, 1);
  if (ocultar) { x.ocultos = { ...(x.ocultos ?? {}), conjuros: [...(x.ocultos?.conjuros ?? []), c] }; return; }
  if (c.origen) x.conjurosQuitados = [...(x.conjurosQuitados ?? []), `${c.origen}|${c.nombre}`];
  const quedan = copias(x, c.nombre).length - 1;
  const k = clave(c.nombre);
  if (x.mejorasConjuro?.[k]) {
    const m = { ...x.mejorasConjuro };
    if (quedan > 0) m[k] = m[k].slice(0, quedan); else delete m[k];
    x.mejorasConjuro = m;
  }
}

/** Quita (u oculta) varias copias a la vez; las demás forman el conjuro que quede («++» → «+»…). */
export function quitarCopias(x: Personaje, idx: number[], ocultar: boolean) {
  for (const i of [...idx].sort((a, b) => b - a)) quitarCopiaIdx(x, i, ocultar);
}
