import { useSyncExternalStore } from 'react';
import type { Campana, DescansoCampana } from './campanaDatos';

/**
 * Campaña que ve la hoja abierta (Sistema de carga v1.5): descanso en marcha, clima, inactivos.
 * La pone la hoja del jugador (o la pantalla de la partida del máster); sin partida, todo es undefined (no se comprueba nada).
 */
let actual: { partida?: string; c?: Campana } = {};
const oyentes = new Set<() => void>();
export const campanaActual = () => actual;
export function ponerCampana(partida: string | undefined, c: Campana | undefined) { actual = partida ? { partida, c: c ?? {} } : {}; oyentes.forEach((f) => f()); }
export const escucharCampana = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };
export const useCampana = () => useSyncExternalStore(escucharCampana, campanaActual);
/** ¿Hay un descanso en marcha (no en pausa)? undefined = la hoja no está en una campaña. */
export const descansoEnMarcha = (): boolean | undefined => (actual.partida ? !!actual.c?.descanso && !actual.c.descanso.pausa : undefined);
export const descansoActual = (): DescansoCampana | null => actual.c?.descanso ?? null;
export const enCampana = () => !!actual.partida;
export const esPequena = (tamano?: string) => /^peque/i.test(tamano ?? '');
/** Cuánto gasta cada comida o uso de bebida según el tamaño (Катя 28-dic): Pequeña la mitad, Grande y Enorme el doble, Gargantuesca ×4. */
export const factorTamano = (tamano?: string) => (/^(peque|diminut)/i.test(tamano ?? '') ? 0.5 : /^gargant/i.test(tamano ?? '') ? 4 : /^(grande|enorme)/i.test(tamano ?? '') ? 2 : 1);
