import type { Item, Personaje } from './types';
import { car, modificador } from './rules';
import { cambiarContador, cierreBebida, efectoMedia, maxDeshidratado, maxDesnutrido, mediaDia, usosHidratacion } from './estadosBase';
import { diaDe, ponerEstado, quitarEstado } from './comidaBebida';
import { comidaDe } from './usar';

/** Días de Conserva de una comida («3 días», «1 semana», «2 semanas», «1 mes»). */
export function diasConserva(t: string | undefined): number {
  const m = /(\d+)\s*(d[ií]a|semana|mes)/i.exec(t ?? '');
  if (!m) return Infinity;
  const n = parseInt(m[1], 10);
  return /^d/i.test(m[2]) ? n : /^s/i.test(m[2]) ? n * 7 : n * 30;
}

/** Sube un contador con máximo (Desnutrido, Deshidratado): lo pone, lo cambia o lo quita. */
function moverContador(p: Personaje, id: 'desnutrido' | 'deshidratado', cambio: number, max: number): string | null {
  if (!cambio) return null;
  const tiene = p.estados.includes(id);
  const nombre = id === 'desnutrido' ? 'Desnutrido' : 'Deshidratado';
  if (!tiene) {
    if (cambio < 0) return null;
    ponerEstado(p, id, { contador: Math.min(max, cambio) });
    return `${nombre} (${Math.min(max, cambio)}/${max})`;
  }
  const d = p.estadosDetalle![id];
  const r = cambiarContador(d, (d.contador ?? 1) + cambio, max);
  if (!r.det) { quitarEstado(p, id); return `se quita ${nombre}`; }
  p.estadosDetalle![id] = r.det;
  if (r.agotMenos) p.agotamiento = Math.max(0, (p.agotamiento ?? 0) - r.agotMenos);
  return `${nombre} (${r.det.contador}/${max})`;
}

/** Comida que pasa un día: sube su contador oculto y, pasada su Conserva, cuenta los días en mal estado. Devuelve las que se estropean hoy. */
export function envejecerComida(p: Personaje): string[] {
  const nuevas: string[] = [];
  const uno = (it: Item | null | undefined, prof = 0) => {
    if (!it || prof > 8) return;
    if (comidaDe(it)) {
      it.dias = (it.dias ?? 0) + 1;
      const c = diasConserva(it.detalles?.['Conserva']);
      if (it.dias > c) { if (!it.diasMal) nuevas.push(it.nombre); it.diasMal = it.dias - c; }
    }
    for (const x of it.contenido ?? []) uno(x, prof + 1);
    for (const b of it.bolsillos ?? []) { uno(b.item, prof + 1); for (const x of b.mas ?? []) uno(x, prof + 1); }
    for (const l of Object.values(it.atado ?? {})) for (const x of l ?? []) uno(x, prof + 1);
  };
  for (const it of p.mochila ?? []) uno(it);
  for (const it of p.cinturon?.items ?? []) uno(it);
  for (const it of Object.values(p.equipo ?? {})) uno(it as Item | null);
  return nuevas;
}

/**
 * Amanecer (v1.5): cierra el día de comida (media → dados del descanso largo y Desnutrido) y de bebida (→ Deshidratado),
 * sube 1 día la Conserva de toda la comida y empieza un día nuevo. Devuelve el ajuste de dados y un resumen.
 */
export function amanecer(p: Personaje, clima?: string, efectos: { comida?: boolean; bebida?: boolean } = {}): { ajusteDg: number; lineas: string[] } {
  p.estados = [...(p.estados ?? [])];
  p.estadosDetalle = { ...(p.estadosDetalle ?? {}) };
  const modCon = modificador(car(p, 'CON'));
  const dia = diaDe(p);
  const lineas: string[] = [];
  const media = mediaDia(dia.comidas.map((c) => c.puntos));
  const ef0 = efectoMedia(media);
  // Desnutrido apagado (Катя 28-dic): tampoco quita dados de golpe (ni por no comer ni por mal alimentado); los de más sí.
  const ef = efectos.comida === false ? { ...ef0, dg: Math.max(0, ef0.dg) } : ef0;
  lineas.push(`Comida: ${dia.comidas.length} ${dia.comidas.length === 1 ? 'comida' : 'comidas'}, media ${media}${ef.dg ? ` → ${ef.dg > 0 ? '+' : ''}${ef.dg} DG en el descanso largo` : ''}`);
  // El DM puede apagar Desnutrido / Deshidratado (el resto de efectos de comida y bebida siguen).
  const des = efectos.comida === false ? null : moverContador(p, 'desnutrido', ef.desnutrido, maxDesnutrido(modCon));
  if (des) lineas.push(des);
  const necesario = usosHidratacion(clima);
  const beb = cierreBebida(dia.bebido ?? 0, necesario, dia.sinLlegar ?? 0);
  lineas.push(`Bebida: ${dia.bebido ?? 0}/${necesario} usos`);
  const hid = efectos.bebida === false ? null : moverContador(p, 'deshidratado', beb.cambio, maxDeshidratado(modCon));
  if (hid) lineas.push(hid);
  p.estadosDetalle._dia = { dia: { comidas: [], bebido: 0, ...(beb.sinLlegar ? { sinLlegar: beb.sinLlegar } : {}) } };
  const malas = envejecerComida(p);
  if (malas.length) lineas.push(`En mal estado: ${malas.join(', ')}`);
  return { ajusteDg: ef.dg, lineas };
}
