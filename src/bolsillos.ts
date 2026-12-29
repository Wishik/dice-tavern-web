import type { Bolsillo, Item } from './types';
import { tamanoDe } from './huecos';
import { firmaObjeto } from './rules';

/**
 * Bolsillos (Катя 29-dic): un objeto pequeño solo, o hasta 20 diminutos, que pueden mezclarse
 * (los iguales se apilan). Lo primero va en `item` y el resto en `mas`.
 */
export const MAX_DIMINUTOS_BOLSILLO = 20;

export const objetosBolsillo = (b: Bolsillo | undefined | null): Item[] => (b ? [b.item, ...(b.mas ?? [])].filter((x): x is Item => !!x) : []);

const noVa = (it: Item) => ['contenedor', 'contenedorMunicion', 'mochila'].includes(it.tipo) || !['diminuto', 'pequeno'].includes(tamanoDe(it));

/** Cuántas unidades de `it` caben aún en el bolsillo (0 = no cabe). */
export function cabenEnBolsillo(b: Bolsillo, it: Item): number {
  if (noVa(it)) return 0;
  const hay = objetosBolsillo(b);
  if (tamanoDe(it) === 'pequeno') return hay.length ? 0 : 1;
  if (hay.some((y) => tamanoDe(y) !== 'diminuto')) return 0;
  return Math.max(0, MAX_DIMINUTOS_BOLSILLO - hay.reduce((s, y) => s + Math.max(1, y.cantidad), 0));
}

export function motivoBolsillo(b: Bolsillo, it: Item): string | null {
  if (noVa(it)) return 'Solo objetos pequeños o diminutos.';
  if (cabenEnBolsillo(b, it) > 0) return null;
  const hay = objetosBolsillo(b);
  if (hay.some((y) => tamanoDe(y) !== 'diminuto')) return 'Lleno: un objeto pequeño ocupa todo el bolsillo.';
  if (tamanoDe(it) === 'pequeno') return 'Un objeto pequeño necesita el bolsillo vacío.';
  return `Lleno: ya hay ${MAX_DIMINUTOS_BOLSILLO} diminutos.`;
}

/** Mete `y` (ya sacado de donde estaba, con la cantidad que cabe) en el bolsillo; los iguales se apilan. */
export function meterEnBolsillo(b: Bolsillo, y: Item) {
  const igual = objetosBolsillo(b).find((z) => firmaObjeto(z) === firmaObjeto(y));
  if (igual) { igual.cantidad += y.cantidad; return; }
  if (!b.item) { b.item = y; return; }
  b.mas = [...(b.mas ?? []), y];
}

/** Saca `n` del objeto (por id) del bolsillo; devuelve lo sacado. */
export function sacarDeBolsillo(b: Bolsillo, id: string, n: number, nuevoId: () => string): Item | null {
  const x = objetosBolsillo(b).find((y) => y.id === id);
  if (!x) return null;
  if (n < x.cantidad) { x.cantidad -= n; return { ...structuredClone(x), id: nuevoId(), cantidad: n }; }
  if (b.item?.id === id) b.item = b.mas?.shift() ?? null;
  else b.mas = (b.mas ?? []).filter((y) => y.id !== id);
  if (!b.mas?.length) delete b.mas;
  if (!b.item) delete b.cd;
  return x;
}
