import type { AvisoTS, Personaje } from './types';
import { pedirTS } from './comidaBebida';

/** Clima de la campaña (v1.5). */
export const CLIMAS = [
  { id: 'normal', es: 'Normal', ru: 'Обычный' },
  { id: 'calido', es: 'Cálido', ru: 'Жаркий' },
  { id: 'calidoExtremo', es: 'Cálido extremo', ru: 'Очень жаркий' },
  { id: 'frio', es: 'Frío', ru: 'Холодный' },
  { id: 'frioExtremo', es: 'Frío extremo', ru: 'Очень холодный' },
] as const;
export const esNormal = (c?: string) => !c || c === 'normal';

/** Clima de la ropa puesta: 'calido', 'frio' o 'templado' (disfraz y túnica cuentan como templado); null sin ropa. */
export function climaRopa(p: Personaje): 'calido' | 'frio' | 'templado' | null {
  const r = p.equipo?.ropa;
  if (!r) return null;
  const t = `${r.subtipo ?? ''} ${r.nombre}`.toLowerCase();
  return /c[aá]lido/.test(t) ? 'calido' : /fr[ií]o/.test(t) ? 'frio' : 'templado';
}

/** TS de CON de clima al terminar un descanso (CD 10, o 12 en los extremos; +1 por cada fallo). null si no la hace. */
export function avisoClima(p: Personaje, clima: string | undefined): Omit<AvisoTS, 'id'> | null {
  if (esNormal(clima)) return null;
  const frio = clima === 'frio' || clima === 'frioExtremo';
  const est = p.estados ?? [];
  if (clima === 'frio' && est.includes('fuegoEnano')) return null;
  // Ropa (Катя, 26-dic): la adecuada evita la TS en Cálido o Frío (no en los extremos); la equivocada (o sin ropa) da desventaja.
  const ropa = climaRopa(p);
  const adecuada = ropa === (frio ? 'frio' : 'calido');
  if (adecuada && (clima === 'calido' || clima === 'frio')) return null;
  const cd = (clima === 'calidoExtremo' || clima === 'frioExtremo' ? 12 : 10) + (p.estadosDetalle?._clima?.contador ?? 0);
  const ventaja = frio ? [est.includes('fuegoEnano') && 'Fuego enano', est.includes('templado') && 'Templado'].filter(Boolean) : [];
  const quien = p.nombre || 'Personaje';
  return {
    tipo: 'clima', clima: frio ? 'frio' : 'calor', cd,
    texto: `${quien}: TS de CON CD ${cd} contra el ${frio ? 'frío' : 'calor'}${ventaja.length ? `, con ventaja (${ventaja.join(', ')})` : ''}${adecuada ? '' : `, con desventaja (${ropa ? 'ropa equivocada para el clima' : 'sin ropa'})`}.`,
  };
}
/** Manda al DM la TS de clima (antes de terminar el descanso, porque Fuego enano y Templado se acaban con él). */
export function pedirTSClima(p: Personaje, clima: string | undefined) { const a = avisoClima(p, clima); if (a) pedirTS(p, a); }

/** Vuelta a Normal: la CD vuelve a la inicial y, si el DM quiere, se quitan los niveles de Agotamiento (calor/frío). */
export function climaNormal(p: Personaje, quitarNiveles: boolean) {
  p.estados = [...(p.estados ?? [])];
  p.estadosDetalle = { ...(p.estadosDetalle ?? {}) };
  delete p.estadosDetalle._clima;
  const a = p.estadosDetalle._agot;
  if (quitarNiveles && a) { p.agotamiento = Math.max(0, (p.agotamiento ?? 0) - (a.calor ?? 0) - (a.frio ?? 0)); delete p.estadosDetalle._agot; }
}

// ---------------------------------------------------------------- Calendario
export interface Fecha { semana: number; dia: number; mes: number; anio: number; texto?: string }
export const SEMANA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const DIAS_MES = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** Suma días (sin años bisiestos). */
export function sumarDias(f: Fecha, n: number): Fecha {
  let { dia, mes, anio } = f;
  const semana = (((f.semana + n) % 7) + 7) % 7;
  dia += n;
  while (dia > DIAS_MES[mes]) { dia -= DIAS_MES[mes]; mes++; if (mes > 11) { mes = 0; anio++; } }
  while (dia < 1) { mes--; if (mes < 0) { mes = 11; anio--; } dia += DIAS_MES[mes]; }
  return { ...f, semana, dia, mes, anio };
}
const ordinal = (f: Fecha) => f.anio * 365 + DIAS_MES.slice(0, f.mes).reduce((a, b) => a + b, 0) + f.dia;
export const diasEntre = (a: Fecha, b: Fecha) => ordinal(b) - ordinal(a);
export const estacion = (mes: number) => (mes === 11 || mes <= 1 ? 'invierno' : mes <= 4 ? 'primavera' : mes <= 7 ? 'verano' : 'otoño');
export const textoFecha = (f: Fecha) => `${SEMANA[f.semana]}, ${f.dia} de ${MESES[f.mes]} del año ${f.anio}${f.texto ? ` ${f.texto}` : ''}`;
