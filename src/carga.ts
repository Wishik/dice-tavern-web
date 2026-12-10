import { CALIDADES, TAMANOS, type Item } from './types';

/**
 * Sistema de carga por huecos (manual casero «Sistema de carga por huecos, mochilas y cinturones», 2026-12).
 * Fase 1: datos de cada objeto. Las reglas de huecos llegan en la fase 2.
 */

/** Nombre visible del tamaño. */
export const nombreTamano = (it: Pick<Item, 'tamano'>) => TAMANOS.find((t) => t.id === it.tamano)?.es;

/** Datos de carga que se enseñan en la ficha del objeto (delante de sus detalles). */
export function datosCarga(it: Partial<Omit<Item, 'liquido'>>): Record<string, string> {
  const d: Record<string, string> = {};
  if (it.tipoM) d['Tipo'] = it.tipoM;
  if (it.subtipo && it.subtipo !== it.nombre && it.tipo !== 'arma') d['Subtipo'] = it.subtipo;
  const t = nombreTamano(it);
  if (t && !it.detalles?.['Tamaño']) d['Tamaño'] = t;
  const c = CALIDADES.find((x) => x.id === it.calidad);
  if (c) d['Calidad'] = c.es;
  if (it.gasto) d['Gasto'] = it.gasto.texto ?? it.gasto.tipo;
  if (it.alAgotarse) d['Al agotarse'] = it.alAgotarse;
  return d;
}
/** Ficha completa: datos de carga y luego los detalles propios. */
export const datosObjeto = (it: Partial<Omit<Item, 'liquido'>>): Record<string, string> => ({ ...datosCarga(it), ...(it.detalles ?? {}) });
