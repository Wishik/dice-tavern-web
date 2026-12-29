import { competenteConArma } from './competencias';
import { ajustarMulticlase, asignarNivel, clasesDe, conSubclase, nivelEn, nivelTotal } from './multiclase';
import type { Atributo, Item, Moneda, Personaje, RanuraEquipo } from './types';
import { calcularCarga, esApilable, huecosCinturon, huecosCinturonCalidad, huecosSuelto, porHuecoSuelto, UMBRALES_FUE, type Carga } from './huecos';
import { ventajaIniciativa, ventajasRasgos, bonoAtaqueArma, bonoAtaqueConjuro, bonoCdConjuro, bonoFuerzaCarga, bonoHabilidad, bonoPrueba, bonoSalvacion, bonosCA, bonosActivos, lineasBonos, aplicaFiltro, type InfoConjuro } from './bonos';
import { NOMBRE_ATRIBUTO } from './types';
import { avisosEstados, estadosEfectivos } from './estadosBase';
import { bonoPropioArma, bonosEquipoEn, compObjetoHab, compObjetoSalv, periciaObjetoHab, clavesArma, extraMaximo, sumaArmas, sumaEquipo } from './bonosObjetos';
import { L, T, RU_NOMBRE_ATRIBUTO } from './i18n';
import { tr } from './ru';
import { aumentosDotes } from './mejoras';
import { llenarContenedores, migrarMunicionArmas, recogerSueltas } from './municion';


/** Valor de una característica con los efectos temporales del máster (entre 1 y 30). */
export function car(p: Personaje, a: Atributo): number {
  const extra = (p.efectosCar ?? []).filter((e) => !e.hab && e.atributo === a).reduce((s, e) => s + e.valor, 0)
    + (p.bonosExtra ?? []).filter((b) => b.donde === a).reduce((s, b) => s + (b.valor || 0), 0)
    + sumaEquipo(p, a) + aumentoClase(p, a).reduce((s, x) => s + x.valor, 0) + aumentosDotes(p, a).reduce((s, x) => s + x.valor, 0) + bonoRazaEn(p, a);
  return extra ? Math.max(1, Math.min(30, p.caracteristicas[a] + extra)) : p.caracteristicas[a];
}
/** Valor «de por vida»: base + raza + dotes + rasgos de clase. Lo que no entra (bonus a mano, efectos del máster, objetos) es temporal y sale en verde/rojo. */
export function carPermanente(p: Personaje, a: Atributo): number {
  const extra = aumentoClase(p, a).reduce((s, x) => s + x.valor, 0) + aumentosDotes(p, a).reduce((s, x) => s + x.valor, 0) + bonoRazaEn(p, a);
  return extra ? Math.max(1, Math.min(30, p.caracteristicas[a] + extra)) : p.caracteristicas[a];
}
/** +2 / +1 de la raza (elegidos en el asistente). */
export const bonoRazaEn = (p: Personaje, a: Atributo) => (p.bonoRaza?.[0] === a ? 2 : 0) + (p.bonoRaza?.[1] === a ? 1 : 0);
/** Aumentos de nivel 20: Campeón primordial (bárbaro, FUE y CON +4) y Cuerpo y mente (monje, DES y SAB +4), hasta 25. */
export function aumentoClase(p: Personaje, a: Atributo): LineaDesglose[] {
  const r: [string, string, number, Atributo[]][] = [['Bárbaro', 'Campeón primordial', 20, ['FUE', 'CON']], ['Monje', 'Cuerpo y mente', 20, ['DES', 'SAB']]];
  const out: LineaDesglose[] = [];
  for (const [clase, rasgo, nv, atrs] of r) {
    if (!atrs.includes(a) || nivelEn(p, clase) < nv) continue;
    const v = Math.max(0, Math.min(4, 25 - (p.caracteristicas[a] ?? 10)));
    if (v) out.push({ texto: rasgo, valor: v });
  }
  return out;
}
/** Una línea del desglose: de dónde sale cada número. `id` = bonus puesto a mano (se puede cambiar o quitar). */
export interface LineaDesglose { texto: string; valor: number; id?: string; nota?: string; base?: boolean }
/** Desglose de una característica: base, bonus a mano y efectos del máster. */
export function desgloseCar(p: Personaje, a: Atributo): LineaDesglose[] {
  return [
    { texto: L('Puntuación base', 'Базовое значение'), valor: p.caracteristicas[a], base: true },
    ...(p.bonosExtra ?? []).filter((b) => b.donde === a).map((b) => ({ texto: b.origen || L('Bonus', 'Бонус'), valor: b.valor, id: b.id })),
    ...(bonoRazaEn(p, a) ? [{ texto: L(`Raza (${p.raza})`, `Раса (${p.raza})`), valor: bonoRazaEn(p, a) }] : []),
    ...aumentosDotes(p, a),
    ...lineasEquipo(p, a),
    ...aumentoClase(p, a),
    ...(p.efectosCar ?? []).filter((e) => !e.hab && e.atributo === a).map((e) => ({ texto: L('Máster', 'Мастер'), valor: e.valor, nota: e.nota })),
  ];
}

export const modificador = (valor: number) => Math.floor((valor - 10) / 2);
export const conSigno = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
/** Bonificador con dados de objetos: 3 y ['1d4'] → «+3+1d4» (para tirar y mostrar); sin dados, el número. */
export const conDados = (n: number, dados: string[]): number | string => (dados.length ? compactarFormula(`${conSigno(n)}${dados.map((d) => (d.startsWith('-') ? d : `+${d.replace(/^\+/, '')}`)).join('')}`, true) : n);
/** Texto de unos bonus a mano: «+1 +2d4», o «+1d6» si no hay número. */
export const textoBonos = (n: number, dados: string[]) => { if (!dados.length) return conSigno(n); const f = String(conDados(n, dados)); return textoMod(n ? f : f.replace(/^[+-]0/, '')); };
/** Junta los dados iguales y los números: «1d4+3+1d6+1d4-1» → «2d4+1d6+2». Con `modPrimero`, el número va delante («+5+2d4»). Si no se entiende, la deja igual. */
export function compactarFormula(f: string, modPrimero = false): string {
  const r = parseFormula(f);
  if (!r) return f;
  const caras = new Map<number, number>();
  for (const d of r.dados) caras.set(d.caras, (caras.get(d.caras) ?? 0) + d.n);
  const partes = [...caras].filter(([, n]) => n).map(([c, n]) => `${n < 0 ? '-' : '+'}${Math.abs(n)}d${c}`);
  if (modPrimero) return `${conSigno(r.mod)}${partes.join('')}`;
  const txt = `${partes.join('')}${r.mod ? conSigno(r.mod) : ''}`.replace(/^\+/, '');
  return txt || '0';
}
export const textoMod = (m: number | string) => (typeof m === 'number' ? conSigno(m) : m.replace(/\+/g, ' +').replace(/-/g, ' -').trim());

/** Bonificador por competencia según nivel (1-4: +2, 5-8: +3, 9-12: +4, 13-16: +5, 17+: +6). */
export const bonoCompetencia = (nivel: number) => 2 + Math.floor((Math.max(1, Math.min(20, nivel)) - 1) / 4);

export interface DefHabilidad { id: string; nombre: string; atributo: Atributo; grupo: 'cognitivas' | 'fisicas' | 'sociales' }
export const HABILIDADES: DefHabilidad[] = [
  { id: 'arcano', nombre: 'C. Arcano', atributo: 'INT', grupo: 'cognitivas' },
  { id: 'historia', nombre: 'Historia', atributo: 'INT', grupo: 'cognitivas' },
  { id: 'investigacion', nombre: 'Investigación', atributo: 'INT', grupo: 'cognitivas' },
  { id: 'medicina', nombre: 'Medicina', atributo: 'SAB', grupo: 'cognitivas' },
  { id: 'naturaleza', nombre: 'Naturaleza', atributo: 'INT', grupo: 'cognitivas' },
  { id: 'religion', nombre: 'Religión', atributo: 'INT', grupo: 'cognitivas' },
  { id: 'supervivencia', nombre: 'Supervivencia', atributo: 'SAB', grupo: 'cognitivas' },
  { id: 'acrobacias', nombre: 'Acrobacias', atributo: 'DES', grupo: 'fisicas' },
  { id: 'atletismo', nombre: 'Atletismo', atributo: 'FUE', grupo: 'fisicas' },
  { id: 'juegoManos', nombre: 'Juego de manos', atributo: 'DES', grupo: 'fisicas' },
  { id: 'percepcion', nombre: 'Percepción', atributo: 'SAB', grupo: 'fisicas' },
  { id: 'sigilo', nombre: 'Sigilo', atributo: 'DES', grupo: 'fisicas' },
  { id: 'engano', nombre: 'Engaño', atributo: 'CAR', grupo: 'sociales' },
  { id: 'interpretacion', nombre: 'Interpretación', atributo: 'CAR', grupo: 'sociales' },
  { id: 'intimidacion', nombre: 'Intimidación', atributo: 'CAR', grupo: 'sociales' },
  { id: 'perspicacia', nombre: 'Perspicacia', atributo: 'SAB', grupo: 'sociales' },
  { id: 'persuasion', nombre: 'Persuasión', atributo: 'CAR', grupo: 'sociales' },
  { id: 'animales', nombre: 'T. con animales', atributo: 'SAB', grupo: 'sociales' },
];

/** Normaliza nombres de habilidad del manual ("Conocimiento arcano", "Trato con animales"...) a id. */
export function idHabilidad(nombre: string): string | undefined {
  const n = nombre.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  const mapa: Record<string, string> = {
    'conocimiento arcano': 'arcano', 'c. arcano': 'arcano', historia: 'historia', investigacion: 'investigacion',
    medicina: 'medicina', naturaleza: 'naturaleza', religion: 'religion', supervivencia: 'supervivencia',
    acrobacias: 'acrobacias', atletismo: 'atletismo', 'juego de manos': 'juegoManos', percepcion: 'percepcion',
    pespicacia: 'perspicacia', sigilo: 'sigilo', engano: 'engano', interpretacion: 'interpretacion', intimidacion: 'intimidacion',
    perspicacia: 'perspicacia', persuasion: 'persuasion', 'trato con animales': 'animales', 't. con animales': 'animales',
  };
  return mapa[n];
}

/** Bonus puestos a mano en un sitio (`hab:sigilo`, `salv:FUE`, `CA`, `FUE`...). */
/** Quita los bonus a mano «solo para una tirada» de esos sitios (después de tirar). */
/** Quita los bonus «solo una tirada» de esos sitios (en conjuros, solo los que valían para ese conjuro). */
export function gastarUnUso(p: Personaje, dondes: string[], info?: InfoConjuro) {
  const usa = (b: NonNullable<Personaje['bonosExtra']>[number]) => b.unUso && dondes.includes(b.donde) && (!info || aplicaFiltro(b.filtro, info));
  if (p.bonosExtra?.some(usa)) p.bonosExtra = p.bonosExtra.filter((b) => !usa(b));
}
export const bonosManoEn = (p: Personaje, donde: string) => (p.bonosExtra ?? []).filter((b) => b.donde === donde);
/** Color de lo temporal: verde si en total sube, rojo si baja, naranja si hay subidas y bajadas que se compensan. */
export function claseTemporal(vals: number[]): '' | 'con-bonus' | 'con-malus' | 'con-mixto' {
  const v = vals.filter((x) => x);
  const suma = v.reduce((s, x) => s + x, 0);
  if (suma > 0) return 'con-bonus';
  if (suma < 0) return 'con-malus';
  return v.some((x) => x > 0) && v.some((x) => x < 0) ? 'con-mixto' : '';
}
/** Valor medio con signo de un dado («1d4» → 2.5, «-1d6» → −3.5), para el color. */
export const mediaDado = (d: string) => { const m = d.match(/^([+-]?)(\d*)d(\d+)$/); return m ? (m[1] === '-' ? -1 : 1) * (parseInt(m[2] || '1', 10) * (parseInt(m[3], 10) + 1)) / 2 : 0; };
/** Valores temporales de una tirada o casilla: bonus a mano y objetos equipados. */
export const temporalesEn = (p: Personaje, donde: string, info?: InfoConjuro) => [...bonosManoEn(p, donde).filter((b) => !donde.startsWith('conj:') || aplicaFiltro(b.filtro, info)).map((b) => (b.valor || 0) + (b.dado ? mediaDado(b.dado) : 0)), ...bonosEquipoEn(p, donde).map((b) => b.valor), ...(donde.startsWith('hab:') ? (p.efectosCar ?? []).filter((e) => e.hab === donde.slice(4)).map((e) => e.valor) : [])];
/** Temporales de una característica: bonus a mano, objetos y efectos del máster. */
export const temporalesCar = (p: Personaje, a: Atributo) => [...temporalesEn(p, a), ...(p.efectosCar ?? []).filter((e) => !e.hab && e.atributo === a).map((e) => e.valor)];
/** Mejoras de los objetos equipados (no se editan aquí: se cambian en el objeto). */
const lineasEquipo = (p: Personaje, donde: string): LineaDesglose[] => bonosEquipoEn(p, donde).map((b) => ({ texto: `🎒 ${b.origen}`, valor: b.valor }));
const lineasMano = (p: Personaje, donde: string): LineaDesglose[] => [...lineasEquipo(p, donde), ...bonosManoEn(p, donde).map((b) => ({ texto: b.origen || L('Bonus', 'Бонус'), valor: b.valor || 0, id: b.id }))];
const nombreAtr = (a: Atributo) => T(RU_NOMBRE_ATRIBUTO, NOMBRE_ATRIBUTO[a]);

export function valorHabilidad(p: Personaje, id: string): number {
  return desgloseHabilidad(p, id).reduce((s, x) => s + x.valor, 0);
}
/** De dónde sale el número de una habilidad: modificador, competencia, pericia, rasgos y bonus a mano. */
export function desgloseHabilidad(p: Personaje, id: string): LineaDesglose[] {
  const def = HABILIDADES.find((h) => h.id === id)!;
  const h = p.habilidades[id] ?? { comp: false, pericia: false, bonus: 0 };
  const bc = bonoCompetencia(nivelTotal(p));
  const l: LineaDesglose[] = [{ texto: L(`Modificador de ${NOMBRE_ATRIBUTO[def.atributo]}`, `Модификатор: ${nombreAtr(def.atributo)}`), valor: modificador(car(p, def.atributo)) }];
  let comp = h.comp;
  for (const { origen, b } of bonosActivos(p)) {
    if (!b.competencia?.includes(id)) continue;
    if (h.comp && b.competenciaO2) l.push({ texto: origen, valor: 2 });
    else if (!comp) { comp = true; l.push({ texto: L(`Competencia (${origen})`, `Владение (${origen})`), valor: bc }); }
  }
  // Objetos equipados: competencia (o pericia, que también la da).
  const objComp = compObjetoHab(p, id), objPer = periciaObjetoHab(p, id);
  if (!comp && !h.comp && (objComp.length || objPer.length)) { comp = true; l.push({ texto: L(`Competencia (🎒 ${[...objComp, ...objPer][0]})`, `Владение (🎒 ${[...objComp, ...objPer][0]})`), valor: bc }); }
  if (h.comp) l.push({ texto: L('Competencia', 'Владение'), valor: bc });
  if (h.pericia) l.push({ texto: L('Pericia', 'Компетентность'), valor: bc });
  else if (objPer.length) l.push({ texto: L(`Pericia (🎒 ${objPer[0]})`, `Компетентность (🎒 ${objPer[0]})`), valor: bc });
  if (!comp && !h.comp && nivelEn(p, 'Bardo') >= 2) l.push({ texto: L('Aprendiz de muchos (½ competencia)', 'Мастер на все руки (½ владения)'), valor: Math.floor(bc / 2) });
  l.push(...lineasBonos(p, (b) => b.habilidad?.[id]), ...lineasBonos(p, (b) => b.prueba?.[def.atributo]));
  if (h.bonus) l.push({ texto: L('Ajuste', 'Поправка'), valor: h.bonus });
  l.push(...(p.efectosCar ?? []).filter((e) => e.hab === id).map((e) => ({ texto: L('Máster', 'Мастер'), valor: e.valor, nota: e.nota })));
  return [...l, ...lineasMano(p, `hab:${id}`)];
}
/** Prueba de característica: modificador + bonos de rasgos (p. ej. «Poderoso» +2 a FUE). */
export const valorPrueba = (p: Personaje, a: Atributo) => modificador(car(p, a)) + bonoPrueba(p, a);

export function valorSalvacion(p: Personaje, a: Atributo): number {
  return desgloseSalvacion(p, a).reduce((s, x) => s + x.valor, 0);
}
export function desgloseSalvacion(p: Personaje, a: Atributo): LineaDesglose[] {
  const s = p.salvaciones[a];
  const l: LineaDesglose[] = [{ texto: L(`Modificador de ${NOMBRE_ATRIBUTO[a]}`, `Модификатор: ${nombreAtr(a)}`), valor: modificador(car(p, a)) }];
  const auto = compSalvacionAuto(p, a);
  if (s.comp) l.push({ texto: L('Competencia', 'Владение'), valor: bonoCompetencia(nivelTotal(p)) });
  else if (auto) l.push({ texto: L(`Competencia (${auto})`, `Владение (${auto})`), valor: bonoCompetencia(nivelTotal(p)) });
  else { const o = compObjetoSalv(p, a); if (o.length) l.push({ texto: L(`Competencia (🎒 ${o[0]})`, `Владение (🎒 ${o[0]})`), valor: bonoCompetencia(nivelTotal(p)) }); }
  l.push(...lineasBonos(p, (b) => b.salvacion?.[a]));
  if (nivelEn(p, 'Paladín') >= 6) l.push({ texto: L('Aura de protección', 'Аура защиты'), valor: Math.max(1, modificador(car(p, 'CAR'))) });
  if (s.bonus) l.push({ texto: L('Ajuste', 'Поправка'), valor: s.bonus });
  return [...l, ...lineasMano(p, `salv:${a}`)];
}

/** Competencia en salvaciones que dan rasgos de clase (Mente escurridiza: SAB y CAR). */
export function compSalvacionAuto(p: Personaje, a: Atributo): string | null {
  if (nivelEn(p, 'Pícaro') >= 15 && (a === 'SAB' || a === 'CAR')) return L('Mente escurridiza', 'Скользкий разум');
  if (a === 'SAB' && conSubclase(p, 'Explorador', 'Acechador en la penumbra', 7)) return L('Mente de hierro', 'Железный разум');
  if (conSubclase(p, 'Explorador', 'Acechador en la penumbra', 7) && p.salvaciones.SAB.comp && p.elecciones?.['Explorador:sub:menteHierro']?.[0] === a) return L('Mente de hierro', 'Железный разум');
  return null;
}
export const tieneDote = (p: Personaje, n: string) => p.dotes.some((d) => d.nombre === n);
export const iniciativa = (p: Personaje) => valorPrueba(p, 'DES') + (p.bonusIniciativa || 0) + sumaEquipo(p, 'iniciativa') + (tieneDote(p, 'Alerta') ? bonoCompetencia(nivelTotal(p)) : 0);
/** Avisos al tirar iniciativa (los de una prueba de Destreza + ventaja de Instinto salvaje). */
export const avisosIniciativa = (p: Personaje) => [...avisosTirada(p, 'prueba', 'DES', undefined, true), ...ventajaIniciativa(p).map((o) => L(`Ventaja por ${o}.`, `Преимущество: ${o}.`))];
/** PG máximos extra que dan dotes y rasgos (Duro: el +1 por nivel pasa a +2, o sea +1 más por nivel; Don de la fortaleza; Resistencia dracónica). */
export function pgExtra(p: Personaje): { texto: string; valor: number }[] {
  const out: { texto: string; valor: number }[] = [];
  if (tieneDote(p, 'Duro')) out.push({ texto: 'Duro', valor: nivelTotal(p) });
  if (tieneDote(p, 'Don de la fortaleza')) out.push({ texto: 'Don de la fortaleza', valor: 40 });
  const hech = clasesDe(p).find((c) => c.clase === 'Hechicero');
  if (hech && hech.nivel >= 3 && /drac[oó]nica/i.test(hech.subclase)) out.push({ texto: 'Resistencia dracónica', valor: hech.nivel });
  // Objetos equipados: número o % del máximo base (sin lo que ya suman dotes y objetos).
  const base = Math.max(0, (p.pg?.max ?? 0) - (p.pgExtra ?? 0));
  out.push(...extraMaximo(p, 'pgMax', base).map((x) => ({ texto: `🎒 ${x.texto}`, valor: x.valor })));
  return out;
}
export const percepcionPasiva = (p: Personaje) => 10 + valorHabilidad(p, 'percepcion') + (p.bonusPercepcionPasiva || 0);

export function cdConjuros(p: Personaje): number | null {
  const a = caracteristicaConjuros(p); if (!a) return null;
  return 8 + bonoCompetencia(nivelTotal(p)) + modificador(car(p, a)) + bonoCdConjuro(p);
}
export function ataqueConjuros(p: Personaje): number | null {
  const a = caracteristicaConjuros(p); if (!a) return null;
  return bonoCompetencia(nivelTotal(p)) + modificador(car(p, a)) + bonoAtaqueConjuro(p);
}

// ---------------------------------------------------------------- Inventario (sistema de carga por huecos, src/huecos.ts)
/** Antiguo: ahora los huecos los da la mochila puesta. */
export const MOCHILA_BASE = 7;
export const UMBRALES_FUERZA = UMBRALES_FUE;
export const espaciosPorFuerza = (fue: number) => UMBRALES_FUE.filter((u) => fue >= u).length;

/** Cuántas unidades idénticas van juntas en un hueco suelto de la mochila (munición y diminutos 50, pequeños 2, el resto 1). */
export const maxPila = (it: Item): number => it.bolsa ? 1 : porHuecoSuelto(it);
/** Máximo de unidades juntas según dónde esté: en la mochila la pila; en el cinturón y en el equipo, 1 (nada se apila suelto). */
export const maxEn = (it: Item, zona: 'mochila' | 'cinturon' | 'equipo') => zona === 'mochila' ? maxPila(it) : 1;
/** Huecos que ocupa una pila suelta en la mochila. */
export const espaciosItem = (it: Item) => huecosSuelto(it);
/** Mismo objeto (para apilar): todo igual salvo id y cantidad. */
/** JSON con las claves ordenadas y sin valores vacíos: lo guardado en la nube vuelve con las claves en otro orden (jsonb). */
export const jsonEstable = (v: unknown, sinIds = false): string => {
  if (Array.isArray(v)) return `[${v.map((x) => jsonEstable(x, sinIds)).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v as object).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined && !(sinIds && k === 'id')).map((k) => `${JSON.stringify(k)}:${jsonEstable((v as Record<string, unknown>)[k], sinIds)}`).join(',')}}`;
  return JSON.stringify(v ?? null);
};
/** Lo que hace iguales dos objetos para apilarlos (sin id, cantidad ni marcas de quién lo tenía). */
/** Los ids de dentro (el líquido de un vial, p. ej.) no cuentan: dos viales de poción de curación son iguales. */
export const firmaObjeto = (it: Item) => jsonEstable({ ...it, cantidad: 0, propio: undefined, tiradoPor: undefined, robadoA: undefined, nombre: it.nombre.trim().toLowerCase() }, true);
/** Contenedor vacío (bolsa, saco…): los iguales se apilan; al meter algo dentro se separa uno. */
const contenedorVacio = (it: Item) => it.tipo === 'contenedor' && !it.contenido?.length && !it.liquido && !it.atado && !it.bolsillos;
const firmaPila = (it: Item) => it.tipo === 'municion' ? `municion:${it.nombre.trim().toLowerCase()}` : firmaObjeto(it);
const pilasCon = (lista: Item[], it: Item) => { const f = firmaPila(it); return lista.filter((y) => !y.bolsa && firmaPila(y) === f); };
/** Huecos nuevos que ocuparía en la mochila (primero rellena las pilas que ya tienes de ese objeto). */
export function espaciosNuevosMochila(p: Personaje, it: Item): number {
  if (it.bolsa || !esApilable(it) || it.envase || (['contenedor', 'contenedorMunicion', 'mochila'].includes(it.tipo) && !contenedorVacio(it))) return huecosSuelto(it);
  const max = maxPila(it);
  const hueco = pilasCon(p.mochila, it).reduce((s, y) => s + Math.max(0, max - y.cantidad), 0);
  const resto = Math.max(0, (it.cantidad || 1) - hueco);
  return Math.ceil(resto / max);
}
/** Mete en la mochila: completa sus pilas y, con lo que sobra, hace pilas nuevas (de como mucho la cantidad máxima). */
/** Junta en la lista las pilas iguales que se quedaron separadas (datos guardados antes del arreglo). */
export function compactarPilas(lista: Item[]): Item[] {
  const out: Item[] = [];
  for (const it of lista) {
    if (it.bolsa || it.tipo === 'municion' || it.envase || !esApilable(it) || (['contenedor', 'contenedorMunicion', 'mochila'].includes(it.tipo) && !contenedorVacio(it))) { out.push(it); continue; }
    const max = maxPila(it); let resto = it.cantidad || 1;
    for (const y of pilasCon(out, it)) { const n = Math.min(resto, Math.max(0, max - y.cantidad)); y.cantidad += n; resto -= n; if (!resto) break; }
    if (resto) out.push({ ...it, cantidad: resto });
  }
  return out;
}
export function meterEnMochila(p: Personaje, it: Item, excluir?: string) {
  if (it.bolsa) { p.mochila.push(it); return; }
  // Un contenedor de munición recoge la munición suelta que le sirva.
  if (it.tipo === 'contenedorMunicion') { p.mochila.push(it); recogerSueltas(p.mochila, it); return; }
  // Lo que no se apila (o va en su envase) entra entero, tal cual.
  if (!esApilable(it) || it.envase || (['contenedor', 'mochila'].includes(it.tipo) && !contenedorVacio(it))) {
    if (!esApilable(it) && !['contenedor', 'mochila'].includes(it.tipo) && (it.cantidad || 1) > 1) { for (let k = 0; k < it.cantidad; k++) p.mochila.push({ ...structuredClone(it), id: k ? uid() : it.id, cantidad: 1 }); return; }
    p.mochila.push(it); return;
  }
  const max = maxPila(it);
  // La munición llena primero los contenedores (aljabas…) que haya en la mochila.
  let resto = it.tipo === 'municion' ? llenarContenedores(p.mochila, it, it.cantidad, excluir) : it.cantidad || 1;
  if (!resto) return;
  for (const y of pilasCon(p.mochila, it)) { const n = Math.min(resto, Math.max(0, max - y.cantidad)); y.cantidad += n; resto -= n; if (!resto) return; }
  let primera = true;
  while (resto > 0) { const n = Math.min(max, resto); p.mochila.push({ ...structuredClone(it), id: primera ? it.id : uid(), cantidad: n }); primera = false; resto -= n; }
}
/** Personajes guardados antes: en la mochila se parten las pilas que pasan del máximo; fuera de ella no se apila (lo que sobra va a la mochila). */
export function repartirPilas(p: Personaje) {
  migrarMunicionArmas(p, meterEnMochila);
  // La munición antes tenía «máx. 20 por espacio» fijo: ahora se apila hasta 100 en la mochila.
  for (const it of [...p.mochila, ...p.cinturon.items]) if (it.tipo === 'municion' && it.maxPorEspacio === 20) delete it.maxPorEspacio;
  const mochila = p.mochila; p.mochila = [];
  for (const it of mochila) meterEnMochila(p, it);
  for (const it of p.cinturon.items) { const m = maxEn(it, 'cinturon'); if (!it.bolsa && it.cantidad > m) { meterEnMochila(p, { ...it, id: uid(), cantidad: it.cantidad - m }); it.cantidad = m; } }
  for (const r of Object.keys(p.equipo) as (keyof Personaje['equipo'])[]) { const it = p.equipo[r]; if (it && !it.bolsa && it.cantidad > 1) { meterEnMochila(p, { ...it, id: uid(), cantidad: it.cantidad - 1 }); it.cantidad = 1; } }
}

export const espaciosUsados = (items: Item[]) => items.reduce((s, it) => s + espaciosItem(it), 0);
export const espaciosCinturon = (items: Item[]) => items.reduce((s, it) => s + huecosCinturon(it), 0);

export interface EstadoCarga extends Carga {
  /** Huecos sin penalización (hasta dónde llega Ligero). */
  libres: number;
  exceso: number;
  /** Pies de velocidad (negativo o 0). */
  penalizacion: number;
  efecto: string;
}
/** FUE para cargar (con sus bonos, p. ej. Constitución poderosa). */
export const fuerzaCarga = (p: Personaje) => car(p, 'FUE') + bonoFuerzaCarga(p);
export function estadoCarga(p: Personaje): EstadoCarga {
  const c = calcularCarga(p.equipo?.mochila ?? null, p.mochila, fuerzaCarga(p));
  const efectos: string[] = [];
  if (c.nivelEfectos >= 1 && c.tipo !== 'contrabandista') efectos.push(L('desventaja en Sigilo', 'помеха на Скрытность'));
  if (c.nivelEfectos >= 2) efectos.push(L('desventaja en pruebas y TS de Destreza', 'помеха на проверки и спасброски Ловкости'));
  if (c.nivelEfectos >= 3) efectos.push(L('no puedes Correr; máximo +2 de Destreza a la CA', 'нельзя Бежать; к КД не больше +2 Ловкости'));
  if (c.nivelEfectos >= 4) efectos.push(L('desventaja en todas las tiradas de Fuerza y Destreza; sin Destreza a la CA; en viaje, TS de CON CD 10 por hora o 1 nivel de Agotamiento', 'помеха на все броски Силы и Ловкости; без Ловкости в КД; в пути спасбросок ТЕЛ СЛ 10 каждый час или 1 уровень истощения'));
  const acorazada = !!p.equipo?.ropa?.acorazada;
  if (acorazada) efectos.push(L('ropa acorazada: −5 pies', 'бронированная одежда: −5 фт'));
  const e = efectos.join('; ');
  return { ...c, libres: c.limites[0], exceso: Math.max(0, c.usados - c.limites[0]), penalizacion: c.velocidad - (acorazada ? 5 : 0), efecto: e ? e.charAt(0).toUpperCase() + e.slice(1) + '.' : '' };
}

/** Huecos del cinturón: los de la calidad del cinturón que llevas (sin cinturón, ninguno). */
export const capacidadCinturon = (p: Personaje) => { const c = p.equipo?.cinto; return c ? huecosCinturonCalidad(c.calidad) : 0; };
/**
 * Si el cinturón ya no da para lo que llevas en él (te pones uno peor o lo pierdes),
 * lo que sobra (lo último) pasa a la mochila si cabe y, si no, al suelo. Devuelve qué movió.
 */
export function ajustarCinturon(p: Personaje): { mochila: string[]; suelo: string[] } | null {
  const cap = capacidadCinturon(p);
  if (espaciosCinturon(p.cinturon.items) <= cap) return null;
  const out = { mochila: [] as string[], suelo: [] as string[] };
  while (p.cinturon.items.length && espaciosCinturon(p.cinturon.items) > cap) {
    const it = p.cinturon.items.pop()!;
    if (cabeEnMochila(p, it)) { meterEnMochila(p, it); out.mochila.push(it.nombre); }
    else { p.suelo = [...(p.suelo ?? []), it]; out.suelo.push(it.nombre); }
  }
  return out;
}

/** Pone un objeto en un hueco del equipo y devuelve lo que había. La mochila lleva su contenido: al quitarla va con ella. */
export function ponerEnRanura(p: Personaje, r: RanuraEquipo, it: Item | null): Item | null {
  const prev = p.equipo[r] ?? null;
  if (r === 'mochila') {
    if (prev) { prev.contenido = p.mochila; p.mochila = []; }
    if (it) { p.mochila = [...p.mochila, ...(it.contenido ?? [])]; delete it.contenido; }
  }
  p.equipo[r] = it;
  return prev;
}

// ---------------------------------------------------------------- Monedas
/** Valor de cada moneda en piezas de cobre. 1 PM = 100 PO, 1 PL = 7 PO, 1 PO = 5 PE = 10 PP = 100 PC. */
export const VALOR_PC: Record<Moneda, number> = { PM: 10000, PL: 700, PO: 100, PE: 20, PP: 10, PC: 1 };
export const NOMBRE_MONEDA: Record<Moneda, string> = {
  PM: 'Mithril', PL: 'Platino', PO: 'Oro', PE: 'Electro', PP: 'Plata', PC: 'Cobre',
};
export const MAX_MONEDAS = 500;

export interface ResultadoConversion { ok: boolean; error?: string; monedas?: Record<Moneda, number>; resto?: number }

/**
 * Convierte `cantidad` monedas de `desde` a `hacia`. Si no es exacto, lo que sobra se queda
 * en la moneda de origen (no se pierde nada).
 */
export function convertir(m: Record<Moneda, number>, desde: Moneda, hacia: Moneda, cantidad: number): ResultadoConversion {
  if (!Number.isInteger(cantidad) || cantidad <= 0) return { ok: false, error: L('Indica una cantidad válida.', 'Укажи правильное количество.') };
  if (desde === hacia) return { ok: false, error: L('Elige dos monedas distintas.', 'Выбери две разные монеты.') };
  if ((m[desde] ?? 0) < cantidad) return { ok: false, error: `No tienes ${cantidad} ${desde}.` };
  const totalPC = cantidad * VALOR_PC[desde];
  const obtenidas = Math.floor(totalPC / VALOR_PC[hacia]);
  if (obtenidas === 0) return { ok: false, error: `${cantidad} ${desde} no llegan a 1 ${hacia}.` };
  const sobrantePC = totalPC - obtenidas * VALOR_PC[hacia];
  const devueltas = Math.floor(sobrantePC / VALOR_PC[desde]);
  const usadas = cantidad - devueltas;
  return { ok: true, monedas: { ...m, [desde]: m[desde] - usadas, [hacia]: (m[hacia] ?? 0) + obtenidas }, resto: devueltas };
}

// ---------------------------------------------------------------- Idiomas, oficios, profesiones
// Huecos por característica (con el valor final, bono de raza incluido): se pueden llenar ya al crear el personaje. No son obligatorios: sin punto rojo.
export const HUECOS_IDIOMAS = [
  { id: 'INT5', etiqueta: 'INT 5+', atr: 'INT', min: 5, aprendido: true },
  { id: 'INT10', etiqueta: 'INT 10+', atr: 'INT', min: 10, aprendido: true },
  { id: 'INT14', etiqueta: 'INT 14+', atr: 'INT', min: 14, aprendido: true },
  { id: 'INT17', etiqueta: 'INT 17+', atr: 'INT', min: 17, aprendido: true },
  { id: 'INT19', etiqueta: 'INT 19+', atr: 'INT', min: 19, aprendido: true },
] as const;
/** Huecos de idioma «Trasfondo» de antes: solo se enseñan si ya tenían algo escrito. */
export const HUECOS_IDIOMAS_ANTIGUOS = [
  { id: 'trasfondo-0', etiqueta: 'Trasfondo', atr: null, min: 0 },
  { id: 'trasfondo-1', etiqueta: 'Trasfondo', atr: null, min: 0 },
] as const;
export const HUECOS_OFICIOS = [
  { id: 'trasfondo', etiqueta: 'Trasfondo', atr: null, min: 0 },
  { id: 'SAB5', etiqueta: 'SAB 5+', atr: 'SAB', min: 5, aprendido: true },
  { id: 'SAB12', etiqueta: 'SAB 12+', atr: 'SAB', min: 12, aprendido: true },
  { id: 'SAB18', etiqueta: 'SAB 18+', atr: 'SAB', min: 18, aprendido: true },
] as const;
export const HUECOS_PROFESIONES = [
  { id: 'trasfondo', etiqueta: 'Trasfondo', atr: null, min: 0 },
  { id: 'INT5', etiqueta: 'INT 5+', atr: 'INT', min: 5, aprendido: true },
  { id: 'INT12', etiqueta: 'INT 12+', atr: 'INT', min: 12, aprendido: true },
  { id: 'INT18', etiqueta: 'INT 18+', atr: 'INT', min: 18, aprendido: true },
] as const;

export type Hueco = { id: string; etiqueta: string; atr: null | 'INT' | 'SAB'; min: number; aprendido?: boolean };
export const huecoDisponible = (p: Personaje, h: Hueco) => !h.atr || car(p, h.atr) >= h.min;
export const huecosVacios = (p: Personaje, huecos: readonly Hueco[], valores: Record<string, string>) =>
  huecos.filter((h) => h.atr && !h.aprendido && huecoDisponible(p, h) && !(valores[h.id] ?? '').trim()).length;

// ---------------------------------------------------------------- Varios
export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

/** Lee "1d6+3", "2d8 + 4", "d20" → {n, caras, mod}. */
export function parseFormula(f: string): { dados: { n: number; caras: number }[]; mod: number } | null {
  const s = f.replace(/\s+/g, '').toLowerCase();
  if (!s) return null;
  const partes = s.match(/[+-]?[^+-]+/g);
  if (!partes) return null;
  const dados: { n: number; caras: number }[] = [];
  let mod = 0;
  for (const p of partes) {
    const signo = p.startsWith('-') ? -1 : 1;
    const q = p.replace(/^[+-]/, '');
    const m = q.match(/^(\d*)d(\d+)$/);
    if (m) dados.push({ n: signo * (m[1] ? parseInt(m[1]) : 1), caras: parseInt(m[2]) });
    else if (/^\d+$/.test(q)) mod += signo * parseInt(q);
    else return null;
  }
  return { dados, mod };
}

// ---------------------------------------------------------------- Experiencia y nivel
/** PX totales para alcanzar cada nivel (tabla «Progreso de los personajes»). Índice = nivel. */
export const PX_NIVEL = [0, 0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];
/** PX que hacen falta para pasar de `nivel` a `nivel + 1` (null en nivel 20). */
export function pxParaSubir(nivel: number): number | null {
  return nivel >= 20 || nivel < 1 ? null : PX_NIVEL[nivel + 1] - PX_NIVEL[nivel];
}
/** Sube de nivel mientras los PX alcancen; el resto se queda como PX. */
export function aplicarExperiencia(nivel: number, exp: number): { nivel: number; exp: number; subidos: number } {
  let n = nivel, e = Math.max(0, exp), subidos = 0;
  for (let c = pxParaSubir(n); c !== null && e >= c; c = pxParaSubir(n)) { e -= c; n++; subidos++; }
  return { nivel: n, exp: e, subidos };
}

// ---------------------------------------------------------------- Bolsas llenas y ventas
/**
 * Saca a la mochila una bolsa de 500 por cada vez que una moneda pasa de 500, mientras quepa
 * (la mochila no pasa de 22 espacios). Devuelve cuántas bolsas creó.
 */
export function embolsarExceso(p: Personaje): number {
  let n = 0;
  for (const m of Object.keys(p.monedas) as Moneda[]) {
    while (p.monedas[m] > MAX_MONEDAS && espaciosLibresMochila(p) > 0) {
      p.monedas[m] -= MAX_MONEDAS;
      p.mochila.push(bolsaMonedas(m, MAX_MONEDAS));
      n++;
    }
  }
  return n;
}
export function bolsaMonedas(m: Moneda, cantidad: number): Item {
  return {
    id: uid(), nombre: `Bolsa de ${NOMBRE_MONEDA[m].toLowerCase()} (${cantidad} ${m})`, tipo: 'monedas', cantidad: 1,
    precio: '', descripcion: `Una bolsa llena con ${cantidad} ${m}. Ocupa un espacio en la mochila.`, bolsa: { moneda: m, cantidad },
  };
}
/** Lee un precio libre como «50po», «155 pc» o «1,5 po». */
export function leerPrecio(s: string): { cantidad: number; moneda: Moneda } | null {
  const t = s.replace(',', '.');
  const m = t.match(/(\d+(?:\.\d+)?)\s*(pm|pl|po|pe|pp|pc)\b/i);
  if (!m) return null;
  // «1po 4pp»: varias monedas seguidas al principio → todo en piezas de cobre.
  const varias = t.match(/^\s*(?:\d+\s*(?:po|pp|pc)\s*){2,}/i);
  if (varias) {
    const pc = [...varias[0].matchAll(/(\d+)\s*(po|pp|pc)/gi)].reduce((s2, x) => s2 + +x[1] * ({ po: 100, pp: 10, pc: 1 } as Record<string, number>)[x[2].toLowerCase()], 0);
    return { cantidad: pc, moneda: 'PC' as Moneda };
  }
  return { cantidad: parseFloat(m[1]), moneda: m[2].toUpperCase() as Moneda };
}

// ---------------------------------------------------------------- Conjunto estándar (manual, p. 11)
/** Características iniciales recomendadas por clase: FUE, DES, CON, INT, SAB, CAR. */
export const CONJUNTO_ESTANDAR: Record<string, [number, number, number, number, number, number]> = {
  'Bárbaro': [15, 13, 14, 10, 12, 8], 'Bardo': [8, 14, 12, 13, 10, 15], 'Brujo': [8, 14, 13, 12, 10, 15],
  'Clérigo': [14, 8, 13, 10, 15, 12], 'Druida': [8, 12, 14, 13, 15, 10], 'Explorador': [12, 15, 13, 8, 14, 10],
  'Guerrero': [15, 14, 13, 8, 10, 12], 'Hechicero': [10, 13, 14, 8, 12, 15], 'Mago': [8, 12, 13, 15, 14, 10],
  'Monje': [12, 15, 13, 10, 14, 8], 'Paladín': [15, 10, 13, 8, 12, 14], 'Pícaro': [12, 15, 13, 14, 10, 8],
};
const ORDEN_CAR: Atributo[] = ['FUE', 'DES', 'CON', 'INT', 'SAB', 'CAR'];
/** Coste en puntos (PDF, «Coste en puntos de las puntuaciones de característica»): 27 puntos, de 8 a 15. */
export const COSTE_PUNTOS: Record<number, number> = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
export const PUNTOS_TOTAL = 27;
export const puntosGastados = (p: Personaje) => ORDEN_CAR.reduce((s, a) => s + (COSTE_PUNTOS[p.caracteristicas[a]] ?? 99), 0);
/** Generación aleatoria (PDF): 4d6 y se suman los tres más altos, seis veces. */
export const tirar4d6 = () => Array.from({ length: 4 }, () => 1 + Math.floor(Math.random() * 6));
export const sumaTres = (t: number[]) => t.reduce((s, x) => s + x, 0) - Math.min(...t);
/** Reparte seis valores según la prioridad del conjunto estándar de la clase (el más alto a su característica principal). */
export function repartirPorClase(p: Personaje, clase: string, valores: number[]) {
  const est = CONJUNTO_ESTANDAR[clase] ?? [15, 14, 13, 12, 10, 8];
  const orden = ORDEN_CAR.map((a, i) => [a, est[i]] as const).sort((x, y) => y[1] - x[1]).map(([a]) => a);
  [...valores].sort((x, y) => y - x).forEach((v, i) => { p.caracteristicas[orden[i]] = v; });
}
export function aplicarConjuntoEstandar(p: Personaje, clase: string): boolean {
  const c = CONJUNTO_ESTANDAR[clase]; if (!c) return false;
  ORDEN_CAR.forEach((a, i) => { p.caracteristicas[a] = c[i]; });
  return true;
}
/** true si las características siguen sin tocar (todo 10 o el conjunto de alguna clase). */
export function caracteristicasSinTocar(p: Personaje): boolean {
  const v = ORDEN_CAR.map((a) => p.caracteristicas[a]);
  if (v.every((x) => x === 10)) return true;
  return Object.values(CONJUNTO_ESTANDAR).some((c) => c.every((x, i) => x === v[i]));
}

// ---------------------------------------------------------------- Mochila: huecos libres
/** Antiguo máximo fijo (ya no se usa: el máximo lo da la mochila puesta). */
export const MOCHILA_MAX = 22;
/** Huecos libres en la mochila puesta (sin mochila, ninguno). */
export const espaciosLibresMochila = (p: Personaje) => { const c = estadoCarga(p); return Math.max(0, c.capacidad - c.usados); };
export const cabeEnMochila = (p: Personaje, it: Item) => espaciosNuevosMochila(p, it) <= espaciosLibresMochila(p);

// ---------------------------------------------------------------- PG y CA automáticos
const carasDado = (dado: string) => parseInt(dado.replace(/\D/g, ''), 10) || 0;
/** PG de nivel 1: máximo del dado de golpe + CON. A partir de ahí, cada nivel se tira el dado (ver subirNivel). */
export function pgPorDefecto(p: Personaje, dado: string): number {
  const c = carasDado(dado); if (!c) return 0;
  // Regla de la mesa: a nivel 1, dado máximo + CON + 1 (el mismo +1 que en cada subida).
  return Math.max(1, c + 1 + modificador(car(p, 'CON')));
}
/** Cambia los PG máximos sin quitar vida actual: si suben, la actual sube lo mismo; si bajan, solo se recorta al nuevo máximo. */
export function cambiarPgMax(p: Personaje, max: number) {
  const d = max - p.pg.max;
  p.pg.max = max;
  p.pg.actual = d > 0 ? p.pg.actual + d : Math.min(p.pg.actual, max);
}
/** Nivel al que llega el personaje contando los niveles que aún no ha subido (pendientes de tirar). */
export const nivelObjetivo = (p: Personaje) => p.nivel + (p.subidasPendientes || 0);
/**
 * Cambia el nivel. Al subir, los niveles nuevos quedan pendientes y se suben de uno en uno:
 * tirar el dado de golpe → elegir lo de ese nivel → el siguiente. `p.nivel` es el nivel ya subido.
 */
export function cambiarNivel(p: Personaje, nivel: number) {
  if (nivel >= p.nivel) { p.subidasPendientes = nivel - p.nivel; return; }
  // Bajar por debajo de lo ya subido: sin pendientes y se quitan niveles.
  p.subidasPendientes = 0;
  p.nivel = nivel;
  ajustarMulticlase(p);
}
/** Sube uno de los niveles pendientes (después de tirar el dado de golpe), en la clase elegida. */
export function subirUnNivel(p: Personaje, clase: string) {
  p.nivel += 1; p.subidasPendientes = Math.max(0, (p.subidasPendientes || 0) - 1); asignarNivel(p, clase);
}
/** PG ganados al subir un nivel: lo que sale en el dado + 1 + modificador de CON (mínimo 1). */
export const pgSubida = (tirada: number, con: number) => Math.max(1, tirada + 1 + modificador(con));

export interface DesgloseCA { total: number; partes: string[]; lineas: LineaDesglose[]; sigiloDesventaja: string[]; fuerzaMinima: number }
/** CA = 10 + DES sin armadura; con armadura, su fórmula; + escudo; + rasgos y dotes; + bonus a mano. */
export function calcularCA(p: Personaje): DesgloseCA {
  const des = modificador(car(p, 'DES'));
  const lineas: LineaDesglose[] = [];
  const sigiloDesventaja: string[] = [];
  let fuerzaMinima = 0;
  const arm = Object.values(p.equipo).find((it) => it && it.tipo === 'armadura' && /^\d+/.test(it.detalles?.['Clase de armadura'] ?? ''));
  const extra = bonosCA(p, !!arm);
  const topeCarga = estadoCarga(p).topeDesCA;
  const desEf0 = des > 0 ? Math.max(0, des - extra.menosDes) : des;
  const desEf = topeCarga !== null ? Math.min(desEf0, topeCarga) : desEf0;
  const escudo = [p.equipo.manoHabil, p.equipo.manoTorpe].some((it) => it?.tipo === 'escudo');
  const DES = L('Destreza', 'Ловкость');
  if (arm) {
    const f = arm.detalles!['Clase de armadura'];
    const n = parseInt(f, 10);
    lineas.push({ texto: arm.nombre, valor: n, base: true });
    if (/Destreza/i.test(f)) {
      const tope = f.match(/m[aá]x\.?\s*(\d+)/i);
      const max = tope ? Math.max(parseInt(tope[1], 10), tieneDote(p, 'Maestro en armaduras medias') ? 3 : 0) : 0;
      const d = tope ? Math.min(desEf, max) : desEf;
      lineas.push({ texto: tope && d < desEf ? `${DES} (${L('máx.', 'макс.')} ${max})` : DES, valor: d });
    }
    const mg = bonoMagicoArma(arm);
    if (mg) lineas.push({ texto: `${arm.nombre} (${L('mágica', 'магия')})`, valor: mg });
    if (/desventaja/i.test(arm.detalles?.['Sigilo'] ?? '')) sigiloDesventaja.push(arm.nombre);
    fuerzaMinima = Math.max(fuerzaMinima, parseInt(arm.detalles?.['Fuerza'] ?? '', 10) || 0);
  } else {
    lineas.push({ texto: L('Base', 'База'), valor: 10, base: true }, { texto: DES, valor: desEf });
    if (nivelEn(p, 'Bárbaro') > 0) lineas.push({ texto: L('Constitución (Defensa sin armadura)', 'Телосложение (защита без доспехов)'), valor: modificador(car(p, 'CON')) });
    else if (nivelEn(p, 'Monje') > 0 && !escudo) lineas.push({ texto: L('Sabiduría (Defensa sin armadura)', 'Мудрость (защита без доспехов)'), valor: modificador(car(p, 'SAB')) });
    else if (pgExtra(p).some((x) => x.texto === 'Resistencia dracónica')) lineas.push({ texto: L('Carisma (Resistencia dracónica)', 'Харизма (драконья стойкость)'), valor: modificador(car(p, 'CAR')) });
  }
  for (const it of [p.equipo.manoHabil, p.equipo.manoTorpe]) {
    if (it?.tipo !== 'escudo') continue;
    const b = parseInt((it.detalles?.['Clase de armadura'] ?? '+2').replace(/[^\d-]/g, ''), 10) || 2;
    lineas.push({ texto: it.nombre, valor: b + bonoMagicoArma(it) });
    if (/desventaja/i.test(it.detalles?.['Sigilo'] ?? '')) sigiloDesventaja.push(it.nombre);
    fuerzaMinima = Math.max(fuerzaMinima, parseInt(it.detalles?.['Fuerza'] ?? '', 10) || 0);
  }
  lineas.push(...extra.lineas);
  lineas.push(...lineasEquipo(p, 'CA'));
  for (const b of p.bonosExtra ?? []) if (b.donde === 'CA') lineas.push({ texto: b.origen || L('Bonus', 'Бонус'), valor: b.valor || 0, id: b.id });
  if (p.bonusCA) lineas.push({ texto: L('Ajuste', 'Поправка'), valor: p.bonusCA });
  // Deslumbrado: −2 a la CA, aplicado solo (Катя, 18-dic). La CA nunca baja de 0.
  if (estadosEfectivos(p.estados ?? [], p.estadosDetalle ?? {}).includes('deslumbrado')) lineas.push({ texto: L('Deslumbrado', 'Ослеплён светом'), valor: -2, nota: L('estado', 'состояние') });
  const total = Math.max(0, lineas.reduce((t, x) => t + x.valor, 0));
  const partes = lineas.map((x) => `${x.texto} ${x.texto === L('Base', 'База') ? x.valor : conSigno(x.valor)}`);
  return { total, partes, lineas, sigiloDesventaja, fuerzaMinima };
}

// ---------------------------------------------------------------- Conjuros por clase
/** Característica para lanzar conjuros de cada clase (Pícaro y Guerrero: INT por Embaucador / Caballero arcano). */
export const CARACTERISTICA_CONJUROS: Record<string, Atributo> = {
  'Bardo': 'CAR', 'Brujo': 'CAR', 'Clérigo': 'SAB', 'Druida': 'SAB', 'Explorador': 'SAB', 'Hechicero': 'CAR',
  'Mago': 'INT', 'Paladín': 'CAR', 'Pícaro': 'INT', 'Guerrero': 'INT', 'Monje': 'SAB',
};
/** La elegida a mano o, si no hay, la de la clase. */
export const caracteristicaConjuros = (p: Personaje): Atributo | '' => p.conjuroCaracteristica || CARACTERISTICA_CONJUROS[p.clase] || '';

/** Nº de dados de un truco según nivel de personaje (mejora a nivel 5, 11 y 17). */
export const multiplicadorTruco = (nivel: number) => 1 + [5, 11, 17].filter((n) => nivel >= n).length;

/**
 * Dados de un conjuro listos para tirar: el primer dado del texto escalado por nivel de personaje (trucos)
 * o por espacio de conjuro («aumenta en XdY por cada nivel por encima de N»).
 */
/** Texto de «Con un espacio de conjuro de nivel superior…» (lo que cambia al lanzarlo a más nivel). */
export function mejoraNivelSuperior(texto: string): string {
  const i = texto.search(/con un espacio de conjuro de nivel superior/i);
  return i < 0 ? '' : texto.slice(i).replace(/^con un espacio de conjuro de nivel superior\.?\s*/i, '').trim();
}
export function dadosConjuro(texto: string, nivelConjuro: number, nivelPersonaje: number, espacio: number): string[] {
  // Los dados de «Mejora de truco» y «Con un espacio de nivel superior» son el incremento, no se tiran sueltos.
  const corte = texto.search(/mejora de truco|con un espacio de conjuro de nivel superior/i);
  const cuerpo = corte >= 0 ? texto.slice(0, corte) : texto;
  const extra = corte >= 0 ? texto.slice(corte) : '';
  const todos = [...new Set((cuerpo.match(/\b\d+d\d+(?:\s*\+\s*\d+)?/gi) ?? []).map((d) => d.replace(/\s+/g, '').toLowerCase()))];
  if (!todos.length) return [];
  const lista = todos.slice(0, 3);
  if (nivelConjuro === 0) {
    if (/mejora de truco/i.test(extra)) { const m = lista[0].match(/^(\d+)d(\d+)(.*)$/)!; lista[0] = `${parseInt(m[1], 10) * multiplicadorTruco(nivelPersonaje)}d${m[2]}${m[3]}`; }
    return lista;
  }
  // «El daño (inicial, adicional…) / La curación aumenta en XdY por cada nivel por encima de N»: se suma al dado con las mismas caras.
  const sube = extra.match(/aumentan? en (\d+)d(\d+) por cada nivel (?:de espacio )?por encima/i);
  if (sube) {
    const i = Math.max(0, lista.findIndex((d) => d.match(/^\d+d(\d+)/)![1] === sube[2]));
    const m = lista[i].match(/^(\d+)d(\d+)(.*)$/)!;
    if (m[2] === sube[2]) lista[i] = `${parseInt(m[1], 10) + parseInt(sube[1], 10) * Math.max(0, espacio - nivelConjuro)}d${m[2]}${m[3]}`;
  }
  return lista;
}

// ---------------------------------------------------------------- Avisos de ventaja/desventaja
export type TipoTirada = 'prueba' | 'salvacion' | 'habilidad' | 'ataque';
/** Motivos por los que podrías tener ventaja o desventaja en una tirada (solo aviso, no se aplica solo). */
export function avisosTirada(p: Personaje, tipo: TipoTirada, atr: Atributo | null, habilidad?: string, iniciativa = false): string[] {
  // Primero los estados (Катя: recordatorios al tirar, sin obligar).
  const out: string[] = avisosEstados(L, p.estados ?? [], p.estadosDetalle ?? {}, tipo, atr, iniciativa, habilidad);
  const carga = estadoCarga(p);
  const fisica = atr === 'FUE' || atr === 'DES';
  const nivel = tr(['Ligero', 'Cargado', 'Muy cargado', 'Sobrecargado', 'Aplastado'][carga.nivelEfectos]);
  if (fisica && carga.fisicaDesventaja) out.push(L(`Desventaja: carga ${nivel} (${carga.usados} huecos), todas las tiradas de Fuerza y Destreza.`, `Помеха: груз «${nivel}» (${carga.usados} ячеек), все броски Силы и Ловкости.`));
  else if (atr === 'DES' && carga.desDesventaja && tipo !== 'ataque') out.push(L(`Desventaja: carga ${nivel} (${carga.usados} huecos), pruebas y TS de Destreza.`, `Помеха: груз «${nivel}» (${carga.usados} ячеек), проверки и спасброски Ловкости.`));
  if (habilidad === 'sigilo' && carga.sigilo.length) out.push(L(`Desventaja en Sigilo por ${carga.sigilo.join(' y ')}.`, `Помеха на Скрытность: ${carga.sigilo.join(', ')}.`));
  if (habilidad === 'acrobacias' && carga.acrobacias.length) out.push(L(`Desventaja en Acrobacias por ${carga.acrobacias.join(' y ')}.`, `Помеха на Акробатику: ${carga.acrobacias.join(', ')}.`));
  const ca = calcularCA(p);
  if (habilidad === 'sigilo' && ca.sigiloDesventaja.length) out.push(L(`Desventaja en Sigilo por ${ca.sigiloDesventaja.join(' y ')}.`, `Помеха на Скрытность из-за: ${ca.sigiloDesventaja.join(', ')}.`));
  if (tipo === 'salvacion' || tipo === 'habilidad') for (const o of ventajasRasgos(p, tipo, atr, habilidad)) out.push(L(`Ventaja por ${o}.`, `Преимущество: ${o}.`));
  if (ca.fuerzaMinima && car(p, 'FUE') < ca.fuerzaMinima && fisica) out.push(L(`Tu armadura pide Fuerza ${ca.fuerzaMinima}: pregunta al DM si te penaliza.`, `Доспех требует Силу ${ca.fuerzaMinima}: спроси мастера о штрафе.`));
  return out;
}

// ---------------------------------------------------------------- Armas a distancia
/** true si el arma usa munición (arcos, ballestas, hondas…): lleva su munición (máx. 20) en el mismo espacio. */
export const usaMunicion = (it: Item | null | undefined) => !!it && it.tipo === 'arma' && /munici[oó]n/i.test(it.detalles?.['Propiedades'] ?? '');
export const MAX_MUNICION = 20;
/** Bonificador de ataque de un arma: competencia + FUE (o DES si es a distancia o sutil, la mejor). */
/** Armas sencillas cuerpo a cuerpo (armas.json): todas son armas de monje. */
const SENCILLAS_CAC = ['Bastón', 'Cestus', 'Daga', 'Garrote', 'Garrote grande', 'Hacha de mano', 'Hoz', 'Lanza', 'Lanza de caza', 'Martillo ligero', 'Maza', 'Nudillo de latón', 'Puñal'];
/** «Daga +1» → 1: bonificador mágico escrito en el nombre del arma. */
export const bonoMagicoArma = (it: Item) => it.magico ?? parseInt(it.nombre.match(/\+\s*(\d)\b/)?.[1] ?? '0', 10);
/** Arma de monje: sencilla cuerpo a cuerpo o marcial cuerpo a cuerpo con la propiedad «ligera». */
export function esArmaMonje(it: Item): boolean {
  if (it.tipo !== 'arma' || it.id.startsWith('nat:') || esDistancia(it)) return false;
  const base = it.nombre.replace(/\s*\+\s*\d\b.*/, '').trim();
  return SENCILLAS_CAC.some((n) => n.localeCompare(base, 'es', { sensitivity: 'base' }) === 0) || /\bliger[ao]\b/i.test(it.detalles?.['Propiedades'] ?? '');
}

/** Arma a distancia (arco, ballesta, honda…): las arrojadizas cuentan como cuerpo a cuerpo. */
export function esDistancia(it: Item): boolean {
  const props = it.detalles?.['Propiedades'] ?? '';
  return usaMunicion(it) || (/alcance\s*\(/i.test(props) && !/arrojadiz/i.test(props));
}

export function bonoArma(p: Personaje, it: Item, arrojando = false): { ataque: number; mod: number; atr: Atributo; distancia: boolean; auto: Atributo; competente: boolean } {
  const props = it.detalles?.['Propiedades'] ?? '';
  const fue = modificador(car(p, 'FUE')), des = modificador(car(p, 'DES'));
  const distancia = esDistancia(it);
  // Ataques diestros del monje: con sus armas puede usar DES en vez de FUE.
  const sutil = /sutil/i.test(props) || (nivelEn(p, 'Monje') > 0 && esArmaMonje(it));
  const auto: Atributo = distancia || (sutil && des > fue) ? 'DES' : 'FUE';
  const magico = bonoMagicoArma(it);
  // El jugador puede elegir otra característica para el ataque y/o el daño de esta arma.
  const elegido = p.atrArmas?.[it.id];
  const atr: Atributo = elegido?.ataque ?? auto;
  // Mejoras de objetos: las del arma solo para ella; las de otros objetos equipados (amuleto +1 al daño…), para todas.
  const mod = modificador(car(p, elegido?.dano ?? auto)) + magico + bonoPropioArma(it, 'dano') + sumaArmas(p, clavesArma('dano', distancia, arrojando));
  // Solo se suma el bonificador por competencia si eres competente con esta arma.
  const comp = competenteConArma(p, it) ? bonoCompetencia(nivelTotal(p)) : 0;
  return { ataque: modificador(car(p, atr)) + magico + comp + bonoAtaqueArma(p, distancia) + bonoPropioArma(it, 'ataque') + sumaArmas(p, clavesArma('ataque', distancia, arrojando)), mod, atr, distancia, auto, competente: comp > 0 };
}

// ---------------------------------------------------------------- Rasgos raciales recomendados e idiomas
/** Rasgos genéricos que encajan con cada clase (se marcan con 👍 al elegir). */
export const RASGOS_RECOMENDADOS: Record<string, string[]> = {
  'Bárbaro': ['Arremetida brutal', 'Ira controlada', 'Instinto de supervivencia', 'Aguante sobrehumano', 'Piernas veloces'],
  'Bardo': ['Lengua veloz', 'Palabra potenciada', 'Conjurador experto', 'Concentración firme', 'Voluntad de acero'],
  'Brujo': ['Palabra potenciada', 'Conjurador experto', 'Concentración firme', 'Lengua veloz', 'Despertar interior'],
  'Clérigo': ['Concentración firme', 'Pulso estable', 'Voluntad de acero', 'Palabra potenciada', 'Conjurador experto'],
  'Druida': ['Concentración firme', 'Pulso estable', 'Instinto del cazador', 'Palabra potenciada', 'Conjurador experto'],
  'Explorador': ['Ojos de halcón', 'Tirador veloz', 'Instinto del cazador', 'Veterano de combate', 'Piernas veloces'],
  'Guerrero': ['Asaltante ágil', 'Golpe preciso', 'Cobertura maestra', 'Veterano de combate', 'Instinto de supervivencia'],
  'Hechicero': ['Palabra potenciada', 'Conjurador experto', 'Concentración firme', 'Despertar interior', 'Lengua veloz'],
  'Mago': ['Curiosidad incansable', 'Palabra potenciada', 'Conjurador experto', 'Concentración firme', 'Despertar interior'],
  'Monje': ['Piernas veloces', 'Pies firmes', 'Reactivo', 'Asaltante ágil', 'Instinto de supervivencia'],
  'Paladín': ['Arremetida brutal', 'Voluntad de acero', 'Concentración firme', 'Golpe preciso', 'Veterano de combate'],
  'Pícaro': ['Reactivo', 'Lengua veloz', 'Asaltante ágil', 'Piernas veloces', 'Oídos agudos'],
};
/** Rasgos de clase que en realidad son idiomas: van a «Idiomas», no a la lista de rasgos. */
export const RASGOS_IDIOMA: Record<string, string> = { 'Druídico': 'Druídico', 'Jerga de ladrones': 'Jerga de ladrones' };
/** «Élfico, Silvano y Común» → ['Élfico', 'Silvano', 'Común'] (sin «Otro a tu elección»). */
export const idiomasDeTexto = (t: string) => t.split(/,|\s+y\s+|\s+e\s+/).map((x) => x.trim()).filter((x) => x && !/elecci[oó]n/i.test(x));
/**
 * Los 2 huecos de idioma con los que empieza el personaje (raza-0 y raza-1). Ninguno es obligatorio:
 * los de la raza solo se recomiendan (van puestos o marcados «Recomendado por tu raza»).
 * Si la raza tiene más de 2, el jugador elige 2 (def vacío; `opciones` = los de su raza, que salen marcados, pero puede elegir cualquiera).
 * Si solo tiene 1, empieza solo con ese.
 */
export function huecosIdiomaRaza(textoIdiomas: string): { id: string; def: string; opciones?: string[]; libre?: boolean }[] {
  const l = idiomasDeTexto(textoIdiomas);
  if (l.length > 2) return [0, 1].map((i) => ({ id: `raza-${i}`, def: '', opciones: l }));
  // Siempre 2 huecos (opcionales): los idiomas de la raza van puestos como recomendación; el resto queda libre.
  const out: { id: string; def: string; libre?: boolean }[] = l.map((n, i) => ({ id: `raza-${i}`, def: n }));
  while (out.length < 2) out.push({ id: `raza-${out.length}`, def: '', libre: true });
  return out;
}
/** Idioma puesto en un hueco de raza (antes, el libre se elegía en «Por elegir» como raza:idioma). */
export const idiomaRaza = (p: Personaje, h: { id: string; def: string; libre?: boolean }) =>
  p.idiomas[h.id] ?? (h.libre ? p.elecciones?.['raza:idioma']?.[0] : undefined) ?? h.def;
/** Huecos de idioma de raza aún sin elegir (los 2 con los que se empieza). */
export const idiomasRazaVacios = (p: Personaje, raza: { idiomas: string } | null | undefined) =>
  raza ? huecosIdiomaRaza(raza.idiomas).filter((h) => !idiomaRaza(p, h).trim()).length : 0;
/** Todos los idiomas que salen en las razas (para elegir de una lista), Común primero. */
export const listaIdiomas = (razas: { razas: { idiomas: string }[] } | null) =>
  [...new Set((razas?.razas ?? []).flatMap((r) => idiomasDeTexto(r.idiomas)))].sort((a, b) => (a === 'Común' ? -1 : b === 'Común' ? 1 : a.localeCompare(b, 'es')));

// ---------------------------------------------------------------- Mejora por nivel de espacio
const NUM_PALABRA: Record<string, number> = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 };
const aNumero = (s: string) => NUM_PALABRA[s.toLowerCase()] ?? parseFloat(s.replace(',', '.'));
const plural = (w: string) => (/[aeiouáéíóú]$/i.test(w) ? w + 's' : w + 'es');
export interface MejoraCalculada {
  /** Lo que se gana en total a ese nivel, ya calculado (p. ej. «+3 dardos: 6 en total»). */
  texto: string;
  /** Proyectiles (dardos, rayos…) en total, si el conjuro los cuenta. */
  proyectiles?: { n: number; nombre: string };
}
/** Calcula lo que añade «Con un espacio de conjuro de nivel superior» al lanzarlo a `espacio` (más dardos, objetivos, metros, PG…). */
export function mejoraCalculada(texto: string, nivel: number, espacio: number): MejoraCalculada | null {
  const dif = espacio - nivel;
  if (nivel <= 0 || dif <= 0) return null;
  const i = texto.search(/con un espacio de conjuro de nivel superior/i);
  if (i < 0) return null;
  const mej = texto.slice(i);
  const cuerpo = texto.slice(0, i);
  // «un dardo adicional», «una criatura adicional», «dos criaturas muertas vivientes adicionales», «un relámpago adicional»…
  const a = mej.match(/\b(un|una|uno|dos|tres|cuatro|\d+) ((?:[a-záéíóúñ]+ ){0,2}?[a-záéíóúñ]+) adicional(?:es)?\b[^.]*?por cada nivel/i);
  if (a) {
    const n = aNumero(a[1]) * dif;
    const nombre = a[2].toLowerCase();
    const base1 = nombre.split(' ')[0].replace(/(es|s)$/, '');
    const pl = n === 1 ? nombre : nombre.split(' ').map((w, k) => (k === 0 && aNumero(a[1]) === 1 ? plural(w) : w)).join(' ');
    // Cuántos había: «tres dardos», «tres rayos»…
    const b = cuerpo.match(new RegExp(`\\b(un|una|dos|tres|cuatro|cinco|\\d+) (${base1}(?:es|s)?)\\b`, 'i'));
    if (b && /^(dardo|rayo|proyectil|flecha|esfera|orbe)/i.test(base1)) {
      const total = aNumero(b[1]) + n;
      return { texto: `+${n} ${pl}: ${total} ${plural(base1)} en total`, proyectiles: { n: total, nombre: plural(base1) } };
    }
    return { texto: `+${n} ${pl}` };
  }
  // «aumenta(n) en 1,5 m / 5 / 1 hora / 48 horas / uno por cada nivel»
  const c = mej.match(/aumentan? en (\d+(?:,\d+)?|uno|una|dos|tres) ?(m|metros?|horas?|minutos?|días?)?(?: adicionales)? por cada nivel/i);
  if (c) {
    const v = aNumero(c[1]) * dif;
    const qué = mej.slice(44).match(/^\s*(?:El |La |Los |Las )?([^.]*?) aumentan? en/i)?.[1] ?? '';
    const unidad = c[2] ? ` ${/^hora/.test(c[2]) && v !== 1 ? 'horas' : c[2]}` : '';
    return { texto: `${qué && !/\d/.test(qué) ? qué[0].toUpperCase() + qué.slice(1) + ': ' : ''}+${String(v).replace('.', ',')}${unidad}` };
  }
  // «Obtienes 5 puntos de golpe temporales adicionales por cada nivel»
  const d = mej.match(/(\d+) ([a-záéíóúñ ]+?) adicionales por cada nivel/i);
  if (d) return { texto: `+${Number(d[1]) * dif} ${d[2]}` };
  return null;
}
