import { useEffect, useState } from 'react';
import { supabase } from './store';
import { partidaDe } from './alijos';
import { normalizarTexto } from './data';
import type { EntradaTexto, Montura, Personaje, RecursoExtra } from './types';

/**
 * Biblioteca de la campaña (además de objetos y criaturas): conjuros, dotes, rasgos y recursos creados para esta partida.
 * Se guarda en partidas.combate.biblioteca (solo el máster escribe); los jugadores la leen al añadir cosas a su hoja.
 */
export interface ConjuroBib { id: string; nombre: string; nivel: number; descripcion: string; base?: string }
export type EntradaBib = EntradaTexto & { id: string };
export interface BibliotecaExtra { conjuros?: ConjuroBib[]; dotes?: EntradaBib[]; rasgos?: EntradaBib[]; recursos?: RecursoExtra[]; monturas?: Montura[] }
export type TipoBib = keyof BibliotecaExtra;

/** Lo que un personaje ha creado él mismo (fuera de la base de datos). Las dotes se filtran luego contra dotes.json. */
export interface Creados { conjuros: ConjuroBib[]; dotes: EntradaTexto[]; rasgos: EntradaTexto[]; recursos: RecursoExtra[]; monturas?: Montura[] }
export function creadosDe(p: Personaje): Creados {
  return {
    conjuros: (p.conjuros ?? []).filter((c) => c.descripcion !== undefined && !c.origen).map((c) => ({ id: '', nombre: c.nombre, nivel: c.nivel, descripcion: c.descripcion ?? '', base: c.base })),
    dotes: (p.dotes ?? []).filter((d) => !d.origen),
    rasgos: (p.rasgos ?? []).filter((r) => r.nombre.trim() && !r.origen),
    recursos: (p.recursosExtra ?? []).filter((r) => r.id.startsWith('propio-')),
    // Sin foto (pesa mucho) ni lo que lleva encima.
    monturas: (p.monturas ?? []).map((m) => ({ ...m, foto: '', equipo: [], carga: [] })),
  };
}

export const mismoNombre = (a: string, b: string) => normalizarTexto(a.trim()) === normalizarTexto(b.trim());

export async function bibliotecaExtraDe(partida: string): Promise<BibliotecaExtra> {
  if (!supabase) return {};
  const r = await supabase.from('partidas').select('combate').eq('id', partida).maybeSingle();
  return ((r.data as { combate: { biblioteca?: BibliotecaExtra } | null } | null)?.combate?.biblioteca) ?? {};
}

/** Biblioteca de la campaña en la que juega este personaje (vacía si no está en ninguna). */
export function useBibliotecaCampana(pj: string): BibliotecaExtra {
  const [b, setB] = useState<BibliotecaExtra>({});
  useEffect(() => {
    let vivo = true;
    partidaDe(pj).then((p) => (p ? bibliotecaExtraDe(p) : {})).then((x) => vivo && setB(x)).catch(() => {});
    return () => { vivo = false; };
  }, [pj]);
  return b;
}
