import { CALIDADES, TAMANOS, type Item } from './types';
import { huecosUnidad, indiceCalidad, porHuecoSuelto, tiemposMochila, unidadesUna } from './huecos';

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
export const datosObjeto = (it: Partial<Omit<Item, 'liquido'>>): Record<string, string> => {
  const d = { ...datosCarga(it), ...sinTiemposViejos(it), ...datosRopa(it), ...datosMochila(it) };
  if (d['Tamaño']) d['Tamaño'] = tamanoConHuecos(it, d['Tamaño']);
  return d;
};
/** «Pequeño (2 por hueco · volumen 20)» (Катя 30-dic): lo que ocupa suelto en la mochila y su volumen dentro de un contenedor. */
function tamanoConHuecos(it: Partial<Omit<Item, 'liquido'>>, texto: string): string {
  if (!it.tamano || it.tipo === 'mochila' || it.tipo === 'contenedor' || /\(/.test(texto)) return texto;
  const por = porHuecoSuelto({ tamano: it.tamano, tipo: it.tipo ?? 'otro' });
  const h = por > 1 ? `${por} por hueco` : `${huecosUnidad({ tamano: it.tamano, ocupa: it.ocupa })} hueco${huecosUnidad({ tamano: it.tamano, ocupa: it.ocupa }) === 1 ? '' : 's'}`;
  const v = unidadesUna({ tamano: it.tamano, subtipo: it.subtipo });
  return `${texto} (${h} · volumen ${String(v).replace('.', ',')})`;
}
/** Mochilas: los tiempos viejos de la ficha («Ponérsela…») se sustituyen por los de quitar y poner (Катя 30-dic). */
const sinTiemposViejos = (it: Partial<Omit<Item, 'liquido'>>) => Object.fromEntries(Object.entries(it.detalles ?? {}).filter(([k]) => it.tipo !== 'mochila' || !/^Pon[eé]rs/.test(k)));
const datosMochila = (it: Partial<Omit<Item, 'liquido'>>): Record<string, string> => {
  if (it.tipo !== 'mochila' || !it.nombre) return {};
  const t = tiemposMochila({ nombre: it.nombre, subtipo: it.subtipo });
  return { 'Quitar': t.quitar, 'Poner': t.poner };
};
/** Ropa (Катя 29-dic): si es acorazada y sus bolsillos ocultos y normales, con la CD para encontrar lo escondido. */
function datosRopa(it: Partial<Omit<Item, 'liquido'>>): Record<string, string> {
  if (it.tipo !== 'ropa') return {};
  const q = CALIDADES[indiceCalidad(it.calidad)];
  const b = [0, 1].map((i) => it.bolsillos?.[i] ?? { item: null });
  const ocultos = b.filter((x) => x.oculto);
  return {
    'Acorazada': it.acorazada ? 'Sí (−2 al daño contundente, perforante o cortante no mágico; −5 pies)' : 'No',
    'Bolsillos': `${ocultos.length} oculto${ocultos.length === 1 ? '' : 's'} y ${2 - ocultos.length} normal${2 - ocultos.length === 1 ? '' : 'es'}`,
    ...(ocultos.length ? { 'CD para encontrar lo escondido': ocultos.map((x) => x.cd ?? q.ropa.cd).join(' / ') } : {}),
  };
}
