import type { Item, Tamano } from './types';
import { textoPC } from './monedero';

/**
 * Contenedores de tamaño ajustable (Катя 29-dic): uno de cada (Bolsa, Saco, Cesta, Cofre, Barril); al añadirlo se elige
 * su tamaño y su capacidad en unidades. Precios y capacidades máximas: propuesta de Claude, pendiente de revisar con Катя.
 */
export interface TipoContenedor { clase: 'flexible' | 'rigido'; tamanos: Tamano[]; /** Precio en pc de 100 de volumen. */ base: number; /** Parte fija del precio en pc (materiales y trabajo: un cofre diminuto no vale lo que una bolsa). */ fijo: number; litros?: boolean; /** Lleva cerradura (el cofre; sin cerradura sería una caja). */ cerradura?: boolean }
export const TIPOS_CONTENEDOR: Record<string, TipoContenedor> = {
  // Катя 30-dic: de más barato a más caro bolsa, saco, cesta, caja, barril y cofre; el precio crece más que los huecos.
  Bolsa: { clase: 'flexible', tamanos: ['diminuto', 'pequeno', 'mediano', 'grande'], base: 50, fijo: 0 },
  Saco: { clase: 'flexible', tamanos: ['pequeno', 'mediano', 'grande', 'enorme'], base: 70, fijo: 0 },
  Cesta: { clase: 'rigido', tamanos: ['pequeno', 'mediano', 'grande', 'enorme'], base: 100, fijo: 0 },
  Caja: { clase: 'rigido', tamanos: ['pequeno', 'mediano', 'grande', 'enorme', 'gargantuesco'], base: 100, fijo: 50 },
  Barril: { clase: 'rigido', tamanos: ['pequeno', 'mediano', 'grande', 'enorme', 'gargantuesco'], base: 150, fijo: 50, litros: true },
  Cofre: { clase: 'rigido', tamanos: ['diminuto', 'pequeno', 'mediano', 'grande', 'enorme', 'gargantuesco'], base: 200, fijo: 100, cerradura: true },
};
/** Capacidad máxima (unidades) según el tamaño del contenedor. */
export const MAX_CAPACIDAD: Record<Tamano, number> = { diminuto: 20, pequeno: 100, mediano: 300, grande: 600, enorme: 1500, gargantuesco: 4000 };
/**
 * Tramos de capacidad por tamaño (Катя 30-dic): al elegir el tamaño se elige directamente uno de estos.
 * Enorme y gargantuesco (cofres, cestas, barriles) siguen el mismo escalado (propuesta de Claude).
 */
export const TRAMOS: Record<Tamano, number[]> = { diminuto: [10, 20], pequeno: [50, 100], mediano: [200, 300], grande: [400, 500, 600], enorme: [900, 1200, 1500], gargantuesco: [2000, 3000, 4000] };
/** Femenino de cada tamaño (bolsa pequeña, cesta mediana). */
const ADJ: Record<Tamano, [string, string]> = { diminuto: ['diminuto', 'diminuta'], pequeno: ['pequeño', 'pequeña'], mediano: ['mediano', 'mediana'], grande: ['grande', 'grande'], enorme: ['enorme', 'enorme'], gargantuesco: ['gargantuesco', 'gargantuesca'] };
const FEMENINO = new Set(['Bolsa', 'Cesta', 'Caja']);
/** «Bolsa pequeña», «Cofre mediano». */
export const nombreContenedor = (tipo: string, tamano: Tamano) => `${tipo} ${ADJ[tamano][FEMENINO.has(tipo) ? 1 : 0]}`;
/** El tramo más cercano de ese tamaño. */
export const tramoCercano = (tamano: Tamano, cap: number) => TRAMOS[tamano].reduce((a, b) => (Math.abs(b - cap) < Math.abs(a - cap) ? b : a));
export const NOMBRE_TAMANO: Record<Tamano, string> = { diminuto: 'Diminuto', pequeno: 'Pequeño', mediano: 'Mediano', grande: 'Grande', enorme: 'Enorme', gargantuesco: 'Gargantuesco' };
/** Los antiguos, que pasan a uno de los de arriba. */
const ANTIGUOS: Record<string, string> = { 'bolsa grande': 'Bolsa', 'cesta pequeña': 'Cesta', 'cofre pequeño': 'Cofre', arqueta: 'Cofre', 'arcón': 'Cofre', barrica: 'Barril', barrilete: 'Barril' };

export function tipoContenedor(it: Pick<Item, 'tipo' | 'nombre' | 'subtipo'>): string | null {
  if (it.tipo !== 'contenedor') return null;
  const n = (it.subtipo || it.nombre).trim().toLowerCase();
  return Object.keys(TIPOS_CONTENEDOR).find((k) => k.toLowerCase() === n) ?? ANTIGUOS[n] ?? null;
}
/** Cerraduras del cofre (Катя 30-dic): las de la tabla de Cerradura, con su precio (pc) y la CD para forzarla. */
export const CERRADURAS = [
  { nombre: 'Simple', pc: 1000, cd: 15 }, { nombre: 'Normal', pc: 5000, cd: 20 }, { nombre: 'De calidad', pc: 20000, cd: 25 }, { nombre: 'Excelente', pc: 50000, cd: 30 },
];
export const cerraduraDe = (it: Item) => CERRADURAS.find((c) => c.nombre === it.detalles?.['Cerradura']) ?? CERRADURAS[0];
/** Precio (Катя 30-dic): fijo + base × (volumen / 100)^1,2: el doble de huecos cuesta más del doble; mínimo 1 pc. */
export const precioContenedor = (tipo: string, cap: number) => Math.max(1, Math.round(TIPOS_CONTENEDOR[tipo].fijo + TIPOS_CONTENEDOR[tipo].base * Math.pow(cap / 100, 1.2)));
/** Litros de un barril: 1 L por cada 20 unidades (el barril de 3000 unidades, 150 L). */
export const litrosDe = (cap: number) => Math.round((cap / 20) * 10) / 10;

/** Pone tamaño y capacidad a un contenedor ajustable (y su precio, salvo `conservarPrecio`). */
export function ajustarContenedor(it: Item, tamano: Tamano, cap: number, conservarPrecio = false): Item {
  const tipo = tipoContenedor(it);
  if (!tipo) return it;
  const t = TIPOS_CONTENEDOR[tipo];
  const c = Math.max(1, Math.min(MAX_CAPACIDAD[tamano], Math.round(cap)));
  it.nombre = nombreContenedor(tipo, tamano); it.subtipo = tipo;
  it.tamano = tamano; it.capacidadU = c; it.capacidad = Math.max(1, Math.ceil(c / 100));
  it.clase = t.clase; it.tipoM = t.clase === 'rigido' ? 'Contenedor rígido' : 'Contenedor flexible';
  delete it.ocupa;
  if (t.litros) it.litros = litrosDe(c);
  const cerr = t.cerradura ? cerraduraDe(it) : null;
  if (!conservarPrecio) it.precio = textoPC(precioContenedor(tipo, c) + (cerr?.pc ?? 0)).replace(/\s+/g, '');
  const ocupa = t.clase === 'rigido' ? `${c < 100 ? 1 : Math.ceil(c / 100) + 1} huecos` : 'vacío 1 hueco; con algo dentro, 1 + 1 por cada 100 de volumen usado';
  it.detalles = { ...(it.detalles ?? {}), Capacidad: `${c} de volumen${t.litros ? ` o ${litrosDe(c)} L` : ''}`, Ocupa: ocupa, Tamaño: NOMBRE_TAMANO[tamano], ...(cerr ? { Cerradura: cerr.nombre, 'CD para forzarla': String(cerr.cd) } : {}) };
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
