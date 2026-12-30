import { supabase } from './store';
import type { ClaseComida } from './types';
import type { Campamento, Fecha, TipoClima } from './clima';

/**
 * Datos de la campaña (Sistema de carga v1.5): descanso en marcha, descansos cortos del día, jugadores inactivos,
 * clima y calendario. Van dentro de partidas.combate (jsonb) en `campana`: los jugadores los pueden leer y no hace falta SQL.
 */
export interface DescansoCampana {
  id: string; tipo: 'corto' | 'largo'; pausa?: boolean;
  /** Largo: ya ha pasado el Amanecer (el botón pasa a «Finalizar descanso largo»). */
  amanecer?: boolean;
  /** Clase de comida de cada personaje al empezar (en un descanso corto vale la que tenía al empezar). */
  comida?: Record<string, ClaseComida | null>;
  /** Largo: dados de golpe de más o de menos por la media de comida (los pone el Amanecer). */
  ajustes?: Record<string, number>;
}
export interface Campana {
  descanso?: DescansoCampana | null;
  /** Descansos cortos desde el último Amanecer (máximo 2). */
  cortosHoy?: number;
  /** Personajes inactivos (congelados). */
  inactivos?: string[];
  /** Lo atado a la mochila que no es lo pensado y que el máster ya ha revisado, por personaje (ids). Se borra al cambiar Activo/Inactivo (Катя 29-dic). */
  atadoRevisado?: Record<string, string[]>;
  clima?: string;
  /** Campamento del descanso en marcha (lo rellena el DM; Катя 30-dic). */
  campamento?: Campamento | null;
  /** Adaptaciones al clima que marca el DM a mano (cuentan como resistencia), por personaje. */
  adaptados?: Record<string, TipoClima[]>;
  calendario?: { inicio: Fecha; hoy: Fecha };
  /** Efectos que el DM apaga (false); sin valor = encendido. clima: TS de clima; comida: Desnutrido; bebida: Deshidratado. */
  efectos?: { clima?: boolean; comida?: boolean; bebida?: boolean };
}

const cache = new Map<string, Campana>();
export const campanaCache = (partida: string) => cache.get(partida);
export function recordarCampana(partida: string, c: Campana | undefined) { if (c) cache.set(partida, c); }

export async function leerCampana(partida: string): Promise<Campana> {
  if (!supabase) return {};
  const r = await supabase.from('partidas').select('combate').eq('id', partida).maybeSingle();
  const c = ((r.data?.combate ?? {}) as { campana?: Campana }).campana ?? {};
  cache.set(partida, c);
  return c;
}
/** Lee, cambia y guarda la campaña (sin tocar el resto del combate). */
export async function cambiarCampana(partida: string, f: (c: Campana) => Campana): Promise<Campana> {
  if (!supabase) throw new Error('Sin conexión');
  const r = await supabase.from('partidas').select('combate').eq('id', partida).maybeSingle();
  if (r.error) throw new Error(r.error.message);
  const combate = (r.data?.combate ?? { ronda: 1, turno: null, enemigos: [] }) as Record<string, unknown>;
  const nueva = f(structuredClone((combate.campana as Campana) ?? {}));
  const { error } = await supabase.from('partidas').update({ combate: { ...combate, campana: nueva } }).eq('id', partida);
  if (error) throw new Error(error.message);
  cache.set(partida, nueva);
  return nueva;
}
