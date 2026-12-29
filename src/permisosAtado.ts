import type { Enganche, Item, PeticionAtado, Personaje } from './types';
import { ENGANCHES, ENGANCHE_FAROL, cabeEnEnganche } from './huecos';
import { listaDe, porId } from './contenedores';
import { campanaActual } from './campana';
import { firmaObjeto } from './rules';

/**
 * Atado a la mochila con permiso del máster (Катя 29-dic). En un enganche va lo pensado para él (antorchas, cuerda…);
 * otra cosa que quepa por tamaño necesita que el máster diga que sí, si el personaje está en una campaña y activo.
 * Las peticiones y los «no» van en estadosDetalle._permisos (el jugador y el máster pueden escribirlo).
 */
const enganche = (e: Enganche) => (e === 'farol' ? ENGANCHE_FAROL : ENGANCHES.find((x) => x.id === e)!);
export const nombreEnganche = (e: Enganche) => enganche(e).es;
export const esPensado = (e: Enganche, it: Pick<Item, 'nombre' | 'subtipo'>) => enganche(e).pensado.test(it.subtipo ?? it.nombre) || enganche(e).pensado.test(it.nombre);

/** ¿El personaje está en una campaña y activo (la hoja propia)? */
export function activoEnCampana(p: Pick<Personaje, 'id'>): boolean {
  const c = campanaActual();
  return !!c.partida && !(c.c?.inactivos ?? []).includes(p.id);
}
export const necesitaPermiso = (p: Pick<Personaje, 'id'>, e: Enganche, it: Item) => !esPensado(e, it) && activoEnCampana(p);

type ConDet = { estadosDetalle?: Personaje['estadosDetalle'] };
const det = (p: ConDet) => (p.estadosDetalle ??= {});
export const peticiones = (p: ConDet): PeticionAtado[] => p.estadosDetalle?._permisos?.peticiones ?? [];
export const rechazos = (p: ConDet): string[] => p.estadosDetalle?._permisos?.rechazos ?? [];
function poner(p: ConDet, pet: PeticionAtado[], rech: string[]) {
  if (pet.length || rech.length) det(p)._permisos = { ...(pet.length ? { peticiones: pet } : {}), ...(rech.length ? { rechazos: rech } : {}) };
  else delete det(p)._permisos;
}
const id36 = () => Math.random().toString(36).slice(2, 10);

/** El jugador pide permiso (una vez por objeto y enganche). */
export function pedirPermiso(p: Personaje, e: Enganche, it: Item, cantidad = 1) {
  if (peticiones(p).some((x) => x.item === it.id && x.e === e)) return;
  poner(p, [...peticiones(p), { id: id36(), e, item: it.id, nombre: it.nombre, cantidad }], rechazos(p));
}
export const quitarRechazos = (p: ConDet) => poner(p, peticiones(p), []);

/** Lo atado que no es lo pensado (el máster lo revisa al entrar el jugador en la campaña o activarse: campana.atadoRevisado). */
export function atadoSinValidar(p: Pick<Personaje, 'equipo'>): { e: Enganche; id: string; nombre: string }[] {
  const at = p.equipo.mochila?.atado ?? {};
  return (Object.entries(at) as [Enganche, Item[] | undefined][]).flatMap(([e, l]) => (l ?? []).filter((y) => !esPensado(e, y)).map((y) => ({ e, id: y.id, nombre: y.nombre })));
}

/** Saca n unidades del objeto (por id) de donde esté: listas, contenedores o un hueco del equipo. */
function sacarN(x: Personaje, id: string, n: number): Item | null {
  const l = listaDe(x, id);
  if (l) {
    const k = l.findIndex((y) => y.id === id); if (k < 0) return null;
    if (n >= l[k].cantidad) return l.splice(k, 1)[0];
    l[k].cantidad -= n; return { ...structuredClone(l[k]), id: id36(), cantidad: n };
  }
  for (const b of x.equipo.ropa?.bolsillos ?? []) {
    const todos = [b.item, ...(b.mas ?? [])];
    const y = todos.find((z) => z?.id === id);
    if (y) { if (n < y.cantidad) { y.cantidad -= n; return { ...structuredClone(y), id: id36(), cantidad: n }; } if (b.item?.id === id) b.item = b.mas?.shift() ?? null; else b.mas = (b.mas ?? []).filter((z) => z.id !== id); if (!b.mas?.length) delete b.mas; return y; }
  }
  const r = (Object.keys(x.equipo) as (keyof Personaje['equipo'])[]).find((k) => x.equipo[k]?.id === id);
  if (r) { const y = x.equipo[r]!; if (n < y.cantidad) { y.cantidad -= n; return { ...structuredClone(y), id: id36(), cantidad: n }; } x.equipo[r] = null; return y; }
  return null;
}

/** Ata ya (sin preguntar): mueve n unidades al enganche y las junta con las iguales si son antorchas. */
export function atarYa(x: Personaje, e: Enganche, id: string, n: number, validado = false): string | null {
  const m = x.equipo.mochila; if (!m) return null;
  const y = sacarN(x, id, n); if (!y) return null;
  if (validado) y.validadoMaster = true;
  m.atado ??= {};
  const lista = m.atado[e] ??= [];
  const igual = e === 'antorchas' ? lista.find((z) => firmaObjeto(z) === firmaObjeto(y)) : undefined;
  if (igual) { igual.cantidad += y.cantidad; return igual.id; }
  lista.push(y);
  return y.id;
}

/** El máster dice que sí: se ata (si aún se puede). Devuelve el id de lo atado, o un texto si no se ha podido. */
export function aprobar(x: Personaje, pid: string): { id?: string; error?: string } {
  const pet = peticiones(x).find((z) => z.id === pid);
  poner(x, peticiones(x).filter((z) => z.id !== pid), rechazos(x));
  if (!pet) return {};
  const it = porId(x, pet.item);
  if (!it) return { error: `«${pet.nombre}» ya no está en su inventario.` };
  const motivo = cabeEnEnganche(pet.e, { ...it, cantidad: pet.cantidad }, x.equipo.mochila?.atado?.[pet.e] ?? []);
  if (motivo) return { error: motivo };
  const id = atarYa(x, pet.e, pet.item, pet.cantidad, true);
  return id ? { id } : { error: 'No se ha podido atar.' };
}
/** El máster dice que no: el jugador verá el aviso. */
export function rechazar(x: ConDet, pid: string) {
  const pet = peticiones(x).find((z) => z.id === pid);
  poner(x, peticiones(x).filter((z) => z.id !== pid), pet ? [...rechazos(x), `Atar «${pet.nombre}» en el enganche ${nombreEnganche(pet.e)}`] : rechazos(x));
}
/** Lo atado sin validar: el máster lo da por bueno. */
export function validar(x: Personaje, id: string) {
  for (const l of Object.values(x.equipo.mochila?.atado ?? {})) for (const y of l ?? []) if (y.id === id) y.validadoMaster = true;
}
