import type { Item, Personaje, RanuraEquipo } from './types';
import { uid } from './rules';

/**
 * Canalizadores (Sistema de carga v1.3, Катя 21-dic): arcano, druídico y símbolo sagrado.
 * - Sueltos: un objeto Diminuto (subtipo = su clase) con `Item.activo`.
 * - Unidos a otro objeto: en `Item.canalizadores` del objeto (no cambia su tamaño; se va con él).
 * Varios de la misma clase, pero solo 1 activo por clase. Funciona (es foco) si está activo y equipado:
 * el suelto en una mano; el unido, en un objeto que esté en un hueco del equipo (manos incluidas).
 */
export const CLASES_CANAL = ['Canalizador arcano', 'Canalizador druídico', 'Símbolo sagrado'] as const;
export type ClaseCanal = typeof CLASES_CANAL[number];
export const PRECIO_CANAL: Record<ClaseCanal, string> = { 'Canalizador arcano': '1po', 'Canalizador druídico': '1po', 'Símbolo sagrado': '5po' };
export interface Canal { id: string; clase: ClaseCanal; activo?: boolean }

export const claseCanal = (it: Item | null | undefined): ClaseCanal | null => {
  const n = it?.subtipo ?? it?.nombre;
  return (CLASES_CANAL as readonly string[]).includes(n ?? '') ? (n as ClaseCanal) : null;
};
export const esCanalSuelto = (it: Item | null | undefined) => !!claseCanal(it);

/** Nombre con sus canalizadores unidos: «Anillo · Canalizador arcano». */
export const nombreConCanales = (it: Item, nombre = it.nombre) => [nombre, ...(it.canalizadores ?? []).map((c) => c.clase)].join(' · ');

const MANOS: RanuraEquipo[] = ['manoHabil', 'manoTorpe'];

export interface CanalVisto { id: string; clase: ClaseCanal; activo: boolean; /** Funciona ahora: activo y equipado. */ equipado: boolean; suelto: boolean; /** Objeto que lo lleva (unidos) o el propio canalizador (sueltos). */ item: Item; ranura?: RanuraEquipo }

/** Recorre todo lo que lleva el personaje (equipo, mochila, cinturón, contenidos, bolsillos y lo atado). */
export function cadaItem(p: Personaje, f: (it: Item, ranura?: RanuraEquipo) => void) {
  const ver = (l: (Item | null | undefined)[]) => {
    for (const it of l) {
      if (!it) continue;
      f(it);
      if (it.contenido) ver(it.contenido);
      if (it.bolsillos) ver(it.bolsillos.flatMap((b) => [b.item, ...(b.mas ?? [])]));
      if (it.atado) ver(Object.values(it.atado).flat());
      if (it.liquido) f(it.liquido.item);
    }
  };
  for (const [r, it] of Object.entries(p.equipo) as [RanuraEquipo, Item | null][]) {
    if (!it) continue;
    f(it, r);
    if (it.contenido) ver(it.contenido);
    if (it.bolsillos) ver(it.bolsillos.flatMap((b) => [b.item, ...(b.mas ?? [])]));
    if (it.atado) ver(Object.values(it.atado).flat());
  }
  ver(p.mochila); ver(p.cinturon.items);
}

/** Todos los canalizadores del personaje, sueltos y unidos. */
export function canalesDe(p: Personaje): CanalVisto[] {
  const out: CanalVisto[] = [];
  cadaItem(p, (it, ranura) => {
    const cl = claseCanal(it);
    if (cl) out.push({ id: it.id, clase: cl, activo: !!it.activo, equipado: !!ranura && MANOS.includes(ranura), suelto: true, item: it, ranura });
    for (const c of it.canalizadores ?? []) out.push({ id: c.id, clase: c.clase, activo: !!c.activo, equipado: !!ranura, suelto: false, item: it, ranura });
  });
  return out;
}
/** Los que cuentan como foco ahora (activos y equipados). */
export const focosActivos = (p: Personaje) => canalesDe(p).filter((c) => c.activo && c.equipado);

/** Activa uno (y apaga los demás de su clase) o lo apaga. */
export function activarCanal(p: Personaje, id: string, activo = true) {
  const todos = canalesDe(p);
  const este = todos.find((c) => c.id === id);
  if (!este) return;
  cadaItem(p, (it) => {
    const fijar = (x: { id: string; activo?: boolean }) => { if (x.id === id) x.activo = activo; else if (activo) x.activo = false; };
    if (claseCanal(it) === este.clase) fijar(it);
    for (const c of it.canalizadores ?? []) if (c.clase === este.clase) fijar(c);
  });
}

/** Al conseguir un canalizador nuevo: activo solo si no hay otro activo de su clase. */
export const debeActivarse = (p: Personaje, clase: ClaseCanal) => !canalesDe(p).some((c) => c.clase === clase && c.activo);

/** Une un canalizador suelto (ya sacado del inventario) al objeto con ese id. */
export function unirCanal(host: Item, suelto: Item) {
  const clase = claseCanal(suelto)!;
  host.canalizadores = [...(host.canalizadores ?? []), { id: suelto.id || uid(), clase, activo: !!suelto.activo }];
}
