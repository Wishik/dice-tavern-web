import type { Clase } from './data';
import type { ClaseComida, Personaje } from './types';
import { car, modificador } from './rules';
import { CLASES_COMIDA } from './estadosBase';
import { finDescanso } from './comidaBebida';
import { avanzarContadores, descansoCorto, descansoLargo } from './recursos';

/**
 * Descansos que lleva el DM (Sistema de carga v1.5). Los PG de los dados de golpe gastados durante un descanso corto
 * se guardan como «previstos» en estadosDetalle._descanso ({ nota: id del descanso, pg, contador: dados }) y se aplican al finalizar.
 */
export const CLAVE_DESCANSO = '_descanso';

export function previstos(p: Personaje, id: string | undefined): { pg: number; dados: number } {
  const d = p.estadosDetalle?.[CLAVE_DESCANSO];
  return id && d?.nota === id ? { pg: d.pg ?? 0, dados: d.contador ?? 0 } : { pg: 0, dados: 0 };
}

/**
 * Un dado de golpe durante el descanso corto: el modificador del estado de comida (el que tenía al empezar) va a cada dado,
 * con mínimo 1, y el de CON solo una vez por descanso. Devuelve los PG que suma este dado.
 */
export function dadoEnDescanso(p: Personaje, id: string, tirada: number, comida: ClaseComida | null | undefined): number {
  const antes = previstos(p, id);
  const mod = comida ? CLASES_COMIDA[comida].dg : 0;
  const n = Math.max(1, tirada + mod) + (antes.dados === 0 ? modificador(car(p, 'CON')) : 0);
  const suma = Math.max(0, antes.pg + n);
  p.estadosDetalle = { ...(p.estadosDetalle ?? {}), [CLAVE_DESCANSO]: { nota: id, pg: suma, contador: antes.dados + 1 } };
  return suma - antes.pg;
}

const quitarPrevistos = (p: Personaje) => { const d = { ...(p.estadosDetalle ?? {}) }; delete d[CLAVE_DESCANSO]; p.estadosDetalle = d; };
const sumarPg = (p: Personaje, n: number) => { if (n > 0) p.pg = { ...p.pg, actual: Math.min(p.pg.max, Math.max(0, p.pg.actual) + n) }; };
const despertar = (p: Personaje) => { if (p.pg.actual > 0) p.estados = (p.estados ?? []).filter((e) => e !== 'inconsciente' && e !== 'moribundo'); };

/** Finalizar descanso corto. Efectivo: PG previstos, rasgos, Intoxicado −1, alcohol −3. No efectivo: la mitad de los PG (abajo) y nada más. */
export function finCorto(p: Personaje, id: string, clase: Clase | null | undefined, efectivo: boolean) {
  const pg = previstos(p, id).pg;
  quitarPrevistos(p);
  if (efectivo) { sumarPg(p, pg); descansoCorto(p, clase); }
  else { sumarPg(p, Math.floor(pg / 2)); finDescanso(p, { intox: 0, alcohol: 'nada' }); }
  despertar(p);
}

export type ModoLargo = 'efectivo' | 'corto' | 'nada';
/**
 * Finalizar descanso largo. Efectivo: descanso largo completo con los dados de la media de comida. «Cuenta como corto»: mitad de los PG que
 * faltan y lo del descanso corto. «No cuenta»: nada. En todos los casos avanzan Desnutrido y Deshidratado (y los estados de comida y bebida).
 */
export function finLargo(p: Personaje, clase: Clase | null | undefined, modo: ModoLargo, ajusteDg = 0) {
  quitarPrevistos(p);
  if (modo === 'efectivo') { descansoLargo(p, ajusteDg); return; }
  if (modo === 'corto') { sumarPg(p, Math.floor((p.pg.max - Math.max(0, p.pg.actual)) / 2)); descansoCorto(p, clase); }
  else finDescanso(p, { intox: 0, alcohol: 'nada' });
  avanzarContadores(p);
  despertar(p);
}
