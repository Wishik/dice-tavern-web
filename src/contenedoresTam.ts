import type { Item, Tamano } from './types';
import { textoPC } from './monedero';

/**
 * Contenedores de tamaño ajustable (Катя 29-dic): uno de cada (Bolsa, Saco, Cesta, Cofre, Barril); al añadirlo se elige
 * su tamaño y su capacidad en unidades. Precios y capacidades máximas: propuesta de Claude, pendiente de revisar con Катя.
 */
export interface TipoContenedor { clase: 'flexible' | 'rigido'; tamanos: Tamano[]; /** Precio en pc de 100 unidades de capacidad. */ base: number; litros?: boolean }
export const TIPOS_CONTENEDOR: Record<string, TipoContenedor> = {
  Bolsa: { clase: 'flexible', tamanos: ['diminuto', 'pequeno', 'mediano', 'grande'], base: 100 },
  Saco: { clase: 'flexible', tamanos: ['pequeno', 'mediano', 'grande'], base: 1 },
  Cesta: { clase: 'rigido', tamanos: ['pequeno', 'mediano', 'grande', 'enorme'], base: 20 },
  Cofre: { clase: 'rigido', tamanos: ['diminuto', 'pequeno', 'mediano', 'grande', 'enorme', 'gargantuesco'], base: 100 },
  Barril: { clase: 'rigido', tamanos: ['pequeno', 'mediano', 'grande', 'enorme', 'gargantuesco'], base: 30, litros: true },
};
/** Capacidad máxima (unidades) según el tamaño del contenedor. */
export const MAX_CAPACIDAD: Record<Tamano, number> = { diminuto: 20, pequeno: 100, mediano: 300, grande: 600, enorme: 1500, gargantuesco: 4000 };
export const NOMBRE_TAMANO: Record<Tamano, string> = { diminuto: 'Diminuto', pequeno: 'Pequeño', mediano: 'Mediano', grande: 'Grande', enorme: 'Enorme', gargantuesco: 'Gargantuesco' };
/** Los antiguos, que pasan a uno de los de arriba. */
const ANTIGUOS: Record<string, string> = { 'bolsa grande': 'Bolsa', 'cesta pequeña': 'Cesta', 'cofre pequeño': 'Cofre', arqueta: 'Cofre', 'arcón': 'Cofre', barrica: 'Barril', barrilete: 'Barril' };

export function tipoContenedor(it: Pick<Item, 'tipo' | 'nombre' | 'subtipo'>): string | null {
  if (it.tipo !== 'contenedor') return null;
  const n = (it.subtipo || it.nombre).trim().toLowerCase();
  return Object.keys(TIPOS_CONTENEDOR).find((k) => k.toLowerCase() === n) ?? ANTIGUOS[n] ?? null;
}
/** Precio: base × (capacidad / 100)^0,7 (los grandes salen algo más baratos por unidad); mínimo 1 pc. */
export const precioContenedor = (tipo: string, cap: number) => Math.max(1, Math.round(TIPOS_CONTENEDOR[tipo].base * Math.pow(cap / 100, 0.7)));
/** Litros de un barril: 1 L por cada 20 unidades (el barril de 3000 unidades, 150 L). */
export const litrosDe = (cap: number) => Math.round((cap / 20) * 10) / 10;

/** Pone tamaño y capacidad a un contenedor ajustable (y su precio, salvo `conservarPrecio`). */
export function ajustarContenedor(it: Item, tamano: Tamano, cap: number, conservarPrecio = false): Item {
  const tipo = tipoContenedor(it);
  if (!tipo) return it;
  const t = TIPOS_CONTENEDOR[tipo];
  const c = Math.max(1, Math.min(MAX_CAPACIDAD[tamano], Math.round(cap)));
  it.nombre = tipo; it.subtipo = tipo;
  it.tamano = tamano; it.capacidadU = c; it.capacidad = Math.max(1, Math.ceil(c / 100));
  it.clase = t.clase; it.tipoM = t.clase === 'rigido' ? 'Contenedor rígido' : 'Contenedor flexible';
  delete it.ocupa;
  if (t.litros) it.litros = litrosDe(c);
  if (!conservarPrecio) it.precio = textoPC(precioContenedor(tipo, c)).replace(/\s+/g, '');
  const ocupa = t.clase === 'rigido' ? `${c < 100 ? 1 : Math.ceil(c / 100) + 1} huecos` : 'vacío 1 hueco; con algo dentro, 1 + 1 por cada 100 unidades usadas';
  it.detalles = { ...(it.detalles ?? {}), Capacidad: `${c} unidades${t.litros ? ` o ${litrosDe(c)} L` : ''}`, Ocupa: ocupa, Tamaño: NOMBRE_TAMANO[tamano] };
  return it;
}

/** Contenedores guardados con el sistema anterior: al tipo único, con su capacidad de antes (100 unidades por hueco). */
export function migrarContenedor(it: Item) {
  if (it.capacidadU !== undefined) return;
  const tipo = tipoContenedor(it);
  if (!tipo) return;
  const cap = (it.capacidad ?? 1) * 100;
  const t = TIPOS_CONTENEDOR[tipo];
  const tam = t.tamanos.find((x) => MAX_CAPACIDAD[x] >= cap) ?? t.tamanos[t.tamanos.length - 1];
  ajustarContenedor(it, tam, cap, true);
}
