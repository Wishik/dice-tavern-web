import { CALIDADES, type Calidad, type Item, type Tamano } from './types';

/**
 * Sistema de carga por huecos (PDF de Катя, «Sistema de carga», v1.0): huecos de cada objeto,
 * apilado, mochilas, huecos de FUE, niveles de carga y cinturón. Funciones puras (sin la hoja).
 */

export const HUECOS_TAMANO: Record<Tamano, number> = { diminuto: 1, pequeno: 1, mediano: 1, grande: 2, enorme: 3, gargantuesco: 4 };
/** Sin tamaño (objetos antiguos o creados sin él): mediano. */
export const tamanoDe = (it: Pick<Item, 'tamano'>): Tamano => it.tamano ?? 'mediano';
/** Huecos de una unidad según su tamaño (los gargantuescos, los de su campo Ocupa). */
export const huecosUnidad = (it: Pick<Item, 'tamano' | 'ocupa'>) => tamanoDe(it) === 'gargantuesco' ? Math.max(4, it.ocupa ?? 4) : HUECOS_TAMANO[tamanoDe(it)];
export const esApilable = (it: Pick<Item, 'tamano' | 'tipo'>) => it.tipo === 'municion' || tamanoDe(it) === 'diminuto' || tamanoDe(it) === 'pequeno';

/** Unidades por hueco sueltas en la mochila (solo objetos idénticos): munición 50, diminutos 50, pequeños 2; el resto, 1. */
export function porHuecoSuelto(it: Pick<Item, 'tamano' | 'tipo'>): number {
  if (it.tipo === 'municion') return 50;
  const t = tamanoDe(it);
  return t === 'diminuto' ? 50 : t === 'pequeno' ? 2 : 1;
}
/** Unidades por hueco en un contenedor exclusivo (o en su envase propio): munición 100, diminutos 100, pequeños 5. */
export function porHuecoExclusivo(it: Pick<Item, 'tamano' | 'tipo'>): number {
  if (it.tipo === 'municion') return 100;
  const t = tamanoDe(it);
  return t === 'diminuto' ? 100 : t === 'pequeno' ? 5 : 1;
}

/** Huecos fijos de un contenedor según su clase (sin contar lo que lleve dentro: eso llega en la fase 4). */
function huecosContenedor(it: Item): number | null {
  if (it.tipo === 'contenedorMunicion') return 1;
  if (it.tipo === 'contenedor' && it.clase === 'rigido') return it.ocupa ?? (it.capacidad ?? 0) + 1;
  if (it.tipo === 'contenedor') return 1; // flexible vacío
  if (it.tipo === 'mochila') return 1 + (it.contenido ?? []).reduce((s, y) => s + huecosSuelto(y), 0);
  return null;
}

/** Huecos que ocupa suelto en la mochila (una pila de objetos idénticos). */
export function huecosSuelto(it: Item): number {
  if (it.bolsa) return 1;
  const c = huecosContenedor(it);
  if (c !== null) return c * Math.max(1, it.cantidad || 1);
  const n = Math.max(1, it.cantidad || 1);
  // Lo que viene en su propio envase (abrojos, bolas de metal…) ocupa solo lo que ocupen las piezas.
  if (it.envase && esApilable(it)) return Math.max(1, Math.ceil(n / porHuecoExclusivo(it)));
  if (esApilable(it)) return Math.max(1, Math.ceil(n / porHuecoSuelto(it)));
  return n * huecosUnidad(it);
}

/** Huecos en el cinturón: nada se apila suelto (un objeto por hueco; los grandes, 2). */
export function huecosCinturon(it: Item): number {
  if (it.bolsa) return 1;
  const c = huecosContenedor(it);
  if (c !== null) return c * Math.max(1, it.cantidad || 1);
  if (it.envase && esApilable(it)) return Math.max(1, Math.ceil((it.cantidad || 1) / porHuecoExclusivo(it)));
  return Math.max(1, it.cantidad || 1) * huecosUnidad(it);
}
/** En el cinturón cabe cualquier objeto hasta Grande; las armas, aunque sean enormes o gargantuescas. */
export const cabeTamanoCinturon = (it: Item) => it.tipo === 'arma' || !['enorme', 'gargantuesco'].includes(tamanoDe(it)) || it.tipo === 'contenedorMunicion';

// ---------------------------------------------------------------- Mochilas
export type TipoMochila = 'morral' | 'contrabandista' | 'viaje' | 'explorador' | 'armazon';
export function tipoMochila(it: Pick<Item, 'subtipo' | 'nombre'>): TipoMochila {
  const s = (it.subtipo || it.nombre).toLowerCase();
  if (/morral/.test(s)) return 'morral';
  if (/contrabandista/.test(s)) return 'contrabandista';
  if (/explorador/.test(s)) return 'explorador';
  if (/armaz[oó]n|porteador/.test(s)) return 'armazon';
  return 'viaje';
}
export const HUECOS_MOCHILA: Record<TipoMochila, number> = { morral: 7, contrabandista: 10, viaje: 13, explorador: 18, armazon: 25 };
/** Índice de la calidad (Tosca 0 … Obra maestra 4); sin calidad, Tosca. */
export const indiceCalidad = (c: Calidad | string | undefined) => Math.max(0, CALIDADES.findIndex((x) => x.id === c));
export const UMBRALES_FUE = [12, 14, 16, 18, 20];
/** Huecos de FUE: el mínimo entre los que deja la calidad (+1 Tosca … +5 Obra maestra) y los umbrales de FUE alcanzados. */
export const huecosFue = (calidad: Calidad | string | undefined, fue: number) => Math.min(indiceCalidad(calidad) + 1, UMBRALES_FUE.filter((u) => fue >= u).length);
/** Armazón de porteador: FUE mínima para su rasgo Armazón (Tosca 15, Corriente 14, desde Buena 13). */
export const fueArmazon = (calidad: Calidad | string | undefined) => [15, 14, 13, 13, 13][indiceCalidad(calidad)];

export const NIVELES_CARGA = [
  { id: 'ligero', es: 'Ligero', ru: 'Лёгкая', hasta: 7, velocidad: 0 },
  { id: 'cargado', es: 'Cargado', ru: 'Нагружен', hasta: 13, velocidad: -5 },
  { id: 'muy', es: 'Muy cargado', ru: 'Сильно нагружен', hasta: 18, velocidad: -10 },
  { id: 'sobre', es: 'Sobrecargado', ru: 'Перегружен', hasta: 22, velocidad: -15 },
  { id: 'aplastado', es: 'Aplastado', ru: 'Раздавлен', hasta: 25, velocidad: -20 },
] as const;

export interface Carga {
  /** Sin mochila puesta: no hay huecos de mochila. */
  mochila: Item | null;
  tipo: TipoMochila | null;
  usados: number;
  /** Huecos de la mochila + huecos de FUE. */
  capacidad: number;
  huecosFue: number;
  /** Hasta qué hueco llega cada nivel (ya ampliado por los huecos de FUE). */
  limites: number[];
  /** Nivel por los huecos ocupados (0 Ligero … 4 Aplastado). */
  nivel: number;
  /** Nivel con el que se calculan los efectos y la velocidad (rasgos de mochila que bajan niveles). */
  nivelEfectos: number;
  nivelVelocidad: number;
  velocidad: number;
  /** Desventajas y reglas que da la carga (para enseñar y para los avisos de tirada). */
  sigilo: string[];
  acrobacias: string[];
  /** Pruebas y TS de DES con desventaja. */
  desDesventaja: boolean;
  /** Todas las tiradas de FUE y DES con desventaja. */
  fisicaDesventaja: boolean;
  /** Tope de DES a la CA (null = sin tope). */
  topeDesCA: number | null;
  sinCorrer: boolean;
  sobreMaximo: boolean;
}

/** Hasta qué hueco llega cada nivel: cada hueco de FUE alarga 1 un nivel distinto (en el morral, todos Ligero). */
export function limitesNiveles(nFue: number, morral: boolean): number[] {
  const ext = [0, 0, 0, 0, 0];
  for (let i = 0; i < nFue; i++) ext[morral ? 0 : i] += 1;
  let acum = 0;
  return NIVELES_CARGA.map((n, i) => { acum += ext[i]; return n.hasta + acum; });
}
export const nivelDe = (usados: number, limites: number[]) => { const i = limites.findIndex((h) => usados <= h); return i < 0 ? limites.length - 1 : i; };

/** Estado de carga con la mochila puesta y la FUE (ya con sus bonos para cargar). */
export function calcularCarga(mochila: Item | null, contenido: Item[], fue: number): Carga {
  const usados = contenido.reduce((s, it) => s + huecosSuelto(it), 0);
  const tipo = mochila ? tipoMochila(mochila) : null;
  const nFue = mochila ? huecosFue(mochila.calidad, fue) : 0;
  const base = mochila ? (mochila.huecos ?? HUECOS_MOCHILA[tipo!]) : 0;
  const limites = limitesNiveles(nFue, tipo === 'morral');
  const nivel = nivelDe(usados, limites);
  const q = indiceCalidad(mochila?.calidad);
  // Rasgos que bajan niveles.
  let bajaEfectos = 0, bajaVel = 0;
  if (tipo === 'explorador') { bajaVel = q >= 3 ? 2 : 1; if (q >= 4) bajaEfectos = 1; }
  if (tipo === 'armazon' && fue >= fueArmazon(mochila?.calidad)) { bajaEfectos = 1; bajaVel = 1; }
  const nivelEfectos = Math.max(0, nivel - bajaEfectos);
  const nivelVelocidad = Math.max(0, nivel - bajaVel);
  const sigilo: string[] = [], acrobacias: string[] = [];
  if (tipo === 'viaje') sigilo.push(mochila!.nombre);
  if (tipo === 'explorador' && q < 2) sigilo.push(mochila!.nombre);
  if (tipo === 'armazon') { sigilo.push(mochila!.nombre); acrobacias.push(mochila!.nombre); }
  if (nivelEfectos >= 1 && tipo !== 'contrabandista') sigilo.push(`carga: ${NIVELES_CARGA[nivelEfectos].es}`);
  return {
    mochila, tipo, usados, capacidad: base + nFue, huecosFue: nFue, limites, nivel, nivelEfectos, nivelVelocidad,
    velocidad: NIVELES_CARGA[nivelVelocidad].velocidad,
    sigilo, acrobacias,
    desDesventaja: nivelEfectos >= 2,
    fisicaDesventaja: nivelEfectos >= 4,
    topeDesCA: nivelEfectos >= 4 ? 0 : nivelEfectos >= 3 ? 2 : null,
    sinCorrer: nivelEfectos >= 3,
    sobreMaximo: usados > base + nFue,
  };
}

// ---------------------------------------------------------------- Cinturón
/** Huecos del cinturón según su calidad: Tosca 3, Corriente 4, Buena 5, Excelente 7, Obra maestra 9. */
export const huecosCinturonCalidad = (calidad: Calidad | string | undefined) => CALIDADES[indiceCalidad(calidad)].cinturon;
