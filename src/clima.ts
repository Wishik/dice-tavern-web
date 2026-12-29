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

/**
 * Pasos de abrigo de más o de menos según la ropa (Катя 29-dic): la adecuada 0, la templada 1, la del clima contrario 2, sin ropa 3.
 * En clima Normal: la templada 0; la de cálido hace sentir frío y la de frío hace sentir calor (1 paso); sin ropa, frío (2 pasos).
 */
export function pasosRopa(ropa: ReturnType<typeof climaRopa>, clima: string | undefined): { pasos: number; frio: boolean } {
  if (esNormal(clima)) {
    if (ropa === 'templado') return { pasos: 0, frio: false };
    if (ropa === 'calido') return { pasos: 1, frio: true };
    if (ropa === 'frio') return { pasos: 1, frio: false };
    return { pasos: 2, frio: true };
  }
  const frio = clima === 'frio' || clima === 'frioExtremo';
  const pasos = ropa === (frio ? 'frio' : 'calido') ? 0 : ropa === 'templado' ? 1 : ropa ? 2 : 3;
  return { pasos, frio };
}
/** CD extra por cada paso de ropa equivocada. */
export const CD_POR_PASO = 2;

/** TS de CON de clima al terminar un descanso: CD 10 (12 en los extremos) + 2 por paso de ropa equivocada + 1 por cada fallo. null si no la hace. */
export function avisoClima(p: Personaje, clima: string | undefined): Omit<AvisoTS, 'id'> | null {
  const ropa = climaRopa(p);
  const { pasos, frio } = pasosRopa(ropa, clima);
  const extremo = clima === 'calidoExtremo' || clima === 'frioExtremo';
  // Катя 29-dic: siempre hay TS si el clima no es Normal, aunque la ropa sea la adecuada (entonces con la CD base). En Normal, solo con la ropa equivocada.
  if (!pasos && esNormal(clima)) return null;
  const est = p.estados ?? [];
  if (clima === 'frio' && est.includes('fuegoEnano')) return null;
  const cd = (extremo ? 12 : 10) + pasos * CD_POR_PASO + (p.estadosDetalle?._clima?.contador ?? 0);
  const ventaja = frio ? [est.includes('fuegoEnano') && 'Fuego enano', est.includes('templado') && 'Templado'].filter(Boolean) : [];
  const quien = p.nombre || 'Personaje';
  const porRopa = !pasos ? '' : esNormal(clima) ? ` (clima Normal, pero ${ropa ? `con ropa de clima ${ropa === 'calido' ? 'cálido' : 'frío'}` : 'sin ropa'} lo siente como ${frio ? 'frío' : 'calor'}: +${pasos * CD_POR_PASO})` : ` (${ropa ? `ropa de clima ${ropa === 'templado' ? 'templado' : ropa === 'calido' ? 'cálido' : 'frío'}` : 'sin ropa'}: +${pasos * CD_POR_PASO})`;
  return {
    tipo: 'clima', clima: frio ? 'frio' : 'calor', cd,
    texto: `${quien}: TS de CON CD ${cd} contra el ${frio ? 'frío' : 'calor'}${porRopa}${ventaja.length ? `, con ventaja (${ventaja.join(', ')})` : ''}.`,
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
