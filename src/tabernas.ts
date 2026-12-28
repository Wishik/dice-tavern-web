import type { Item } from './types';
import type { Alijo } from './alijos';
import { esRecipiente, precioPC } from './contenedores';
import { bebidaDe } from './estadosBase';
import { comidaDe } from './usar';

/** Tabernas del máster (Катя, 28-dic): alijos con este prefijo; los jugadores con acceso usan lo que hay allí sin cogerlo. */
export const PREFIJO_TABERNA = '🍺 ';
export const esTaberna = (a: Alijo, master: string) => !a.suelo && a.creador === master && a.nombre.startsWith(PREFIJO_TABERNA);
export const nombreTaberna = (a: Alijo) => a.nombre.replace(PREFIJO_TABERNA, '');

export type UsoTaberna =
  | { tipo: 'bebida'; nombre: string; precioUso: number }
  | { tipo: 'comida'; nombre: string; precioComida: number; usosUnidad: number }
  | { tipo: 'otro'; nombre: string; precio: number };

/** Qué es el objeto y cuánto cuesta (solo el producto, sin el recipiente). */
export function usoTaberna(it: Item): UsoTaberna {
  if (esRecipiente(it) && it.liquido) {
    const l = it.liquido.item;
    if (bebidaDe(l.nombre)) return { tipo: 'bebida', nombre: l.nombre, precioUso: precioPC(l.precio) };
  }
  if (bebidaDe(it.nombre) && !esRecipiente(it)) return { tipo: 'bebida', nombre: it.nombre, precioUso: precioPC(it.precio) };
  if (comidaDe(it)) {
    const n = it.gasto?.tipo === 'usos' && (it.gasto.n ?? 0) > 0 ? it.gasto.n! : 1;
    return { tipo: 'comida', nombre: it.nombre, precioComida: precioPC(it.precio) / n, usosUnidad: n };
  }
  return { tipo: 'otro', nombre: it.nombre, precio: precioPC(it.precio) };
}

/** Usos que quedan en la taberna (bebida: 1 unidad = 1 uso salvo recipientes con usos dentro; comida: unidades × usos). */
export function usosDisponibles(it: Item): number {
  if (it.ilimitado) return Infinity;
  const u = usoTaberna(it);
  if (u.tipo === 'bebida' && esRecipiente(it) && it.liquido) return it.liquido.usos;
  const n = u.tipo === 'comida' ? u.usosUnidad : 1;
  return Math.max(0, (it.cantidad - 1) * n + (it.queda ?? n));
}

/** Gasta g usos del objeto de la taberna. null = se acaba (quitarlo). Ilimitado: no cambia. */
export function gastarEnTaberna(it: Item, g: number): Item | null {
  if (it.ilimitado) return it;
  const u = usoTaberna(it);
  if (u.tipo === 'bebida' && esRecipiente(it) && it.liquido) {
    const usos = it.liquido.usos - g;
    return usos > 1e-9 ? { ...it, liquido: { ...it.liquido, usos } } : null;
  }
  const n = u.tipo === 'comida' ? u.usosUnidad : 1;
  const total = usosDisponibles(it) - g;
  if (total <= 1e-9) return null;
  const cantidad = Math.ceil(total / n - 1e-9);
  const queda = Math.round((total - (cantidad - 1) * n) * 100) / 100;
  const y: Item = { ...it, cantidad };
  if (n > 1 && queda < n) y.queda = queda; else delete y.queda;
  return y;
}
