import type { Calidad, Item, Personaje } from './types';
import { cadaItem } from './canalizadores';
import { defensasPersonaje } from './defensas';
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

// ------------------------------------------------- Sistema de clima (Катя 30-dic): sustituye todo lo anterior
export type TipoClima = 'frio' | 'normal' | 'calor';
export const tipoClima = (c?: string): TipoClima => (c === 'frio' || c === 'frioExtremo' ? 'frio' : c === 'calido' || c === 'calidoExtremo' ? 'calor' : 'normal');
export const esExtremo = (c?: string) => c === 'frioExtremo' || c === 'calidoExtremo';
export const VALOR_CLIMA: Record<string, number> = { frioExtremo: -4, frio: -2, normal: 0, calido: 2, calidoExtremo: 4 };
export type ClimaObjeto = 'frio' | 'templado' | 'calido';
export interface TiendaCamp { clima: ClimaObjeto; calidad: Calidad }
/** Lo que el DM marca a cada jugador en el Campamento (o en «TS de clima ahora»). */
export interface CampPj { manta?: boolean; mojarse?: boolean; petate?: ClimaObjeto | null; tienda?: TiendaCamp | null }
export interface GrupoCamp { hoguera?: boolean; sombra?: boolean; refugio?: 'ninguno' | 'parcial' | 'completo' }
export interface Campamento { descanso?: string; fijo?: boolean; grupo: GrupoCamp; pj: Record<string, CampPj> }
export type Momento = 'corto' | 'largo' | 'ahora';
export const NOMBRE_CALIDAD: Record<Calidad, string> = { tosca: 'Tosca', corriente: 'Corriente', buena: 'Buena', excelente: 'Excelente', obra: 'Obra maestra' };
const climaObjeto = (it: Item): ClimaObjeto => { const t = `${it.nombre} ${it.detalles?.Clima ?? ''}`.toLowerCase(); return /c[aá]lido/.test(t) ? 'calido' : /fr[ií]o/.test(t) ? 'frio' : 'templado'; };
const esPetate = (it: Item) => /^petate|saco de dormir/i.test(it.subtipo || it.nombre);
const esTienda = (it: Item) => /^tienda/i.test(it.subtipo || it.nombre);
const esManta = (it: Item) => /^manta/i.test(it.subtipo || it.nombre);

/** Lo que lleva en el inventario (manta, petates y tiendas con su clima y calidad). */
export function inventarioCampamento(p: Personaje) {
  const r = { manta: false, petates: [] as ClimaObjeto[], tiendas: [] as TiendaCamp[] };
  cadaItem(p, (it) => {
    if (esManta(it)) r.manta = true;
    else if (esPetate(it)) r.petates.push(climaObjeto(it));
    else if (esTienda(it)) r.tiendas.push({ clima: climaObjeto(it), calidad: (it.calidad as Calidad) || 'corriente' });
  });
  return r;
}
/** Lo marcado por defecto: lo que lleva. El petate y la tienda, los de su clima si los tiene. */
export function campDefecto(p: Personaje, clima: string | undefined, momento: Momento): CampPj {
  const inv = inventarioCampamento(p);
  const suyo = ({ frio: 'frio', calor: 'calido', normal: 'templado' } as const)[tipoClima(clima)];
  const largo = momento === 'largo';
  return {
    manta: inv.manta, mojarse: false,
    petate: largo ? (inv.petates.find((x) => x === suyo) ?? inv.petates[0] ?? null) : null,
    tienda: largo ? (inv.tiendas.find((x) => x.clima === suyo) ?? inv.tiendas[0] ?? null) : null,
  };
}
/** Lo marcado que no está en su inventario sale como «(externo)». */
export function externos(p: Personaje, c: CampPj): { manta: boolean; petate: boolean; tienda: boolean } {
  const inv = inventarioCampamento(p);
  return {
    manta: !!c.manta && !inv.manta,
    petate: !!c.petate && !inv.petates.includes(c.petate),
    tienda: !!c.tienda && !inv.tiendas.some((t) => t.clima === c.tienda!.clima && t.calidad === c.tienda!.calidad),
  };
}

/** Resistencias e inmunidades al frío y al fuego (rasgos, añadidas a mano, Fuego enano) y lo que el DM marca como adaptación. */
export function defensasClima(p: Personaje, adaptado: TipoClima[] = []) {
  const d = defensasPersonaje(p);
  const hay = (tipo: string, re: RegExp) => d.some((x) => x.tipo === tipo && re.test(x.que));
  return {
    resFrio: hay('resistencia', /fr[ií]o/i) || adaptado.includes('frio'), resCalor: hay('resistencia', /^fuego/i) || adaptado.includes('calor'),
    inmFrio: hay('inmunidad', /fr[ií]o/i), inmCalor: hay('inmunidad', /^fuego/i),
  };
}

export interface CalculoClima {
  /** false: no hace la TS y cuenta como «No tira» (refugio completo, tienda de Obra maestra de su clima, inmunidad). */
  tira: boolean; motivo?: string;
  valor: number; distancia: number; tipo: 'frio' | 'calor';
  cd: number; base: number; acumulado: number; recargo: number;
  ventaja: string[]; desventaja: string[]; modo: 'normal' | 'ventaja' | 'desventaja';
  /** De dónde sale el valor («Frío −2», «Ropa de clima frío +2»…). */
  partes: string[];
}
const firmado = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** Ajustes de clima guardados en estadosDetalle._clima: contador = TS superadas acumuladas; nota = tipo de clima de la última TS; pg = TS hechas desde el último descanso largo. */
export const estadoClima = (p: Personaje) => { const c = p.estadosDetalle?._clima; return { acumulado: c?.contador ?? 0, ultimo: (c?.nota as TipoClima | undefined) ?? null, previas: c?.pg ?? 0 }; };

/**
 * Valor de clima, CD y ventaja o desventaja de un personaje (Катя 30-dic). null si no le toca tirar (clima Normal a menos de 2 de 0).
 * corto: manta y mojarse; largo: también petate y tienda; ahora (botón «TS de clima ahora»): como el corto.
 */
export function calcularClima(p: Personaje, clima: string | undefined, momento: Momento, camp: CampPj = {}, grupo: GrupoCamp = {}, adaptado: TipoClima[] = []): CalculoClima | null {
  const tc = tipoClima(clima), largo = momento === 'largo';
  const partes: string[] = [];
  let v = VALOR_CLIMA[clima ?? 'normal'] ?? 0;
  partes.push(`${CLIMAS.find((x) => x.id === (clima ?? 'normal'))?.es ?? 'Normal'} ${firmado(v)}`);
  const sumar = (n: number, t: string) => { if (!n) return; v += n; partes.push(`${t} ${firmado(n)}`); };
  const ropa = climaRopa(p);
  if (ropa === 'calido') sumar(-1, 'Ropa de clima cálido');
  else if (ropa === 'frio') sumar(2, 'Ropa de clima frío');
  else if (!ropa) sumar(tc === 'calor' ? 1 : -2, tc === 'calor' ? 'Sin ropa (el sol)' : 'Sin ropa');
  if (camp.manta) sumar(1, 'Manta');
  if (largo && camp.petate === 'frio') sumar(2, 'Petate de clima frío');
  if (largo && camp.petate === 'templado' && tc === 'frio') sumar(1, 'Petate de clima templado');
  if (largo && camp.petate === 'calido' && tc === 'calor') sumar(-1, 'Petate de clima cálido');
  const t = largo ? camp.tienda : null;
  if (t) {
    const n = t.clima === 'frio' ? (t.calidad === 'tosca' ? 1 : 2) : t.clima === 'calido' ? (t.calidad === 'tosca' ? -1 : -2) : tc === 'frio' ? 1 : tc === 'calor' ? -1 : 0;
    sumar(n, `Tienda de clima ${t.clima === 'calido' ? 'cálido' : t.clima === 'frio' ? 'frío' : 'templado'} (${NOMBRE_CALIDAD[t.calidad]})`);
  }
  // El entorno solo cuenta si acerca a 0 (y no lo pasa).
  const acercar = (n: number, txt: string) => { if (!v || Math.sign(n) === Math.sign(v)) return; sumar(Math.sign(n) * Math.min(Math.abs(n), Math.abs(v)), txt); };
  if (grupo.hoguera) acercar(2, 'Hoguera');
  if (grupo.sombra) acercar(-1, 'Sombra');
  if (camp.mojarse) acercar(-1, 'Mojarse');
  if (grupo.refugio === 'parcial') acercar(-Math.sign(v) * 2, 'Refugio parcial');
  const tipo: 'frio' | 'calor' = v < 0 ? 'frio' : v > 0 ? 'calor' : tc === 'calor' ? 'calor' : 'frio';
  const def = defensasClima(p, adaptado);
  if (clima === 'frioExtremo' && def.resFrio) acercar(2, 'Resistencia al frío');
  if (clima === 'calidoExtremo' && def.resCalor) acercar(-2, 'Resistencia al fuego');
  const distancia = Math.abs(v);
  if (tc === 'normal' && distancia < 2) return null;
  const est = estadoClima(p);
  const acumulado = est.ultimo && est.ultimo !== tc ? 0 : est.acumulado;
  const recargo = largo ? (est.previas >= 2 ? 0 : est.previas === 1 ? 2 : 4) : 0;
  const base = 10 + Math.min(6, distancia);
  const cd = base + acumulado + recargo;
  const deSuClima = !!t && (({ frio: 'frio', calido: 'calor', templado: 'normal' } as const)[t.clima] === tc);
  const r: CalculoClima = { tira: true, valor: v, distancia, tipo, cd, base, acumulado, recargo, ventaja: [], desventaja: [], modo: 'normal', partes };
  const noTira = (m: string) => ({ ...r, tira: false, motivo: m });
  if (grupo.refugio === 'completo') return noTira('refugio completo');
  if (deSuClima && t!.calidad === 'obra') return noTira('tienda de Obra maestra de su clima');
  if ((tipo === 'frio' && def.inmFrio) || (tipo === 'calor' && def.inmCalor)) return noTira(tipo === 'frio' ? 'inmune al frío' : 'inmune al fuego');
  const res = tipo === 'frio' ? def.resFrio : def.resCalor;
  if (v === 0) r.ventaja.push('bien protegido: valor 0');
  if (deSuClima && (t!.calidad === 'buena' || t!.calidad === 'excelente')) r.ventaja.push(`tienda ${NOMBRE_CALIDAD[t!.calidad]} de su clima`);
  if (tipo === 'frio' && (p.estados ?? []).includes('templado')) r.ventaja.push('Templado');
  if (res && (clima === 'frio' || clima === 'calido')) r.ventaja.push(tipo === 'frio' ? 'resistencia al frío' : 'resistencia al fuego');
  const equivocada = tc === 'frio' ? ropa === 'calido' || !ropa : ropa === 'frio' || !ropa;
  if (equivocada && !res) r.desventaja.push(ropa ? `ropa de clima ${ropa === 'calido' ? 'cálido' : 'frío'}` : 'sin ropa');
  r.modo = r.ventaja.length && !r.desventaja.length ? 'ventaja' : r.desventaja.length && !r.ventaja.length ? 'desventaja' : 'normal';
  return r;
}

/** Una línea para el DM: «Thorin −3 · CD 13 con desventaja (ropa de clima cálido)». */
export function textoClima(nombre: string, r: CalculoClima | null): string {
  if (!r) return `${nombre}: no le toca tirar`;
  if (!r.tira) return `${nombre} ${firmado(r.valor)} · no tira (${r.motivo})`;
  const modo = r.modo === 'ventaja' ? ` con ventaja (${r.ventaja.join(', ')})` : r.modo === 'desventaja' ? ` con desventaja (${r.desventaja.join(', ')})` : r.ventaja.length ? ` (ventaja por ${r.ventaja.join(', ')} y desventaja por ${r.desventaja.join(', ')}: se anulan)` : '';
  const extra = [r.acumulado && `+${r.acumulado} por TS superadas`, r.recargo && `+${r.recargo} del descanso largo`].filter(Boolean).join(', ');
  return `${nombre} ${firmado(r.valor)} · TS de CON CD ${r.cd} contra el ${r.tipo === 'frio' ? 'frío' : 'calor'}${modo}${extra ? ` [CD ${r.base}, ${extra}]` : ''}`;
}

/** Apunta una TS de clima hecha (para el recargo del largo y el cambio de tipo de clima). */
function apuntarTS(p: Personaje, clima: string | undefined, momento: Momento) {
  const e = estadoClima(p), tc = tipoClima(clima);
  p.estadosDetalle = { ...(p.estadosDetalle ?? {}), _clima: { contador: e.ultimo && e.ultimo !== tc ? 0 : e.acumulado, nota: tc, pg: momento === 'largo' ? 0 : e.previas + 1 } };
}
/** «No tira» (o un caso sin TS): cuenta como superada, el acumulado vuelve a 0 y se quitan sus niveles de Agotamiento de ese clima. */
export function noTiraClima(p: Personaje, tipo: 'frio' | 'calor') {
  const c = p.estadosDetalle?._clima ?? {};
  p.estadosDetalle = { ...(p.estadosDetalle ?? {}), _clima: { ...c, contador: 0 } };
  const a = p.estadosDetalle._agot;
  const n = a?.[tipo] ?? 0;
  if (n) { p.agotamiento = Math.max(0, (p.agotamiento ?? 0) - n); p.estadosDetalle._agot = { ...a, [tipo]: 0 }; }
}
/**
 * Pide al DM la TS de clima (al final de un descanso o con «TS de clima ahora»). Los casos sin TS se aplican ya como «No tira».
 * En el largo sin TS (Normal) solo se reinicia la cuenta de TS previas. Devuelve el cálculo.
 */
export function pedirTSClima(p: Personaje, clima: string | undefined, momento: Momento, camp?: CampPj, grupo?: GrupoCamp, adaptado?: TipoClima[]): CalculoClima | null {
  const r = calcularClima(p, clima, momento, camp, grupo, adaptado);
  if (!r) { if (momento === 'largo') { const c = p.estadosDetalle?._clima; if (c) p.estadosDetalle = { ...(p.estadosDetalle ?? {}), _clima: { ...c, pg: 0 } }; } return null; }
  apuntarTS(p, clima, momento);
  if (!r.tira) { noTiraClima(p, r.tipo); return r; }
  pedirTS(p, { tipo: 'clima', clima: r.tipo, cd: r.cd, modo: r.modo, texto: textoClima(p.nombre || 'Personaje', r) });
  return r;
}
/** Tienda Excelente (u Obra maestra) de su clima: 1 dado de golpe más al terminar el descanso largo dentro. */
export function dgTienda(clima: string | undefined, camp?: CampPj): number {
  const t = camp?.tienda;
  if (!t || (t.calidad !== 'excelente' && t.calidad !== 'obra')) return 0;
  return ({ frio: 'frio', calido: 'calor', templado: 'normal' } as const)[t.clima] === tipoClima(clima) ? 1 : 0;
}

/** Vuelta a Normal: si el DM quiere, se quitan los niveles de Agotamiento (calor/frío). */
export function climaNormal(p: Personaje, quitarNiveles: boolean) {
  p.estados = [...(p.estados ?? [])];
  p.estadosDetalle = { ...(p.estadosDetalle ?? {}) };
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
