import { CALIDADES, type Calidad, type Enganche, type Item, type Tamano } from './types';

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
  // Contenedores por unidades (Катя 29-dic): 100 unidades = 1 hueco.
  if (it.tipo === 'contenedor' && esRigido(it)) { const cap = capacidadU(it); return cap < 100 ? 1 : Math.ceil(cap / 100 - 1e-9) + 1; }
  if (it.tipo === 'contenedor') {
    // Flexible: vacío 1; con algo, 1 + los huecos usados dentro (si solo lleva diminutos, solo los usados).
    const dentro = it.contenido ?? [];
    // Vacío: se apila como cualquier objeto de su tamaño (2 bolsas pequeñas por hueco; Катя 30-dic).
    if (!dentro.length) return esApilable(it) ? null : 1;
    const usados = huecosUsadosEn(it);
    return dentro.every((y) => tamanoDe(y) === 'diminuto') ? Math.max(1, usados) : 1 + usados;
  }
  if (it.tipo === 'mochila') return 1 + huecosSueltos(it.contenido ?? []);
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
/** Lo que cuesta quitarse y ponerse la mochila (Катя 30-dic; la calidad no lo cambia). */
export const TIEMPOS_MOCHILA: Record<TipoMochila, { quitar: string; poner: string }> = {
  morral: { quitar: 'gratis', poner: 'acción adicional' },
  contrabandista: { quitar: 'acción adicional', poner: 'acción' },
  viaje: { quitar: 'acción', poner: 'acción + acción adicional' },
  explorador: { quitar: 'acción', poner: 'acción + acción adicional' },
  armazon: { quitar: 'turno entero (acción, acción adicional y movimiento)', poner: '1 minuto (10 asaltos)' },
};
export const tiemposMochila = (it: Pick<Item, 'subtipo' | 'nombre'>) => TIEMPOS_MOCHILA[tipoMochila(it)];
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
/**
 * Sueltos en la mochila (Катя 30-dic): el mismo objeto (mismo nombre, tipo, subtipo y tamaño) comparte hueco aunque
 * lleve otro contenido (frasco de aceite y frasco vacío) o lleve otros días (comida). null = no se apila con nada.
 */
export const claveSuelto = (it: Item): string | null =>
  it.bolsa || it.envase || !esApilable(it) || it.tipo === 'mochila' || it.tipo === 'contenedorMunicion' || (it.tipo === 'contenedor' && (!!it.contenido?.length || !!it.atado))
    ? null : `${it.tipo}|${(it.subtipo ?? '').toLowerCase()}|${it.nombre.trim().toLowerCase()}|${tamanoDe(it)}`;
/** Huecos de una lista de sueltos, con los grupos de claveSuelto compartiendo hueco. */
export function huecosSueltos(lista: Item[]): number {
  const g = new Map<string, { n: number; por: number }>();
  let total = 0;
  for (const it of lista) {
    const k = claveSuelto(it);
    if (!k) { total += huecosSuelto(it); continue; }
    const x = g.get(k) ?? { n: 0, por: porHuecoSuelto(it) };
    x.n += Math.max(1, it.cantidad || 1); g.set(k, x);
  }
  for (const x of g.values()) total += Math.max(1, Math.ceil(x.n / x.por));
  return total;
}
export function calcularCarga(mochila: Item | null, contenido: Item[], fue: number): Carga {
  const usados = huecosSueltos(contenido);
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

// ---------------------------------------------------------------- Dentro de un contenedor
export const UNIDADES_TAMANO: Record<Tamano, number> = { diminuto: 1, pequeno: 20, mediano: 100, grande: 200, enorme: 300, gargantuesco: 400 };
export const esRiqueza = (it: Item) => it.tipo === 'joya' || it.tipoM === 'Riqueza';
/** Unidades que ocupa (diminuto 1, pequeño 20…; 100 unidades = 1 hueco). */
export const unidades = (it: Item) => Math.max(1, it.cantidad || 1) * unidadesUna(it);
/** Las monedas ocupan media unidad (Катя 30-dic): en una bolsa de 100 caben 200 monedas. */
export const unidadesUna = (it: Pick<Item, 'subtipo' | 'tamano'>) => (it.subtipo === 'Moneda' ? 0.5 : UNIDADES_TAMANO[tamanoDe(it)]);
const grupo = (it: Item) => esRiqueza(it) && esApilable(it) ? 'riqueza' : `${it.tipo}|${(it.subtipo ?? it.nombre).toLowerCase()}`;
/**
 * Huecos usados dentro de un contenedor. Exclusivo (todo del mismo tipo y subtipo, o solo riquezas):
 * 5 pequeños o 100 diminutos por hueco, por unidades. Si mezcla, cada tipo y subtipo en sus huecos a 2 pequeños o 50 diminutos.
 */
export function huecosDentro(dentro: Item[]): number {
  const grupos = new Map<string, Item[]>();
  for (const it of dentro) grupos.set(grupo(it), [...(grupos.get(grupo(it)) ?? []), it]);
  const exclusivo = grupos.size === 1;
  let total = 0;
  for (const [g, items] of grupos) {
    const apil = items.filter((y) => esApilable(y) && !['contenedor', 'contenedorMunicion', 'mochila'].includes(y.tipo));
    for (const y of items) if (!apil.includes(y)) total += huecosSuelto(y);
    if (!apil.length) continue;
    if (g === 'riqueza' || exclusivo) {
      const mun = apil.every((y) => y.tipo === 'municion');
      total += mun ? Math.ceil(apil.reduce((s, y) => s + y.cantidad, 0) / 100) : Math.ceil(apil.reduce((s, y) => s + unidades(y), 0) / 100);
    } else total += Math.ceil(apil.reduce((s, y) => s + y.cantidad / porHuecoSuelto(y), 0));
  }
  return total;
}
/** Capacidad en unidades de un contenedor (las suyas, o 100 por hueco en los antiguos). */
export const capacidadU = (c: Pick<Item, 'capacidadU' | 'capacidad'>) => c.capacidadU ?? (c.capacidad ?? 1) * 100;
export const unidadesCapacidad = capacidadU;
export const esRigido = (c: Pick<Item, 'clase' | 'tipoM'>) => c.clase === 'rigido' || /r[ií]gido/i.test(c.tipoM ?? '');
/** Clave de hueco dentro de un contenedor: un solo tipo de objeto (o solo riquezas, que se mezclan siempre). */
/** En un rígido basta la misma categoría (todo armas, todo armaduras, todo arte…) para aprovechar los huequecillos (Катя 30-dic). */
const claveHueco = (it: Item, c?: Pick<Item, 'clase' | 'tipoM'>) => (esRiqueza(it) ? 'riqueza' : c && esRigido(c) ? it.tipo : `${it.tipo}|${(it.subtipo ?? it.nombre).toLowerCase()}`);
/** ¿Lleva un solo tipo de objeto (o solo riquezas)? Entonces cuenta todo por unidades (Катя 29-dic). */
export const esExclusivo = (dentro: Item[], c?: Pick<Item, 'clase' | 'tipoM'>) => new Set(dentro.map((y) => claveHueco(y, c))).size <= 1;
/**
 * Unidades que ocupa `it` dentro de `c`. Si el contenedor lleva solo ese tipo de objeto (`exclusivo`) y es rígido,
 * lo mediano o mayor ocupa el 80 % (un cofre solo de espadas lleva alguna más). Un flexible lleno ocupa lo de dentro.
 */
export function unidadesEn(c: Item, it: Item, exclusivo = true): number {
  const n = Math.max(1, it.cantidad || 1);
  const propio = unidadesUna(it) * (exclusivo && esRigido(c) && ['mediano', 'grande', 'enorme', 'gargantuesco'].includes(tamanoDe(it)) ? 0.8 : 1);
  const dentro = it.tipo === 'contenedor' && !esRigido(it) && it.contenido?.length ? unidadesDentro(it) : 0;
  return n * Math.max(propio, dentro);
}
export const unidadesDentro = (c: Item, dentro: Item[] = c.contenido ?? []) => { const ex = esExclusivo(dentro, c); return dentro.reduce((s, y) => s + unidadesEn(c, y, ex), 0); };
/**
 * Huecos usados dentro (100 unidades = 1 hueco). Un solo tipo de objeto: por unidades. Si mezcla, cada tipo va en sus
 * propios huecos (tipos distintos nunca comparten hueco). Las riquezas cuentan como un solo tipo.
 */
export function huecosUsadosEn(c: Item, dentro: Item[] = c.contenido ?? []): number {
  if (esExclusivo(dentro, c)) return Math.ceil(unidadesDentro(c, dentro) / 100 - 1e-9);
  const g = new Map<string, number>();
  // En mezcla, también en los rígidos, cada tipo y subtipo va aparte (viales y frascos no comparten hueco; Катя 30-dic).
  for (const y of dentro) g.set(claveHueco(y), (g.get(claveHueco(y)) ?? 0) + unidadesEn(c, y, false));
  let n = 0; for (const u of g.values()) n += Math.ceil(u / 100 - 1e-9);
  return n;
}
/** Huecos de capacidad de un contenedor (los de menos de 100 unidades, 1). */
export const huecosCapacidad = (c: Item) => Math.max(1, Math.ceil(capacidadU(c) / 100 - 1e-9));

// ---------------------------------------------------------------- Cómo se ve un contenedor (Катя 30-dic)
export interface HuecoVisto { nombre: string; cantidad: number; cabe: number; lleno: boolean }
export interface ResumenContenedor {
  exclusivo: boolean; vacio: boolean; huecosUsados: number; huecosTotal: number; volUsado: number; volTotal: number;
  /** Exclusivo: de qué es («armas», «riquezas», «Daga»). */ deQue: string;
  /** Mezcla: un hueco por tarjeta. */ huecos: HuecoVisto[];
  /** Exclusivo: lo que lleva («Daga ×8 · Hacha de mano ×2»). */ lista: string;
}
export const NOMBRE_TIPO: Record<string, string> = { arma: 'armas', armadura: 'armaduras', escudo: 'escudos', municion: 'munición', consumible: 'consumibles', herramienta: 'herramientas', ropa: 'ropa', util: 'útiles', joya: 'joyas' };
/** Para la vista: modo (exclusivo o mezcla), huecos usados y, en mezcla, cada hueco con lo que lleva y cuánto cabe. */
export function resumenContenedor(c: Item): ResumenContenedor {
  const dentro = c.contenido ?? [];
  const exclusivo = esExclusivo(dentro, c);
  const volUsado = unidadesDentro(c, dentro);
  const r: ResumenContenedor = { exclusivo, vacio: !dentro.length, huecosUsados: huecosUsadosEn(c, dentro), huecosTotal: huecosCapacidad(c), volUsado, volTotal: capacidadU(c), deQue: '', huecos: [], lista: dentro.map((y) => `${y.nombre}${y.cantidad > 1 ? ` ×${y.cantidad}` : ''}`).join(' · ') };
  if (dentro.length && exclusivo) {
    const y = dentro[0];
    r.deQue = esRiqueza(y) ? 'riquezas' : esRigido(c) && new Set(dentro.map((z) => (z.subtipo ?? z.nombre).toLowerCase())).size > 1 ? (NOMBRE_TIPO[y.tipo] ?? y.tipo) : (y.subtipo ?? y.nombre);
  }
  if (!exclusivo) {
    const g = new Map<string, Item[]>();
    for (const y of dentro) { const k = claveHueco(y); g.set(k, [...(g.get(k) ?? []), y]); }
    for (const items of g.values()) {
      const una = unidadesEn(c, { ...items[0], cantidad: 1 }, false);
      const cabe = Math.max(1, Math.floor(100 / una + 1e-9));
      let n = items.reduce((s2, y) => s2 + Math.max(1, y.cantidad || 1), 0);
      const nombre = items[0].subtipo && items.every((y) => y.subtipo === items[0].subtipo) && items.length > 1 ? items[0].subtipo : items[0].nombre;
      if (una >= 100) { for (let i = 0; i < n; i++) for (let h = 0; h < Math.ceil(una / 100 - 1e-9); h++) r.huecos.push({ nombre, cantidad: 1, cabe: 1, lleno: true }); continue; }
      while (n > 0) { const k = Math.min(cabe, n); r.huecos.push({ nombre, cantidad: k, cabe, lleno: k >= cabe }); n -= k; }
    }
  }
  return r;
}
/**
 * La lista de dentro como vista de huecos (Катя 30-dic): un bloque por objeto que ocupa sus propios huecos o por grupo
 * que comparte hueco. `rellenos`: un cuadradito por hueco (1 = lleno, 0,4 = al 40 %). En exclusivo, un solo bloque.
 */
export interface BloqueHuecos { indices: number[]; grupo: boolean; nombre: string; cuantos: number; caben: number; rellenos: number[] }
export function bloquesContenedor(c: Item): { exclusivo: boolean; bloques: BloqueHuecos[]; cabecera: number[]; total: number } {
  const dentro = c.contenido ?? [];
  const total = huecosCapacidad(c);
  if (esExclusivo(dentro, c)) {
    const vol = unidadesDentro(c, dentro) / 100;
    const cabecera = Array.from({ length: Math.max(total, Math.ceil(vol - 1e-9)) }, (_, i) => Math.max(0, Math.min(1, vol - i)));
    return { exclusivo: true, total, cabecera, bloques: dentro.length ? [{ indices: dentro.map((_, i) => i), grupo: false, nombre: '', cuantos: 0, caben: 0, rellenos: [] }] : [] };
  }
  const g = new Map<string, number[]>();
  dentro.forEach((y, i) => { const k = claveHueco(y); g.set(k, [...(g.get(k) ?? []), i]); });
  const bloques: BloqueHuecos[] = [];
  for (const ids of g.values()) {
    const items = ids.map((i) => dentro[i]);
    const una = unidadesEn(c, { ...items[0], cantidad: 1 }, false);
    if (una >= 100) {
      // Lo mediano o mayor no comparte hueco: un bloque por objeto, con tantos cuadraditos como huecos ocupa.
      for (const i of ids) { const y = dentro[i]; bloques.push({ indices: [i], grupo: false, nombre: y.nombre, cuantos: y.cantidad || 1, caben: 1, rellenos: Array(Math.ceil(unidadesEn(c, y, false) / 100 - 1e-9)).fill(1) }); }
      continue;
    }
    const cabe = Math.max(1, Math.floor(100 / una + 1e-9));
    const n = items.reduce((s, y) => s + Math.max(1, y.cantidad || 1), 0);
    const nh = Math.ceil(items.reduce((s, y) => s + unidadesEn(c, y, false), 0) / 100 - 1e-9);
    const rellenos = Array.from({ length: Math.max(1, nh) }, (_, i) => Math.max(0, Math.min(1, n / cabe - i)));
    const nombre = items.every((y) => (y.subtipo ?? y.nombre) === (items[0].subtipo ?? items[0].nombre)) ? (items[0].subtipo ?? items[0].nombre) : (NOMBRE_TIPO[items[0].tipo] ?? items[0].tipo);
    bloques.push({ indices: ids, grupo: true, nombre: esRiqueza(items[0]) ? 'Riquezas' : nombre, cuantos: n, caben: cabe * Math.max(1, nh), rellenos });
  }
  const usados = bloques.reduce((s, b) => s + b.rellenos.length, 0);
  // Cabecera: primero los huecos llenos, luego los que van a medias (naranja) y al final los libres (Катя 30-dic).
  const todos = bloques.flatMap((b) => b.rellenos).sort((a, b) => b - a);
  return { exclusivo: false, total, bloques, cabecera: Array.from({ length: Math.max(total, usados) }, (_, i) => todos[i] ?? 0) };
}
/** Una línea con lo que cambia al meter (o sacar) algo: el modo o los huecos. null si no cambia nada importante. */
export function efectoGuardar(c: Item, it: Item, sacar = false): string | null {
  const antes = c.contenido ?? [];
  const despues = sacar ? antes.map((y) => (y.id === it.id ? { ...y, cantidad: y.cantidad - it.cantidad } : y)).filter((y) => y.cantidad > 0) : [...antes, it];
  const a = resumenContenedor(c), d = resumenContenedor({ ...c, contenido: despues });
  const que = `${it.cantidad > 1 ? `estos ${it.cantidad} ` : 'este '}«${it.nombre}»`;
  if (!sacar && d.huecosUsados > d.huecosTotal) return `No cabe: ${c.nombre} necesitaría ${d.huecosUsados} huecos y solo tiene ${d.huecosTotal}.`;
  if (antes.length && a.exclusivo && !d.exclusivo) return `Si metes ${que}, ${c.nombre} pasará a mezcla y ocupará ${d.huecosUsados - a.huecosUsados === 1 ? '1 hueco más' : d.huecosUsados - a.huecosUsados > 1 ? `${d.huecosUsados - a.huecosUsados} huecos más` : 'los mismos huecos'}.`;
  if (sacar && !a.exclusivo && d.exclusivo && despues.length) return `Si sacas ${que}, ${c.nombre} volverá a ser solo de ${d.deQue} y se aprovechará el volumen (pasará de ${a.huecosUsados} a ${d.huecosUsados} huecos).`;
  return null;
}

// ---------------------------------------------------------------- Atado a la mochila
const ORDEN_T: Tamano[] = ['diminuto', 'pequeno', 'mediano', 'grande', 'enorme', 'gargantuesco'];
export const ENGANCHES: { id: Enganche; es: string; ru: string; pensado: RegExp; max: Tamano; cuantos: number }[] = [
  { id: 'antorchas', es: 'Antorchas', ru: 'Факелы', pensado: /^antorcha/i, max: 'mediano', cuantos: 5 },
  { id: 'cantimplora', es: 'Cantimplora u odre', ru: 'Фляга или бурдюк', pensado: /^(cantimplora|odre)/i, max: 'mediano', cuantos: 1 },
  { id: 'yesquero', es: 'Yesquero o pedernal', ru: 'Огниво или кремень', pensado: /^(yesquero|pedernal)/i, max: 'pequeno', cuantos: 1 },
  { id: 'cuerda', es: 'Cuerda', ru: 'Верёвка', pensado: /^cuerda/i, max: 'mediano', cuantos: 1 },
  { id: 'petate', es: 'Petate', ru: 'Спальник', pensado: /^(petate|saco de dormir)/i, max: 'grande', cuantos: 1 },
  { id: 'manta', es: 'Manta', ru: 'Одеяло', pensado: /^manta/i, max: 'mediano', cuantos: 1 },
  { id: 'tienda', es: 'Tienda', ru: 'Палатка', pensado: /^tienda/i, max: 'grande', cuantos: 1 },
];
export const ENGANCHE_FAROL = { id: 'farol' as Enganche, es: 'Farol', ru: 'Фонарь', pensado: /^(l[aá]mpara|linterna)/i, max: 'mediano' as Tamano, cuantos: 1 };
export const esContenedorAlgo = (it: Item) => ['contenedor', 'contenedorMunicion', 'mochila'].includes(it.tipo) || /^contenedor/i.test(it.tipoM ?? '');
/** ¿Se puede atar en ese enganche? Lo pensado para él (las antorchas, hasta 5; la tienda, de cualquier tamaño) o 1 objeto hasta su tamaño; de contenedores, solo los rígidos (Катя 29-dic: cesta, cofre, barril…). */
export function cabeEnEnganche(e: Enganche, it: Item, yaHay: Item[]): string | null {
  const d = e === 'farol' ? ENGANCHE_FAROL : ENGANCHES.find((x) => x.id === e)!;
  if (esContenedorAlgo(it) && (it.tipo !== 'contenedor' || !esRigido(it))) return 'De contenedores, en un enganche solo se cuelgan los rígidos (cesta, cofre, barril…).';
  const pensado = d.pensado.test(it.subtipo ?? it.nombre) || d.pensado.test(it.nombre);
  if (e === 'farol') return pensado ? (yaHay.length ? 'El farol ya lleva una luz.' : null) : 'En el farol solo va una lámpara o una linterna.';
  if (pensado && e === 'antorchas') { const n = yaHay.reduce((s, y) => s + y.cantidad, 0); return yaHay.some((y) => !d.pensado.test(y.nombre)) ? 'Ese enganche ya está ocupado.' : n + it.cantidad > 5 ? 'Caben como mucho 5 antorchas.' : null; }
  if (yaHay.length) return 'Ese enganche ya está ocupado: un objeto por enganche.';
  if ((it.cantidad || 1) > 1) return 'Un objeto por enganche, sin apilar.';
  if (pensado && e === 'tienda') return null;
  // Un contenedor rígido, un tamaño menos que el máximo del enganche, para no romper el equilibrio de huecos (Катя 29-dic).
  if (esContenedorAlgo(it)) return ORDEN_T.indexOf(tamanoDe(it)) < ORDEN_T.indexOf(d.max) ? null : `Un contenedor rígido tiene que ser más pequeño que ${d.max === 'pequeno' ? 'pequeño' : d.max} en este enganche.`;
  return ORDEN_T.indexOf(tamanoDe(it)) <= ORDEN_T.indexOf(d.max) ? null : `En este enganche cabe como mucho un objeto ${d.max === 'pequeno' ? 'pequeño' : d.max}.`;
}
/** El hueco Farol: solo con mochila de explorador desde calidad Corriente. */
export const tieneFarol = (m: Item | null | undefined) => !!m && tipoMochila(m) === 'explorador' && indiceCalidad(m.calidad) >= 1;
