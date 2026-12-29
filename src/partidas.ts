import { atadoSinValidar } from './permisosAtado';
import { campanaCache, recordarCampana, type Campana } from './campanaDatos';
import { textoClasesBreve } from './multiclase';
import { defensasPersonaje, type Defensa } from './defensas';
import { supabase } from './store';
import { L } from './i18n';
import type { EfectoCar, Enganche, Item, Personaje } from './types';
import { objetosPropios } from './bibliotecaObjetos';
import { ajustarMaltrecho, normalizar } from './personaje';
import { calcularCA, car, iniciativa, meterEnMochila, modificador, percepcionPasiva } from './rules';
const velocidadesSeguras = (p: Personaje): Record<string, number> => {
  try {
    const v = p.velocidad ?? { andando: 30, trepando: '', nadando: '', volando: '' };
    const otra = (campo: 'trepando' | 'nadando' | 'volando', k: 'trepar' | 'nadar' | 'volar') => parseInt(v[campo], 10) || velocidadRasgo(p, k)?.pies || 0;
    return { [L('andando', 'шагом')]: v.andando || 0, [L('trepando', 'лазая')]: otra('trepando', 'trepar'), [L('nadando', 'плавая')]: otra('nadando', 'nadar'), [L('volando', 'летая')]: otra('volando', 'volar') };
  } catch { return {}; }
};
const modConSeguro = (p: Personaje) => { try { return modificador(car(p, 'CON')); } catch { return 0; } };
import type { Monstruo } from './views/Combate';
import { creadosDe, type BibliotecaExtra, type Creados } from './bibliotecaCampana';
import { velocidadRasgo } from './bonos';

export interface Partida { id: string; nombre: string; codigo: string; master: string; creada: string; combate?: Combate | null }

/** Enemigo en el combate. Los de un mismo grupo comparten iniciativa. */
export interface Enemigo { id: string; monstruo: string | null; nombre: string; grupo: string | null; /** Color de bando (ver COLORES en Combate.tsx). Sin color = rojo. */ bando?: string; ini: number | null; bonoIni: number; pg: number; pgMax: number; temp?: number; ca: number; estados: string[]; agotamiento?: number; estadosDetalle?: Personaje['estadosDetalle']; /** Efectos temporales del máster en características y habilidades. */ efectos?: EfectoCar[]; /** Tamaño elegido al añadirla (criaturas con varios, p. ej. «Mediano o pequeño»). */ tamano?: string }
/** Tirada del máster en el combate (enemigos), para el historial. */
export interface TiradaMaster { id: string; combate?: string; quien: string; etiqueta: string; formula: string; total: number; detalle: string; modo: string; critico: string | null; creada: string }
/** Un combate. Los jugadores van al primero salvo que estén en `pjs` de otro. */
export interface CombateUno { id: string; nombre?: string; ronda: number; turno: string | null; enemigos: Enemigo[]; pjs?: string[]; /** El historial de tiradas empieza aquí (se pone al terminar el combate). */ desde?: string; /** Color de bando de cada jugador (por id de personaje). */ colores?: Record<string, string> }
/** Lo guardado en la partida: el primer combate en la raíz (como antes) y los demás en `otros`. */
export interface Combate { ronda: number; turno: string | null; enemigos: Enemigo[]; nombre?: string; desde?: string; pjs?: string[]; colores?: Record<string, string>; tiradas?: TiradaMaster[]; otros?: CombateUno[]; /** Campaña (v1.5): descansos, clima, calendario, inactivos (src/campanaDatos.ts). */ campana?: Campana; /** Criaturas creadas por el máster para esta partida. */ criaturas?: Monstruo[]; /** Más personajes del máster (además del de su fila de miembros). */ pjsMaster?: string[]; /** Conjuros, dotes, rasgos y recursos de la campaña. */ biblioteca?: BibliotecaExtra }
export interface Miembro {
  usuario: string;
  alias: string;
  personaje: string | null;
  /** Resumen del personaje elegido (null si aún no ha elegido o no se puede ver). */
  pj: (Pick<Personaje, 'nombre' | 'raza' | 'clase' | 'nivel' | 'foto' | 'pg' | 'pm' | 'estados' | 'estadosDetalle' | 'agotamiento' | 'iniciativaActual'> & { ca: number; bonoIni: number; /** Percepción pasiva. */ pasiva?: number; /** Modificador de CON (aguantar la respiración). */ modCon?: number; /** Velocidades base en pies (andando, nadando…). */ velocidades?: Record<string, number>; /** Tamaño (Mediano, Pequeño…). */ tamano?: string; /** Resistencias, inmunidades… (src/defensas.ts). */ defensas: Defensa[]; /** Objetos creados por el jugador (para la biblioteca de la campaña). */ propios: Item[]; /** Conjuros, dotes, rasgos y recursos creados por el jugador. */ creados: Creados; /** Atado a la mochila que no es lo pensado y no ha validado el máster. */ atadoRaro?: { e: Enganche; id: string; nombre: string }[] }) | null;
}

// Sin 0/O ni 1/I/L para que el código se pueda dictar sin errores.
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function nuevoCodigo(n = 6) {
  const a = new Uint32Array(n); crypto.getRandomValues(a);
  return Array.from(a, (x) => LETRAS[x % LETRAS.length]).join('');
}

function sb() {
  if (!supabase) throw new Error(L('Las partidas necesitan una cuenta (no funcionan en modo local).', 'Для партий нужен аккаунт (в локальном режиме они не работают).'));
  return supabase;
}
function err(m: string): Error {
  if (/relation .*(partidas|miembros)|does not exist|could not find the (table|function)/i.test(m))
    return new Error(L('Falta preparar las partidas en Supabase: ejecuta de nuevo supabase/schema.sql en el SQL Editor.', 'Партии ещё не настроены в Supabase: выполни заново supabase/schema.sql в SQL Editor.'));
  if (/codigo no encontrado/i.test(m)) return new Error(L('No hay ninguna partida con ese código.', 'Партии с таким кодом нет.'));
  return new Error(m);
}
async function yo() { const { data } = await sb().auth.getSession(); return data.session?.user.id ?? ''; }

export async function misPartidas(): Promise<Partida[]> {
  const { data, error } = await sb().from('partidas').select('*').order('creada', { ascending: false });
  if (error) throw err(error.message);
  return data as Partida[];
}

/** En qué partidas juega cada uno de mis personajes: { idPersonaje: [idPartida…] }. Un personaje puede estar en varias. */
export async function partidasDeMisPersonajes(): Promise<Record<string, string[]>> {
  const { data, error } = await sb().from('miembros').select('partida, personaje').eq('usuario', await yo()).not('personaje', 'is', null);
  if (error) throw err(error.message);
  const out: Record<string, string[]> = {};
  for (const f of (data ?? []) as { partida: string; personaje: string }[]) (out[f.personaje] ??= []).push(f.partida);
  // Y los personajes extra que el máster lleva en sus partidas.
  const mias = await sb().from('partidas').select('id, combate').eq('master', await yo());
  for (const g of (mias.data ?? []) as { id: string; combate: Combate | null }[])
    for (const pj of g.combate?.pjsMaster ?? []) if (!(out[pj] ??= []).includes(g.id)) out[pj].push(g.id);
  return out;
}

export async function crearPartida(nombre: string): Promise<Partida> {
  const c = sb(); const uid = await yo();
  for (let intento = 0; intento < 5; intento++) {
    const { data, error } = await c.from('partidas').insert({ nombre: nombre.trim(), codigo: nuevoCodigo(), master: uid }).select('*').single();
    if (error) { if (/duplicate|unique/i.test(error.message)) continue; throw err(error.message); }
    const m = await c.from('miembros').insert({ partida: data.id, usuario: uid });
    if (m.error) throw err(m.error.message);
    return data as Partida;
  }
  throw new Error(L('No se pudo crear el código. Prueba otra vez.', 'Не удалось создать код. Попробуй ещё раз.'));
}

export async function unirse(codigo: string): Promise<string> {
  const { data, error } = await sb().rpc('unirse', { cod: codigo.trim().toUpperCase() });
  if (error) throw err(error.message);
  return data as string;
}

export async function cargarPartida(id: string): Promise<{ partida: Partida; miembros: Miembro[] }> {
  const c = sb();
  const p = await c.from('partidas').select('*').eq('id', id).maybeSingle();
  if (p.error) throw err(p.error.message);
  if (!p.data) throw new Error(L('Esta partida no existe o ya no estás en ella.', 'Этой партии нет, или ты в ней больше не состоишь.'));
  const m = await c.from('miembros').select('usuario, personaje, unido').eq('partida', id).order('unido');
  if (m.error) throw err(m.error.message);
  const filas = [...m.data as { usuario: string; personaje: string | null }[]];
  // Personajes extra del máster (rivales, PNJ con hoja…): se guardan en la partida y salen como filas suyas.
  const extra = ((p.data as Partida).combate?.pjsMaster ?? []).filter((x) => !filas.some((f) => f.personaje === x));
  pjsMasterCache.set(id, (p.data as Partida).combate?.pjsMaster ?? []);
  recordarCampana(id, (p.data as Partida).combate?.campana);
  extra.forEach((x) => filas.push({ usuario: (p.data as Partida).master, personaje: x }));
  const ids = [...new Set(filas.map((f) => f.usuario))];
  const pjs = filas.map((f) => f.personaje).filter(Boolean) as string[];
  const [al, pj] = await Promise.all([
    ids.length ? c.from('perfiles').select('id, alias').in('id', ids) : Promise.resolve({ data: [], error: null }),
    pjs.length ? c.from('personajes').select('id, datos').in('id', pjs) : Promise.resolve({ data: [], error: null }),
  ]);
  const alias = new Map(((al.data ?? []) as { id: string; alias: string }[]).map((x) => [x.id, x.alias]));
  const res = new Map(((pj.data ?? []) as { id: string; datos: Personaje }[]).map((x) => {
    const p = normalizar(x.datos);
    let ca = 10; try { ca = calcularCA(p).total; } catch { /* datos antiguos */ }
    return [x.id, { nombre: p.nombre, raza: p.raza, clase: textoClasesBreve(p), nivel: p.nivel, foto: p.foto, pg: p.pg, pm: p.pm, ca, pasiva: pasivaSegura(p), modCon: modConSeguro(p), velocidades: velocidadesSeguras(p), tamano: p.tamano || undefined, defensas: defensasSeguras(p), estados: p.estados ?? [], estadosDetalle: p.estadosDetalle ?? {}, agotamiento: p.agotamiento ?? 0, iniciativaActual: p.iniciativaActual ?? null, bonoIni: iniciativa(p), propios: objetosPropios(p), creados: creadosDe(p), atadoRaro: (() => { try { return atadoSinValidar(p); } catch { return []; } })() }];
  }));
  return {
    partida: p.data as Partida,
    miembros: filas.map((f) => ({ usuario: f.usuario, personaje: f.personaje, alias: alias.get(f.usuario) ?? '?', pj: f.personaje ? res.get(f.personaje) ?? null : null })),
  };
}

/** El máster lleva varios personajes en su partida: guarda la lista de los extra. */
export async function fijarPjsMaster(partida: string, ids: string[]) {
  const c = sb();
  const r = await c.from('partidas').select('combate').eq('id', partida).maybeSingle();
  if (r.error) throw err(r.error.message);
  const actual = ((r.data as { combate: Combate | null } | null)?.combate) ?? { ronda: 1, turno: null, enemigos: [] };
  pjsMasterCache.set(partida, ids);
  const { error } = await c.from('partidas').update({ combate: { ...actual, pjsMaster: ids } }).eq('id', partida);
  if (error) throw err(error.message);
}
export async function elegirPersonaje(partida: string, personaje: string | null) {
  const { error } = await sb().from('miembros').update({ personaje }).eq('partida', partida).eq('usuario', await yo());
  if (error) throw err(error.message);
}
export async function quitarMiembro(partida: string, usuario: string) {
  const { error } = await sb().from('miembros').delete().eq('partida', partida).eq('usuario', usuario);
  if (error) throw err(error.message);
}
export async function borrarPartida(id: string) {
  const { error } = await sb().from('partidas').delete().eq('id', id);
  if (error) throw err(error.message);
}
export const enlaceInvitacion = (codigo: string) => `${location.origin}/?unirse=${codigo}`;

/** Guarda el estado del combate (solo el máster puede cambiar su partida). */
const pjsMasterCache = new Map<string, string[]>();
export async function guardarCombate(partida: string, combate: Combate | null) {
  // El panel de combate no conoce los personajes extra del máster: se conservan siempre.
  const extra = pjsMasterCache.get(partida);
  let datos = extra?.length ? { ...(combate ?? { ronda: 1, turno: null, enemigos: [] }), pjsMaster: extra } : combate;
  // La campaña (descansos, clima, calendario) la guarda su panel: aquí se conserva la última conocida.
  const camp = campanaCache(partida);
  if (camp) datos = { ...(datos ?? { ronda: 1, turno: null, enemigos: [] }), campana: camp };
  const { error } = await sb().from('partidas').update({ combate: datos }).eq('id', partida);
  if (error) throw err(error.message);
}
/** El máster cambia campos permitidos de un jugador (vida, estados, iniciativa…) sin cargar toda la hoja. */
export async function cambiarJugador(pj: string, cambios: Record<string, unknown>) {
  const { error } = await sb().rpc('master_guardar', { pj, cambios: { ...cambios, actualizado: new Date().toISOString() } });
  if (error) throw err(error.message);
}

/** Un jugador cambia la vida o los estados de otro personaje de su partida («Usar sobre otro», v1.5; función miembro_guardar). */
export async function miembroGuardar(pj: string, cambios: Partial<Pick<Personaje, 'pg' | 'estados' | 'estadosDetalle'>>) {
  const { error } = await sb().rpc('miembro_guardar', { pj, cambios: { ...cambios, actualizado: new Date().toISOString() } });
  if (error) throw err(error.message);
}
/** «Usar sobre otro»: cura y/o da PG temporales a otro personaje de la partida. */
export async function curarOtro(pj: string, cura: number, temp = 0) {
  const r = await sb().from('personajes').select('datos').eq('id', pj).maybeSingle();
  if (r.error) throw err(r.error.message);
  if (!r.data) throw err('No se encontró ese personaje.');
  const x = normalizar((r.data as { datos: Personaje }).datos);
  const antes = x.pg.actual;
  const pg = { ...x.pg, actual: Math.min(x.pg.max, Math.max(0, x.pg.actual) + cura), temp: Math.max(x.pg.temp ?? 0, temp) };
  const estados = antes <= 0 && pg.actual > 0 ? (x.estados ?? []).filter((e) => e !== 'inconsciente' && e !== 'moribundo' && e !== 'estable') : x.estados;
  const y = { pg, estados: [...(estados ?? [])] };
  ajustarMaltrecho(y);
  await miembroGuardar(pj, y);
}

/** El máster cambia objetos de un jugador (mochila, cinturón y equipo): p. ej. renombrar o igualar un objeto creado. */
export async function cambiarObjetosJugador(pj: string, f: (it: Item) => Item) {
  const r = await sb().from('personajes').select('datos').eq('id', pj).maybeSingle();
  if (r.error) throw err(r.error.message);
  if (!r.data) return;
  const p = normalizar((r.data as { datos: Personaje }).datos);
  const equipo = Object.fromEntries(Object.entries(p.equipo).map(([k, v]) => [k, v ? f(v) : v]));
  await cambiarJugador(pj, { mochila: p.mochila.map(f), cinturon: { ...p.cinturon, items: p.cinturon.items.map(f) }, equipo });
}

/** El máster da un objeto a un jugador: va a su mochila (apilado con lo que ya tenga igual). */
export async function darAJugador(pj: string, it: Item) {
  const r = await sb().from('personajes').select('datos').eq('id', pj).maybeSingle();
  if (r.error) throw err(r.error.message);
  if (!r.data) throw new Error(L('No se encuentra ese personaje.', 'Персонаж не найден.'));
  const p = normalizar((r.data as { datos: Personaje }).datos);
  meterEnMochila(p, it);
  await cambiarJugador(pj, { mochila: p.mochila });
}

function defensasSeguras(p: Personaje): Defensa[] { try { return defensasPersonaje(p); } catch { return []; } }
function pasivaSegura(p: Personaje): number | undefined { try { return percepcionPasiva(p); } catch { return undefined; } }
