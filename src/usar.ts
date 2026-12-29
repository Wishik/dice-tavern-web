import { sacarDeBolsillo } from './bolsillos';
import type { Atributo, Item, Personaje } from './types';
import { HABILIDADES, bonoCompetencia, car, idHabilidad, modificador, ponerEnRanura, uid } from './rules';
import { esFragil, esRecipiente, listaDe, porId, precioPC, separarUno } from './contenedores';
import { competenciasAuto } from './competencias';
import { normalizarTexto } from './data';
import { textoPC } from './monedero';

/**
 * Botón Usar (PDF v1.0, «Automatización: botones de cada objeto»).
 * La app no hace nada sola: al pulsar Usar se elige la acción, se comprueba que haya bastante,
 * se informa del coste en acciones y, al confirmar, se tira lo que haya que tirar y se aplica el Gasto.
 */

/** Dónde está el objeto: decide lo que cuesta sacarlo. */
export type DondeUso = 'mano' | 'farol' | 'cinturon' | 'bolsillo' | 'bolsilloOculto' | 'mochila' | 'contenedor' | 'atado' | 'equipo';

export interface AccionUso {
  /** Nombre corto del botón («Beberla o dársela a otra criatura»). */
  nombre: string;
  /** Texto completo de la acción, tal como viene en la ficha. */
  texto: string;
  /** Lanzar un líquido: el recipiente se rompe y se pierde todo (sin preguntar). */
  lanzar: boolean;
  /** Tiempo de la acción según la ficha (acción, acción adicional, 1 minuto…); null = no definido. */
  tiempo: string | null;
  /** Si gasta (golpear con una antorcha no la gasta). */
  gasta: boolean;
  /** Gasta ¼ de uso (antorchas, velas, lámpara y linternas: 15 minutos). */
  cuarto?: boolean;
  /** Herramientas: pruebas posibles («Atletismo», «Fuerza»…); el jugador elige una. */
  pruebas?: string[];
}

/** Lo que se usa de verdad: el líquido si es un recipiente lleno, si no el propio objeto. */
export const objetoDeUso = (it: Item): Item => (esRecipiente(it) && it.liquido ? it.liquido.item : it);
/** Se gasta por cuartos de 15 minutos (antorchas, velas). */
export const porCuartos = (it: Item) => /cuartos/i.test(it.gasto?.texto ?? '');
/** Lámpara y linternas: consumen aceite (6 horas por frasco). */
export const usaCombustible = (it: Item) => !!it.combustible || /^(l[aá]mpara|linterna)/i.test(it.subtipo ?? it.nombre);
const HORAS_FRASCO = 6;

const TIEMPO = /\(([^)]*?(acci[oó]n adicional|acci[oó]n|reacci[oó]n|\d+\s*minutos?|\d+\s*horas?)[^)]*)\)/i;
/** Tiempo que pide la ficha en un párrafo («(acción)», «(1 minuto)», «en lugar de un ataque»). */
function tiempoDe(t: string): string | null {
  const m = t.match(TIEMPO);
  if (m) {
    const dentro = m[1].split(/[;,]/)[0].trim();
    return dentro.match(/acci[oó]n adicional|acci[oó]n|reacci[oó]n|\d+\s*minutos?|\d+\s*horas?/i)?.[0].toLowerCase() ?? dentro;
  }
  if (/en lugar de un ataque/i.test(t)) return 'en lugar de un ataque';
  return null;
}
/** Empieza por un verbo en infinitivo (con o sin pronombre: «Beberla», «Lanzarlo», «Esparcirlos»). */
const VERBO = /^[\p{L}]+?(ar|er|ir|ír)(l[oa]s?|le|te|se)?\b/iu;
const NO_ACCION = /^(combustible|cd de salvaci|al usarl|son demasiado|luz )/i;

/** Acciones que da la ficha del objeto (o del líquido que lleva). Si no hay ninguna, una genérica. */
export function accionesDe(it: Item): AccionUso[] {
  if (it.tipo === 'herramienta') return accionesHerramienta(it);
  const o = objetoDeUso(it);
  const cuartos = porCuartos(o);
  const parrafos = (o.descripcion ?? '').split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const res: AccionUso[] = [];
  if (cuartos) res.push({ nombre: 'Encenderla (gasta ¼: 15 minutos)', texto: parrafos[0] ?? '', lanzar: false, tiempo: null, gasta: true, cuarto: true });
  if (usaCombustible(o) && !esRecipiente(it)) res.push({ nombre: 'Encenderla (gasta ¼ de aceite: 15 minutos)', texto: o.combustible ?? '', lanzar: false, tiempo: null, gasta: true, cuarto: true });
  for (const t of parrafos) {
    if (NO_ACCION.test(t) || !VERBO.test(t)) continue;
    // Golpear con algo como arma improvisada: solo en Combate, con el objeto equipado (Катя 29-dic).
    if (/arma improvisada/i.test(t)) continue;
    const etiqueta = t.match(/^([^:]{3,60}):\s/)?.[1];
    const nombre = (etiqueta ?? t.split(/[(.:]/)[0]).trim().replace(/\s+/g, ' ');
    const lanzar = /^lanz|lanzarl[oa]s?\b/i.test(t);
    res.push({ nombre: nombre.length > 70 ? nombre.slice(0, 67) + '…' : nombre, texto: t, lanzar, tiempo: tiempoDe(t), gasta: !(cuartos && /^golpear/i.test(t)) });
  }
  if (res.length) return res;
  const ef = o.detalles?.['Efecto'];
  const liquido = esRecipiente(it) && !!it.liquido;
  const comida = /alimenta/i.test(ef ?? '');
  const nombre = liquido ? 'Beber' : comida ? 'Comer' : 'Usar';
  return [{ nombre, texto: ef && ef !== '—' ? ef : '', lanzar: false, tiempo: liquido && (it.litros ?? 0) > 0.1 ? 'acción' : null, gasta: liquido || (o.gasto?.tipo ?? 'piezas') !== 'ninguno' }];
}

/** Herramientas: «Forzar una puerta (Atletismo); Sellar una puerta (Destreza)» → una acción por cada parte, con sus pruebas. */
function accionesHerramienta(it: Item): AccionUso[] {
  const partes = (it.descripcion ?? '').split(/;|\n+/).map((x) => x.trim()).filter(Boolean);
  const res = partes.map((t) => {
    const m = t.match(/^(.*?)\s*\(([^)]*)\)\s*\.?$/);
    const nombre = (m ? m[1] : t).replace(/\.$/, '');
    const pruebas = m ? m[2].split(/\s+o\s+|,\s*/).map((x) => x.trim()).filter((x) => atributoDePrueba(x)) : [];
    return { nombre, texto: t, lanzar: false, tiempo: tiempoDe(t), gasta: true, pruebas } as AccionUso;
  });
  if (res.length) return res;
  if (/instrumento/i.test(it.tipoM ?? '')) return [{ nombre: 'Tocar', texto: 'Tocar el instrumento.', lanzar: false, tiempo: null, gasta: true, pruebas: ['Interpretación'] }];
  return [{ nombre: 'Usar', texto: '', lanzar: false, tiempo: null, gasta: true, pruebas: [] }];
}
const ATR: Record<string, Atributo> = { fuerza: 'FUE', destreza: 'DES', constitucion: 'CON', inteligencia: 'INT', sabiduria: 'SAB', carisma: 'CAR' };
const sinTildes = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
/** Característica de una prueba («Atletismo» → FUE, «Destreza» → DES) y la habilidad si lo es. */
export function atributoDePrueba(nombre: string): { atr: Atributo; habilidad?: string } | null {
  const n = sinTildes(nombre);
  if (ATR[n]) return { atr: ATR[n] };
  const id = idHabilidad(nombre);
  const h = HABILIDADES.find((x) => x.id === id);
  return h ? { atr: h.atributo, habilidad: h.id } : null;
}
/** ¿Es competente con esta herramienta? (competencias automáticas y las puestas a mano). */
export function competenteHerramienta(p: Personaje, it: Item): boolean {
  const nombres = [it.nombre, it.subtipo ?? '', it.tipoM ?? ''].map(normalizarTexto).filter(Boolean);
  const comps = [...competenciasAuto(p).filter((c) => c.tipo === 'herramientas').map((c) => c.es), ...(p.compPropias ?? []).filter((c) => c.tipo === 'herramientas').map((c) => c.nombre)].map(normalizarTexto);
  return comps.some((c) => nombres.some((n) => n === c || n.startsWith(c) || c.startsWith(n)));
}
/** Prueba con una herramienta: característica + bonificador por competencia (en herramientas se suma siempre). */
export function modPrueba(p: Personaje, prueba: string): number {
  const a = atributoDePrueba(prueba);
  return (a ? modificador(car(p, a.atr)) : 0) + bonoCompetencia(p.nivel);
}
/** Herramienta rota (o instrumento desafinado): usos a 0 y «Se rompe» / «Se desafina». */
export const estaRota = (it: Item) => it.tipo === 'herramienta' && it.queda === 0 && /rompe/i.test(it.alAgotarse ?? '');
export const estaDesafinado = (it: Item) => it.tipo === 'herramienta' && it.queda === 0 && /desafina/i.test(it.alAgotarse ?? '');
/** Reparar o afinar: el 75 % de su precio, en piezas de cobre. */
export const precioReparar = (it: Item) => Math.ceil(precioPC(it.precio) * 0.75);
/** Deja la herramienta como nueva (tras pagar). */
export function reparar(p: Personaje, id: string) { const it = porId(p, id); if (it) delete it.queda; }

/** ¿Tiene sentido el botón Usar? Si gasta algo o la ficha dice qué se puede hacer con él. */
export const tieneUsar = (it: Item) => {
  if (esRecipiente(it)) return !!it.liquido;
  if (['arma', 'armadura', 'escudo', 'mochila', 'cinturon', 'ropa', 'contenedor', 'contenedorMunicion', 'municion'].includes(it.tipo)) return false;
  const g = it.gasto?.tipo;
  return (!!g && g !== 'ninguno') || usaCombustible(it) || it.tipo === 'consumible' || it.tipo === 'pocion';
};

/** Lo que gasta un uso y lo que queda. */
export function gastoDe(it: Item): { tipo: 'ninguno' | 'usos' | 'piezas' | 'liquido'; n: number; queda: number; unidad: string } {
  const o = objetoDeUso(it);
  const g = o.gasto ?? { tipo: it.tipo === 'consumible' || it.tipo === 'pocion' ? 'piezas' as const : 'ninguno' as const, n: 1 };
  const n = Math.max(1, g.n ?? 1);
  if (esRecipiente(it) && it.liquido) return { tipo: 'liquido', n: 1, queda: it.liquido.usos, unidad: 'usos' };
  if (usaCombustible(it)) return { tipo: 'usos', n: 0.25, queda: it.queda ?? 0, unidad: 'horas de aceite' };
  if (g.tipo === 'piezas') return { tipo: 'piezas', n, queda: it.cantidad, unidad: (g.texto ?? '').match(/\d+\s+(\p{L}+)\s+por/u)?.[1] ?? 'unidades' };
  if (g.tipo === 'usos' && !it.litrosUso) return { tipo: 'usos', n: porCuartos(it) ? 0.25 : 1, queda: (it.queda ?? (porCuartos(it) ? 1 : n)) + (it.cantidad - 1) * (porCuartos(it) ? 1 : n), unidad: 'usos' };
  return { tipo: 'ninguno', n, queda: Infinity, unidad: '' };
}

/** Objetos que necesita otro para usarse (la pluma, tinta; el papel, tinta y pluma). */
const NECESITA: [RegExp, string[]][] = [[/^(papel|pergamino$)/i, ['Tinta', 'Pluma']], [/^tinta/i, ['Pluma']], [/^garfio/i, ['Cuerda']]];
/** Todo lo que lleva el personaje (para buscar lo que hace falta). */
export function todoLoQueLleva(p: Personaje): Item[] {
  const res: Item[] = [];
  const ver = (l: (Item | null | undefined)[]) => { for (const y of l) { if (!y) continue; res.push(y); if (y.contenido) ver(y.contenido); if (y.atado) ver(Object.values(y.atado).flat()); if (y.bolsillos) ver(y.bolsillos.flatMap((b) => [b.item, ...(b.mas ?? [])])); } };
  ver(p.mochila); ver(p.cinturon.items); ver(Object.values(p.equipo));
  return res;
}
const nombreEmpieza = (y: Item, n: string) => (y.subtipo ?? '').toLowerCase().startsWith(n.toLowerCase()) || y.nombre.toLowerCase().startsWith(n.toLowerCase());
/** Lo que falta para usarlo (vacío si nada). */
export function faltaPara(p: Personaje, it: Item): string[] {
  const o = objetoDeUso(it);
  const lleva = todoLoQueLleva(p);
  return (NECESITA.find(([r]) => r.test(o.nombre))?.[1] ?? []).filter((n) => !lleva.some((y) => nombreEmpieza(y, n) && (!/^tinta/i.test(n) || (y.queda ?? 1) > 0)));
}

/** Primera comprobación (bloquea): si tienes suficiente. Devuelve el motivo o null. */
export function comprobarUso(p: Personaje, it: Item, a: AccionUso, nGasto?: number): string | null {
  if (!a.gasta) return null;
  const g0 = gastoDe(it);
  const g = nGasto && g0.tipo === 'liquido' ? { ...g0, n: Math.min(nGasto, Math.max(1, g0.queda)) } : nGasto && g0.tipo === 'usos' ? { ...g0, n: nGasto } : g0;
  const o = objetoDeUso(it);
  if (usaCombustible(it) && g.queda < 0.25) return `«${it.nombre}» no tiene aceite: recárgala con un frasco de aceite.`;
  if (g.tipo === 'liquido' && g.queda < g.n) return `No tienes ${o.nombre.toLowerCase()} suficiente: necesitas ${g.n} ${g.n === 1 ? 'uso' : 'usos'} y tienes ${g.queda}.`;
  if (g.tipo === 'piezas' && g.queda < g.n) return `No tienes ${o.nombre.toLowerCase()} suficientes: necesitas ${g.n} y tienes ${g.queda}.`;
  if (estaRota(it)) return `«${it.nombre}» está rota: repárala primero (${textoPC(precioReparar(it))}).`;
  if (g.tipo === 'usos' && g.queda <= 0 && !estaDesafinado(it)) return `A «${it.nombre}» no le quedan usos.`;
  // Lo empezado guarda su cantidad real: media ración no alimenta a una criatura Mediana.
  if (g.tipo === 'usos' && g.queda > 0 && g.queda < g.n) return `De «${it.nombre}» solo queda ${g.queda === 0.5 ? 'media ración' : `${g.queda} de uso`}: no basta (necesitas ${g.n === 1 ? '1 uso entero' : g.n}).`;
  const falta = faltaPara(p, it);
  if (falta.length) return `Para usar «${o.nombre}» necesitas: ${falta.join(' y ').toLowerCase()}.`;
  return null;
}

/** Segunda comprobación (solo informa): lo que cuesta en acciones, sacar el objeto más la acción en sí. */
export function costeAcciones(it: Item, a: AccionUso, donde: DondeUso): { partes: string[]; resumen: string } {
  const pocionSuelta = donde === 'cinturon' && /acci[oó]n adicional si el vial va suelto en el cintur[oó]n/i.test(a.texto);
  const sacar: string | null = donde === 'mano' || donde === 'farol' || donde === 'equipo' ? null
    : donde === 'cinturon' || donde === 'bolsillo' ? 'acción adicional'
    : 'acción';
  const DONDE: Record<DondeUso, string> = { mano: 'en la mano', farol: 'en el farol', equipo: 'equipado', cinturon: 'del cinturón', bolsillo: 'del bolsillo', bolsilloOculto: 'del bolsillo oculto', mochila: 'de la mochila', contenedor: 'de un contenedor', atado: 'de un enganche de la mochila' };
  const partes: string[] = [];
  if (pocionSuelta) {
    partes.push(`${a.nombre} con el vial suelto en el cinturón: acción adicional (sacarlo va incluido).`);
    return { partes, resumen: 'Total: una acción adicional.' };
  }
  if (sacar) partes.push(`Sacarlo ${DONDE[donde]}: ${sacar}${donde === 'mochila' || donde === 'contenedor' || donde === 'atado' || donde === 'bolsilloOculto' ? ' (o acción adicional si superas Juego de manos)' : ''}.`);
  else partes.push(`Lo tienes a mano (${DONDE[donde]}): sacarlo no cuesta nada.`);
  if (a.tiempo) partes.push(`${a.nombre}: ${a.tiempo}.`);
  else if (a.cuarto) partes.push('Encenderla: lo que tardes en prenderla (con yesquero, una acción).');
  else partes.push('El tiempo de esta acción no está definido: consúltalo con tu DM.');
  const acciones = [sacar, a.tiempo].filter((x) => x === 'acción' || x === 'en lugar de un ataque').length;
  const adicionales = [sacar, a.tiempo].filter((x) => x === 'acción adicional').length;
  const resumen = acciones >= 2 ? 'Te ocupa la acción de este turno y la del siguiente.'
    : acciones === 1 && adicionales === 1 ? 'Te ocupa la acción y la acción adicional del turno.'
    : adicionales >= 2 ? 'Te ocupa la acción adicional de este turno y la del siguiente.'
    : acciones === 1 ? 'Te ocupa la acción del turno.' : adicionales === 1 ? 'Te ocupa la acción adicional del turno.' : '';
  return { partes, resumen };
}

/** CD de lo que se lanza: 8 + DES + bonificador por competencia (o la fija de la ficha). */
export function cdDe(p: Personaje, a: AccionUso): number | null {
  const fija = a.texto.match(/CD\s*(\d+)/)?.[1];
  if (fija) return +fija;
  if (/\bTS\b|tirada de salvaci/i.test(a.texto)) return 8 + modificador(car(p, 'DES')) + bonoCompetencia(p.nivel);
  return null;
}
/** Dados de la acción: curación (campo Cura), PG temporales y daño («2d6 de daño de ácido»). */
export function dadosDe(it: Item, a: AccionUso): { cura?: string; temporales?: string; dano?: { formula: string; tipo: string } } {
  const o = objetoDeUso(it);
  const cura = o.detalles?.['Cura']?.replace(/\s+/g, '');
  const temporales = (o.detalles?.['Efecto'] ?? a.texto).match(/(\d+d\d+(?:\s*[+-]\s*\d+)?)\s+puntos de golpe temporales/)?.[1]?.replace(/\s+/g, '');
  const d = a.texto.match(/(\d+d\d+(?:\s*[+-]\s*\d+)?)\s+de daño(?: de)?\s+([\p{L}]+)/u);
  return { cura, temporales, dano: d ? { formula: d[1].replace(/\s+/g, ''), tipo: d[2] } : undefined };
}

export interface ResultadoUso {
  /** Qué ha pasado, para enseñarlo. */
  lineas: string[];
  /** El recipiente ha quedado vacío: preguntar si se conserva (su id). */
  recipienteVacio?: string;
  /** Piezas recuperadas que han ido al suelo. */
  recuperadas?: number;
  /** Cuánto ha gastado, para el historial («1 uso», «2 piezas»). */
  gastado?: string;
}

/** Quita del todo un objeto (por id) de donde esté. */
export function quitarPorId(p: Personaje, id: string) {
  const bol = p.equipo.ropa?.bolsillos?.find((b) => b.item?.id === id || b.mas?.some((y) => y.id === id));
  if (bol) { sacarDeBolsillo(bol, id, Infinity, () => id); return; }
  const l = listaDe(p, id);
  if (l) { const i = l.findIndex((y) => y.id === id); if (i >= 0) l.splice(i, 1); return; }
  const r = (Object.keys(p.equipo) as (keyof Personaje['equipo'])[]).find((k) => p.equipo[k]?.id === id);
  if (r) ponerEnRanura(p, r, null);
}
/** Una unidad del montón para usarla sola (si es un montón de recipientes o de antorchas). */
function una(p: Personaje, it: Item): Item {
  const l = listaDe(p, it.id);
  return l ? separarUno(l, it) : it;
}

/**
 * Aplica el Gasto de un uso (se llama ya confirmado). `azar` devuelve [0, 1) (para las tiradas de recuperar).
 * No tira la curación ni el daño: eso lo hace la pantalla con los dados de la app.
 */
export function aplicarUso(p: Personaje, id: string, a: AccionUso, azar: () => number = Math.random, nGasto?: number): ResultadoUso {
  const it0 = porId(p, id);
  if (!it0) return { lineas: ['El objeto ya no está.'] };
  const res: ResultadoUso = { lineas: [] };
  if (!a.gasta) { res.lineas.push('No gasta nada.'); return res; }
  const g0 = gastoDe(it0);
  const g = nGasto ? { ...g0, n: nGasto } : g0;
  const o = objetoDeUso(it0);
  // Lo que necesita de otro objeto (escribir gasta 1 uso de tinta).
  if (/^(papel|pergamino$)/i.test(o.nombre)) {
    const tinta = todoLoQueLleva(p).find((y) => nombreEmpieza(y, 'Tinta') && (y.queda ?? 1) > 0);
    if (tinta) gastarUsos(p, tinta, 1, res);
  }
  if (esRecipiente(it0) && it0.liquido) {
    const c = una(p, it0);
    if (a.lanzar) {
      quitarPorId(p, c.id);
      res.gastado = 'lanzado entero';
      res.lineas.push(`Lo lanzas: ${c.nombre.toLowerCase()} se rompe y se pierde todo su contenido.`);
      return res;
    }
    c.liquido!.usos -= g.n;
    res.gastado = `${g.n} ${g.n === 1 ? 'uso' : 'usos'}`;
    res.lineas.push(`Gastas ${res.gastado} de ${o.nombre.toLowerCase()}${c.liquido!.usos > 0 ? `; quedan ${c.liquido!.usos}` : ''}.`);
    if (c.liquido!.usos <= 0) { delete c.liquido; res.recipienteVacio = c.id; res.lineas.push(`${c.nombre} queda vacío.`); }
    return res;
  }
  if (usaCombustible(it0)) {
    const c = una(p, it0);
    c.queda = Math.max(0, (c.queda ?? 0) - 0.25);
    res.gastado = '¼ de aceite';
    res.lineas.push(`Gasta ¼ de aceite (15 minutos). Le quedan ${fmtHoras(c.queda)}.`);
    return res;
  }
  if (g.tipo === 'piezas') {
    it0.cantidad -= g.n;
    res.gastado = `${g.n} ${g.unidad}`;
    res.lineas.push(`Gastas ${g.n} ${g.unidad}${it0.cantidad > 0 ? `; te quedan ${it0.cantidad}` : ''}.`);
    if (/^s[ií]/i.test(it0.detalles?.['Recuperable'] ?? '') || it0.recuperableM === 'si') {
      let k = 0; for (let i = 0; i < g.n; i++) if (Math.floor(azar() * 6) + 1 >= 4) k++;
      res.recuperadas = k;
      if (k > 0) p.suelo = [...(p.suelo ?? []), { ...structuredClone(it0), id: uid(), cantidad: k, envase: undefined, tiradoPor: undefined }];
      res.lineas.push(`Tiras 1d6 por cada pieza (4+): recuperas ${k} de ${g.n}, que quedan en el suelo.`);
    }
    if (it0.cantidad <= 0) {
      if (it0.envase) {
        // El envase propio queda vacío (una bolsa que se puede rellenar).
        Object.assign(it0, { nombre: 'Bolsa', subtipo: 'Bolsa', tipo: 'contenedor', tipoM: 'Contenedor', clase: 'flexible', capacidad: 1, tamano: 'pequeno', cantidad: 1, precio: '', gasto: { tipo: 'ninguno', texto: 'Ninguno' }, envase: undefined, alAgotarse: undefined, contenido: [], descripcion: '' } as Partial<Item>);
        delete it0.detalles;
        res.lineas.push('Se acaban: te queda la bolsa vacía, que puedes rellenar.');
      } else { quitarPorId(p, it0.id); res.lineas.push('Se acaban.'); }
    }
    return res;
  }
  if (g.tipo === 'usos') { res.gastado = porCuartos(it0) || a.cuarto ? '¼ de uso' : g.n === 0.5 ? 'media ración' : `${g.n} ${g.n === 1 ? 'uso' : 'usos'}`; gastarUsos(p, it0, g.n, res); return res; }
  res.lineas.push('No gasta nada.');
  return res;
}
const fmtHoras = (h: number) => `${h} hora${h === 1 ? '' : 's'}`;
/** Resta usos (o cuartos) de la unidad en uso; al llegar a 0 aplica «Al agotarse». */
function gastarUsos(p: Personaje, it: Item, n: number, res: ResultadoUso) {
  const total = Math.max(1, it.gasto?.n ?? 1);
  const cuartos = porCuartos(it);
  const lleno = cuartos ? 1 : total;
  // Antorchas, velas…: la que se enciende se separa del montón, para ver cuánto le queda a cada una (Катя 29-dic).
  if (cuartos && it.cantidad > 1) it = una(p, it);
  if (it.queda === 0) { res.lineas.push(`«${it.nombre}» sigue desafinado: tiras con desventaja hasta afinarlo.`); return; }
  let queda = Math.round(((it.queda ?? lleno) - n) * 100) / 100;
  // Si a la empezada le falta, se completa con otra unidad (½ + ½).
  if (queda < 0 && it.cantidad > 1) { it.cantidad -= 1; queda = Math.round((queda + lleno) * 100) / 100; if (queda <= 0) { delete it.queda; res.lineas.push(`«${it.nombre}»: te quedan ${it.cantidad}.`); return; } }
  if (queda > 0) {
    it.queda = queda;
    res.lineas.push(cuartos ? `«${it.nombre}» arde 15 minutos más: le quedan ${queda * 60} minutos${it.cantidad > 1 ? ` (y ${it.cantidad - 1} sin empezar)` : ''}.` : `«${it.nombre}»: gastas 1 uso, quedan ${queda}${it.cantidad > 1 ? ` (y ${it.cantidad - 1} más sin empezar)` : ''}.`);
    return;
  }
  const al = it.alAgotarse ?? 'Desaparece';
  if (/^desaparece/i.test(al)) {
    if (it.cantidad > 1) { it.cantidad -= 1; delete it.queda; res.lineas.push(`Se acaba una unidad de «${it.nombre}»: te quedan ${it.cantidad}.`); }
    else { quitarPorId(p, it.id); res.lineas.push(`Se acaba «${it.nombre}».`); }
    return;
  }
  const u = una(p, it);
  u.queda = 0;
  res.lineas.push(/rompe/i.test(al) ? `«${u.nombre}» se rompe: repararla cuesta el 75 % de su precio.` : /desafina/i.test(al) ? `«${u.nombre}» se desafina: tiras con desventaja hasta afinarlo (75 % de su precio).` : `«${u.nombre}» se agota (${al.toLowerCase()}).`);
}

/** Recargar una lámpara o linterna con aceite: cada uso (0,25 L) da 3 horas, hasta 6. Devuelve el error o null. */
export function recargarLampara(p: Personaje, lampId: string, frascoId: string): string | null {
  const lamp = porId(p, lampId), f = porId(p, frascoId);
  if (!lamp || !f) return 'No encuentro la lámpara o el aceite.';
  if (!f.liquido || !/^aceite/i.test(f.liquido.item.nombre) || f.liquido.usos < 1) return 'Hace falta un recipiente con aceite.';
  const l = una(p, lamp);
  const n = Math.min(f.liquido.usos, Math.max(1, Math.ceil((HORAS_FRASCO - (l.queda ?? 0)) / HORAS_USO_ACEITE)));
  const fr = una(p, f);
  fr.liquido!.usos -= n;
  if (fr.liquido!.usos <= 0) delete fr.liquido;
  l.queda = Math.min(HORAS_FRASCO, (l.queda ?? 0) + n * HORAS_USO_ACEITE);
  return null;
}
const HORAS_USO_ACEITE = 3;
/** Aceite con el que recargar (recipientes con al menos 1 uso de aceite). */
export const aceitePara = (p: Personaje) => todoLoQueLleva(p).filter((y) => y.liquido && /^aceite/i.test(y.liquido.item.nombre) && y.liquido.usos >= 1);

/** Dejar en el suelo un recipiente (o cualquier objeto): si es frágil, 90 % de romperse. Devuelve si se ha roto. */
export function dejarRecipienteEnSuelo(p: Personaje, id: string, azar: () => number = Math.random): boolean {
  const it = porId(p, id);
  if (!it) return false;
  const u = una(p, it);
  quitarPorId(p, u.id);
  if (esFragil(u) && azar() < 0.9) return true;
  p.suelo = [...(p.suelo ?? []), u];
  return false;
}

/** Crítico: dobla los dados de daño («1d8+3+1d6» → «2d8+3+2d6»). */
export const duplicarDados = (f: string) => f.replace(/(\d*)d(\d+)/gi, (_, n: string, c: string) => `${(parseInt(n || '1', 10)) * 2}d${c}`);

/** Untar un veneno (o algo parecido) en un arma o en la munición: «1d4 de daño de veneno». */
export function untarEn(p: Personaje, destinoId: string, a: AccionUso, nombre: string): boolean {
  const d = porId(p, destinoId);
  if (!d) return false;
  const piezas = d.tipo === 'contenedorMunicion' ? Math.min(3, d.municion ?? 3) : undefined;
  // Veneno básico: daño extra en cada impacto durante 1 minuto.
  if (/cada impacto/i.test(a.texto)) {
    const m = a.texto.match(/(\d+d\d+)\s+de daño de\s+([\p{L}]+)/u);
    const tipo = m ? m[2].charAt(0).toUpperCase() + m[2].slice(1) : 'Veneno';
    d.untado = { nombre, dano: m?.[1] ?? '1d4', tipo, ...(piezas ? { piezas } : {}) };
    return true;
  }
  // Los demás: en el primer impacto, TS de Constitución con su CD y su efecto; luego se quitan.
  const cd = +(a.texto.match(/CD\s*(\d+)/)?.[1] ?? 0) || undefined;
  const efecto = a.texto.match(/si falla:\s*(.*?)\.?$/)?.[1];
  const dano = efecto?.match(/(\d+d\d+)\s+de daño de veneno/)?.[1];
  d.untado = { nombre, tipo: 'Veneno', unaVez: true, cd, efecto, ...(dano ? { dano } : {}), ...(piezas ? { piezas } : {}) };
  return true;
}
/** ¿La acción unta algo en un arma? */
export const esUntar = (a: AccionUso) => /^untar/i.test(a.texto) && /arma|munici/i.test(a.texto);

/** Comida de la v1.5 (tiene Clase y Puntos): su clase, si es ración de viaje y los días que lleva en mal estado. */
export function comidaDe(it: Item): { clase: string; racion: boolean; diasMal: number } | null {
  if (!it.detalles?.['Puntos'] || !it.detalles?.['Clase'] || esRecipiente(it)) return null;
  return { clase: it.detalles['Clase'], racion: /^raci[oó]n de viaje/i.test(it.subtipo ?? it.nombre), diasMal: it.diasMal ?? 0 };
}
