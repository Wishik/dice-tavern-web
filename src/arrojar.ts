import type { Item } from './types';
import { tamanoDe } from './huecos';
import { esFragil, esRecipiente, litrosUso } from './contenedores';

/**
 * Arrojar recipientes y contenedores en combate (Катя 30-dic). Solo informa: lo que pase en la zona lo decide el DM.
 * Alcance máximo (sin largo): mediano o menor 10 pies + 5 por cada +1 de FUE; grande 5 + 5 por cada +1.
 * Zona según lo que lleva dentro: ≤0,25 L 1 objetivo; ≤2 L 1 casilla; más, 10×10 pies; sin líquido, 1 objetivo.
 */
const EXCLUIDOS = /^(ácido|acido|fuego de alquimista|agua bendita)/i;
const liquidoExcluido = (it: Item) => !!it.liquido && EXCLUIDOS.test(it.liquido.item.subtipo ?? it.liquido.item.nombre);
/** Enorme: solo con FUE 17 o más (Катя 30-dic), y como mucho a 10 pies. Gargantuesco, nunca. */
export function puedeArrojar(it: Item | null | undefined, fue = 10): boolean {
  if (!it) return false;
  if (!esRecipiente(it) && it.tipo !== 'contenedor') return false;
  if (tamanoDe(it) === 'gargantuesco' || (tamanoDe(it) === 'enorme' && fue < 17)) return false;
  return !liquidoExcluido(it);
}
export type ZonaArrojar = 'objetivo' | 'casilla' | 'zona2x2';
export interface DatosArrojar {
  alcance: number; zona: ZonaArrojar; zonaTexto: string; litros: number; liquido?: string;
  /** 0 no, 1 Inflamable, 2 Altamente inflamable. */ inflamable: 0 | 1 | 2;
  caCasilla: number; dano: boolean; fragil: boolean; contenido: number;
}
const inflamableDe = (l: Item): 0 | 1 | 2 => {
  const t = [l.descripcion, ...Object.values(l.detalles ?? {})].join(' ');
  return /altamente inflamable/i.test(t) ? 2 : /inflamable/i.test(t) ? 1 : 0;
};
export function datosArrojar(it: Item, modFue: number): DatosArrojar {
  const t = tamanoDe(it);
  const grande = t === 'grande';
  const f = Math.max(0, modFue);
  const litros = it.liquido ? it.liquido.usos * litrosUso(it.liquido.item) : 0;
  const zona: ZonaArrojar = !litros || litros <= 0.25 + 1e-9 ? 'objetivo' : litros <= 2 + 1e-9 ? 'casilla' : 'zona2x2';
  return {
    alcance: t === 'enorme' ? 10 : (grande ? 5 : 10) + 5 * f,
    zona,
    zonaTexto: zona === 'objetivo' ? '1 objetivo' : zona === 'casilla' ? '1 casilla (5×5 pies)' : '10×10 pies (2×2 casillas)',
    litros,
    liquido: it.liquido?.item.nombre,
    inflamable: it.liquido ? inflamableDe(it.liquido.item) : 0,
    // CA de casilla siempre 10, sea cual sea el tamaño y la FUE (Катя 30-dic: como una criatura sin armadura que no se mueve).
    caCasilla: 10,
    dano: !['diminuto', 'pequeno'].includes(t),
    fragil: esRecipiente(it) && esFragil(it),
    contenido: (it.contenido ?? []).length,
  };
}
/** Lo que cae al suelo tras arrojarlo: el recipiente vacío (si no es frágil) y lo que llevaba dentro un contenedor. */
export function caidaArrojar(it: Item, d: DatosArrojar, nuevoId: () => string): Item[] {
  const out: Item[] = [];
  if (!d.fragil) { const y: Item = { ...structuredClone(it), id: nuevoId(), cantidad: 1 }; delete y.liquido; delete y.contenido; out.push(y); }
  for (const c of it.contenido ?? []) out.push(structuredClone(c));
  return out;
}
