import type { Item, Personaje, RanuraEquipo } from './types';
import { MUNICION } from './data';
import { uid } from './rules';

/**
 * Munición y contenedores de munición. La munición se lleva dentro de los contenedores (aljaba, estuche…),
 * no en el arma: el arma a distancia gasta del contenedor que llevas equipado.
 */
export type ClaseMunicion = 'flecha' | 'virote' | 'proyectil' | 'bala' | 'dardo';
export const CAP_CONTENEDOR = 20;
/** En la mochila la munición se apila hasta 100; en el cinturón no se apila (1 por espacio): para llevar más, en un contenedor. */
export const PILA_MUNICION = 100;
export const PILA_MUNICION_CINTURON = 1;

const claseDeTexto = (t: string): ClaseMunicion | null => {
  const s = t.toLowerCase();
  if (/dardo/.test(s)) return 'dardo';
  if (/flecha/.test(s)) return 'flecha';
  if (/virote/.test(s)) return 'virote';
  if (/proyectil/.test(s)) return 'proyectil';
  if (/bala/.test(s)) return 'bala';
  return null;
};
export const esMunicion = (it: Item | null | undefined): it is Item => !!it && it.tipo === 'municion';
export const esContenedor = (it: Item | null | undefined): it is Item => !!it && it.tipo === 'contenedorMunicion';
export const claseMunicion = (it: Item) => claseDeTexto(it.nombre);
/** Qué munición necesita un arma («Munición (flecha)»). */
export function claseArma(it: Item): ClaseMunicion | null {
  const m = (it.detalles?.['Propiedades'] ?? '').match(/munici[oó]n\s*\(([^)]*)\)/i);
  return m ? claseDeTexto(m[1]) : null;
}
/** Qué munición cabe en un contenedor (uno desconocido acepta cualquiera). */
export function clasesContenedor(it: Item): ClaseMunicion[] {
  const n = it.nombre.toLowerCase();
  if (/aljaba|carcaj/.test(n)) return ['flecha'];
  if (/virote/.test(n)) return ['virote'];
  if (/bala|honda/.test(n)) return ['bala', 'proyectil'];
  if (/dardo/.test(n)) return ['dardo'];
  return ['flecha', 'virote', 'proyectil', 'bala', 'dardo'];
}
/** ¿Puede ir esta munición (por nombre) en el contenedor? Si ya lleva otra, solo la misma. */
export function aceptaMunicion(cont: Item, nombre: string): boolean {
  const c = claseDeTexto(nombre);
  if (!c || !clasesContenedor(cont).includes(c)) return false;
  return !(cont.municion ?? 0) || !cont.municionDe || cont.municionDe.toLowerCase() === nombre.toLowerCase();
}
export const hueco = (cont: Item) => Math.max(0, CAP_CONTENEDOR - (cont.municion ?? 0));
export const nombreMunicion = (cont: Item) => cont.municionDe ?? ({ flecha: 'Flechas', virote: 'Virotes', proyectil: 'Proyectiles de honda', bala: 'Balas', dardo: 'Dardos de cerbatana' } as const)[clasesContenedor(cont)[0]];

/** Un objeto de munición (con los datos del manual si los hay). */
export function itemMunicion(nombre: string, cantidad: number): Item {
  const m = MUNICION.find((x) => x.nombre.toLowerCase() === nombre.toLowerCase());
  return { id: uid(), nombre: m?.nombre ?? nombre, descripcion: m?.descripcion ?? '', precio: m?.precio ?? '', cantidad, tipo: 'municion' };
}
/** Copia de la munición (sin cantidad) que guarda el contenedor: sus mejoras (+1…) cuentan al disparar. */
export const plantilla = (it: Item): Item => ({ ...structuredClone(it), id: '', cantidad: 1 });
/** La munición que lleva dentro un contenedor (con sus mejoras). */
export const municionDentro = (c: Item | null | undefined): Item | null => c && (c.municion ?? 0) > 0 ? c.municionItem ?? itemMunicion(nombreMunicion(c), 1) : null;
/** Mete munición en los contenedores de la lista que la acepten. Devuelve cuántas quedan fuera. */
export function llenarContenedores(lista: (Item | null | undefined)[], mun: Item, n = mun.cantidad, excluir?: string): number {
  let resto = n;
  for (const c of lista) {
    if (!resto) break;
    if (!esContenedor(c) || c.id === excluir || !aceptaMunicion(c, mun.nombre)) continue;
    const k = Math.min(resto, hueco(c));
    if (!k) continue;
    if (!(c.municion ?? 0)) c.municionItem = plantilla(mun);
    c.municion = (c.municion ?? 0) + k; c.municionDe = mun.nombre; resto -= k;
  }
  return resto;
}
export const huecoEnContenedores = (lista: (Item | null | undefined)[], mun: Item) =>
  lista.reduce((s, c) => s + (esContenedor(c) && aceptaMunicion(c, mun.nombre) ? hueco(c) : 0), 0);

/** Contenedores desde los que puede disparar el arma: el del hueco de munición y los del cinturón. */
export function contenedoresDeArma(p: Personaje, arma: Item): Item[] {
  const k = claseArma(arma);
  return [p.equipo.carcaj, ...p.cinturon.items].filter((c): c is Item => esContenedor(c) && (!k || clasesContenedor(c).includes(k)));
}
/** El contenedor elegido para el arma (por defecto el equipado). */
export function contenedorElegido(p: Personaje, arma: Item): Item | null {
  const l = contenedoresDeArma(p, arma);
  return l.find((c) => c.id === p.contenedorArma?.[arma.id]) ?? l[0] ?? null;
}
/** El contenedor equipado que sirve para el arma (o null). */
export function contenedorDeArma(p: Personaje, arma: Item): Item | null {
  const c = p.equipo.carcaj; const k = claseArma(arma);
  if (!esContenedor(c)) return null;
  return !k || clasesContenedor(c).includes(k) ? c : null;
}
/** Busca un objeto por id en mochila, cinturón y equipo. */
export function porId(p: Personaje, id: string): Item | null {
  return p.mochila.find((x) => x.id === id) ?? p.cinturon.items.find((x) => x.id === id) ?? Object.values(p.equipo).find((x) => x?.id === id) ?? null;
}

/** De dónde se puede rellenar un contenedor: munición suelta en mochila o cinturón, u otros contenedores. */
export interface FuenteMunicion { id: string; zona: 'mochila' | 'cinturon' | 'equipo'; nombre: string; disponible: number; contenedor: boolean }
export function fuentesRelleno(p: Personaje, cont: Item): FuenteMunicion[] {
  const out: FuenteMunicion[] = [];
  const zonas: ['mochila' | 'cinturon' | 'equipo', (Item | null)[]][] = [['mochila', p.mochila], ['cinturon', p.cinturon.items], ['equipo', Object.values(p.equipo) as (Item | null)[]]];
  for (const [zona, lista] of zonas) for (const it of lista) {
    if (!it || it.id === cont.id) continue;
    if (esMunicion(it) && zona !== 'equipo' && aceptaMunicion(cont, it.nombre)) out.push({ id: it.id, zona, nombre: it.nombre, disponible: it.cantidad, contenedor: false });
    if (esContenedor(it) && (it.municion ?? 0) > 0 && aceptaMunicion(cont, nombreMunicion(it))) out.push({ id: it.id, zona, nombre: it.nombre, disponible: it.municion!, contenedor: true });
  }
  return out;
}
/** Pasa munición de la fuente al contenedor (hasta llenarlo). Devuelve cuántas pasó. */
export function rellenar(p: Personaje, contId: string, fuenteId: string, max = Infinity): number {
  const cont = porId(p, contId), f = porId(p, fuenteId);
  if (!cont || !f) return 0;
  const fc = f.tipo === 'contenedorMunicion';
  const nombre = fc ? nombreMunicion(f) : f.nombre;
  if (!aceptaMunicion(cont, nombre)) return 0;
  const n = Math.min(hueco(cont), max, fc ? (f.municion ?? 0) : f.cantidad);
  if (n <= 0) return 0;
  if (!(cont.municion ?? 0)) cont.municionItem = fc ? (f.municionItem ?? itemMunicion(nombre, 1)) : plantilla(f);
  cont.municion = (cont.municion ?? 0) + n; cont.municionDe = nombre;
  if (fc) f.municion = (f.municion ?? 0) - n;
  else if (f.cantidad > n) f.cantidad -= n;
  else for (const l of [p.mochila, p.cinturon.items]) { const i = l.findIndex((x) => x.id === f.id); if (i >= 0) l.splice(i, 1); }
  return n;
}

/** Personajes de antes: la munición que llevaba el arma pasa al contenedor equipado y, si no cabe, a la mochila. */
export function migrarMunicionArmas(p: Personaje, meter: (p: Personaje, it: Item) => void) {
  const armas = [...p.mochila, ...p.cinturon.items, ...(Object.values(p.equipo) as (Item | null)[])].filter((x): x is Item => !!x && x.tipo === 'arma' && (x.municion ?? 0) > 0);
  for (const a of armas) {
    const k = claseArma(a); const n = a.municion!; delete a.municion;
    const nombre = ({ flecha: 'Flechas', virote: 'Virotes', proyectil: 'Proyectiles de honda', bala: 'Balas', dardo: 'Dardos de cerbatana' } as const)[k ?? 'flecha'];
    const mun = itemMunicion(nombre, n);
    const resto = llenarContenedores([p.equipo.carcaj], mun);
    if (resto) meter(p, { ...mun, cantidad: resto });
  }
  for (const r of Object.keys(p.equipo) as RanuraEquipo[]) { const it = p.equipo[r]; if (it && it.tipo === 'arma') delete it.municion; }
}

/** Al guardar un contenedor en la mochila o el cinturón, recoge la munición suelta de ese sitio que le sirva. */
export function recogerSueltas(lista: Item[], cont: Item) {
  for (const m of [...lista]) {
    if (!hueco(cont)) break;
    if (!esMunicion(m) || !aceptaMunicion(cont, m.nombre)) continue;
    const k = Math.min(hueco(cont), m.cantidad);
    if (!(cont.municion ?? 0)) cont.municionItem = plantilla(m);
    cont.municion = (cont.municion ?? 0) + k; cont.municionDe = m.nombre;
    if (m.cantidad > k) m.cantidad -= k; else lista.splice(lista.indexOf(m), 1);
  }
}
/** Saca n unidades de un contenedor como objeto de munición. */
export function vaciar(p: Personaje, contId: string, n: number): Item | null {
  const c = porId(p, contId);
  if (!c || !(c.municion ?? 0)) return null;
  const k = Math.min(n, c.municion!);
  const base = municionDentro(c)!;
  c.municion = c.municion! - k;
  return { ...structuredClone(base), id: uid(), cantidad: k };
}

/** Munición al cinturón: primero llena sus aljabas o estuches, luego la pila que ya haya y luego un espacio nuevo. */
export function meterMunicionCinturon(x: Personaje, it: Item, excluir?: string) {
  let resto = llenarContenedores(x.cinturon.items, it, it.cantidad, excluir);
  const pila = x.cinturon.items.find((y) => y.tipo === 'municion' && y.nombre.toLowerCase() === it.nombre.toLowerCase());
  if (pila && resto) { const k = Math.min(resto, Math.max(0, PILA_MUNICION_CINTURON - pila.cantidad)); pila.cantidad += k; resto -= k; }
  // Suelta en el cinturón no se apila: cada espacio, como mucho PILA_MUNICION_CINTURON.
  for (let primera = true; resto > 0; primera = false) { const k = Math.min(resto, PILA_MUNICION_CINTURON); x.cinturon.items.push({ ...it, id: primera ? it.id : uid(), cantidad: k }); resto -= k; }
}

/** Mete n unidades de esta munición (del suelo o «de la nada») en el contenedor. Devuelve cuántas entraron. */
export function cargarEn(p: Personaje, contId: string, mun: Item, n: number): number {
  const c = porId(p, contId);
  if (!c || !aceptaMunicion(c, mun.nombre)) return 0;
  const k = Math.min(n, hueco(c));
  if (k <= 0) return 0;
  if (!(c.municion ?? 0)) c.municionItem = plantilla({ ...mun, tiradoPor: undefined });
  c.municion = (c.municion ?? 0) + k; c.municionDe = mun.nombre;
  return k;
}

/** Munición que se puede recuperar si nadie dice lo contrario: flechas, virotes y dardos de cerbatana. */
export const recuperablePorDefecto = (nombre: string) => /flecha|virote|dardo/i.test(nombre);
export const esRecuperable = (it: Item) => it.recuperable ?? recuperablePorDefecto(it.nombre);
/** Al disparar munición recuperable, cada disparo tiene al azar entre un 10 y un 50 % de dejarla en el suelo. */
export const probAlAzar = (azar = Math.random()) => 10 + azar * 40;
/** Al disparar: ¿esta pieza cae al suelo (se puede recoger) o se pierde? */
export const caeAlSuelo = (it: Item, azar = Math.random(), prob = probAlAzar()) => esRecuperable(it) && azar * 100 < prob;
