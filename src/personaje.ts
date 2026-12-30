import { ATRIBUTOS, TIPO_RANURA, type Atributo, type Item, type Montura, type Personaje, type RanuraEquipo } from './types';
import { migrarRaza } from './aliasRazas';
import { compactarDentro, migrarLiquido } from './contenedores';
import { migrarContenedor, nombreContenedor, tipoContenedor } from './contenedoresTam';
import type { Tamano } from './types';
import { migrarComidaBebida } from './comidaBebida';
import { HABILIDADES, compactarPilas, repartirPilas, uid } from './rules';

export function nuevoPersonaje(nombre = ''): Personaje {
  const ahora = new Date().toISOString();
  const car = Object.fromEntries(ATRIBUTOS.map((a) => [a, 10])) as Record<Atributo, number>;
  return {
    id: uid(), version: 1, creado: ahora, actualizado: ahora,
    nombre, foto: '', tamano: '', edad: '', raza: '', clase: '', subclase: '', nivel: 1, exp: 0,
    trasfondoEstilo: '', trasfondo: '', personalidad: '',
    competencias: '', alineamiento: { orden: '', moral: '' }, idiomas: {}, oficios: {}, profesiones: {},
    estados: [], estadosDetalle: {}, agotamiento: 0, iniciativaActual: null, bloqueado: false,
    pg: { max: 0, actual: 0, temp: 0 }, pm: { max: 0, actual: 0 }, inspiracion: 0, dgUsados: 0, subidasPendientes: 0,
    caracteristicas: car, bonusIniciativa: 0,
    velocidad: { andando: 30, corriendo: 60, trepando: '', nadando: '', volando: '' },
    ca: '', bonusCA: 0, caV2: true, pgV2: true, bonusPercepcionPasiva: 0, recursos: '', recursosUsados: {}, descansosCortos: 0,
    ataquesTurno: { habil: 1, torpe: 1 }, ataques: [],
    conjuroCaracteristica: '', conjurosTurno: { estandar: '', adicional: '' },
    salvaciones: Object.fromEntries(ATRIBUTOS.map((a) => [a, { comp: false, bonus: 0 }])) as Personaje['salvaciones'],
    muerte: { exitos: 0, fallos: 0 },
    habilidades: Object.fromEntries(HABILIDADES.map((h) => [h.id, { comp: false, pericia: false, bonus: 0 }])),
    rasgosRaza: [], eleccionesConjuros: {}, rasgos: [], dotes: [], conjuros: [],
    equipo: { yelmo: null, amuleto: null, armadura: null, capa: null, brazalete: null, guantes: null, anillo1: null, anillo2: null, cinto: null, monedero: null, monedero2: null, ropa: null, mochila: null, botas: null, carcaj: null, manoHabil: null, manoTorpe: null },
    mochila: [], cinturon: { items: [] },
    viaje: { raciones: 0, odre: 0, pedernal: 0, antorchas: 0, cuerda: '', ropa: '', sacoDormir: false, manta: false, tienda: '' },
    monedas: { PM: 0, PL: 0, PO: 0, PE: 0, PP: 0, PC: 0 },
    monturas: [],
    notas: '',
  };
}

/** Completa campos que falten en personajes guardados con versiones anteriores. */
export function normalizar(p: Partial<Personaje>): Personaje {
  const base = nuevoPersonaje();
  const out = { ...base, ...p } as Personaje;
  for (const k of ['caracteristicas', 'velocidad', 'pg', 'pm', 'equipo', 'viaje', 'monedas', 'alineamiento', 'ataquesTurno', 'conjurosTurno', 'muerte', 'cinturon'] as const) {
    (out as unknown as Record<string, unknown>)[k] = { ...(base[k] as object), ...((p as Record<string, unknown>)[k] as object ?? {}) };
  }
  if (typeof out.inspiracion !== 'number') out.inspiracion = out.inspiracion ? 1 : 0;
  if (typeof out.exp !== 'number') { const n = parseInt(String(out.exp ?? '').replace(/\D/g, ''), 10); out.exp = isNaN(n) ? 0 : n; }
  out.monturas = (p.monturas ?? []).map(normalizarMontura);
  if (typeof out.viaje.pedernal !== 'number') out.viaje.pedernal = out.viaje.pedernal ? 10 : 0;
  out.habilidades = { ...base.habilidades, ...(p.habilidades ?? {}) };
  out.salvaciones = { ...base.salvaciones, ...(p.salvaciones ?? {}) };
  // La CA antigua escrita a mano no se traslada: la CA se calcula sola (10 + DES, armadura, escudo).
  // caV2: limpia una vez el «ajuste» que la primera versión de esta migración calculó mal.
  if (!p.caV2) { out.bonusCA = 0; out.caV2 = true; }
  // nivelV2: antes el nivel ya incluía las subidas pendientes; ahora se suben de una en una.
  if (!p.nivelV2) { if (out.subidasPendientes > 0) out.nivel = Math.max(1, out.nivel - out.subidasPendientes); out.nivelV2 = true; }
  // nivelV3: ya no se suben varios niveles de golpe; lo pendiente se queda en uno.
  if (!p.nivelV3) { if (out.subidasPendientes > 1) out.subidasPendientes = 1; out.nivelV3 = true; }
  // pgV2: los PG de nivel 1 antes no sumaban el +1 de la mesa (dado máx. + CON + 1): se suma una vez.
  if (!p.pgV2) { if (out.clase && out.pg?.max > 0) { const lleno = out.pg.actual >= out.pg.max; out.pg = { ...out.pg, max: out.pg.max + 1, actual: lleno ? out.pg.max + 1 : out.pg.actual }; } out.pgV2 = true; }
  out.ca = '';
  // v1.5: los líquidos pasan de dosis a litros y usos.
  const recorrer = (v: unknown, prof = 0): void => {
    if (!v || typeof v !== 'object' || prof > 12) return;
    if (Array.isArray(v)) { for (const x of v) recorrer(x, prof + 1); return; }
    const o = v as Record<string, unknown>;
    if ('dosisMax' in o || (o.liquido && typeof o.liquido === 'object' && 'dosis' in (o.liquido as object))) migrarLiquido(o as unknown as Item);
    // 29-dic: contenedores de tamaño ajustable (Bolsa grande → Bolsa mediana, Arcón → Cofre gargantuesco…).
    if (o.tipo === 'contenedor' && o.capacidadU === undefined) migrarContenedor(o as unknown as Item);
    // 30-dic: los contenedores ajustables se llaman por su tamaño («Bolsa pequeña»).
    { const t = tipoContenedor(o as unknown as Item); if (t && o.nombre === t && o.tamano) o.nombre = nombreContenedor(t, o.tamano as Tamano); }
    // 30-dic: el petate se divide en tres (frío, templado, cálido); el antiguo pasa a ser el templado.
    if (o.nombre === 'Petate o saco de dormir') { o.nombre = 'Petate de clima templado'; o.descripcion = 'Dormir en él (solo en descanso largo, en el Campamento): +1 contra el frío en el valor de clima.'; delete o.calidad; }
    for (const k of ['contenido', 'atado', 'bolsillos', 'item', 'mas', 'items']) if (o[k]) recorrer(o[k], prof + 1);
    if (o.atado && typeof o.atado === 'object') for (const l of Object.values(o.atado)) recorrer(l, prof + 1);
  };
  if (out.estadosDetalle?.bebida || typeof (out.estadosDetalle?.comida as { comida?: unknown } | undefined)?.comida === 'string') { out.estados = [...(out.estados ?? [])]; out.estadosDetalle = { ...out.estadosDetalle }; migrarComidaBebida(out); }
  recorrer(out.mochila); recorrer(out.cinturon); recorrer(Object.values(out.equipo ?? {})); recorrer(out.suelo);
  // El antiguo «Ajuste» de la CA pasa a ser un bonus con nombre (se puede cambiar o quitar).
  if (out.bonusCA) { out.bonosExtra = [...(out.bonosExtra ?? []), { id: `ajusteCA${Date.now().toString(36)}`, donde: 'CA', valor: out.bonusCA, origen: 'Ajuste' }]; out.bonusCA = 0; }
  // Las casillas pequeñas de bonus en habilidades y salvaciones pasan a ser bonus con nombre.
  const mano: { id: string; donde: string; valor: number; origen: string }[] = [];
  if (out.habilidades && Object.values(out.habilidades).some((h) => h?.bonus)) {
    out.habilidades = Object.fromEntries(Object.entries(out.habilidades).map(([id, h]) => { if (h?.bonus) mano.push({ id: `aj-${id}-${Date.now().toString(36)}`, donde: `hab:${id}`, valor: h.bonus, origen: 'Ajuste' }); return [id, h ? { ...h, bonus: 0 } : h]; }));
  }
  if (out.salvaciones && Object.values(out.salvaciones).some((x) => x?.bonus)) {
    out.salvaciones = Object.fromEntries(Object.entries(out.salvaciones).map(([a, x]) => { if (x?.bonus) mano.push({ id: `aj-s${a}-${Date.now().toString(36)}`, donde: `salv:${a}`, valor: x.bonus, origen: 'Ajuste' }); return [a, x ? { ...x, bonus: 0 } : x]; })) as typeof out.salvaciones;
  }
  if (mano.length) out.bonosExtra = [...(out.bonosExtra ?? []), ...mano];
  migrarRaza(out);
  migrarObjetos(out);
  // Cantidad máxima por pila: en la mochila no se pasa del máximo; fuera de ella, una unidad.
  out.mochila = structuredClone(out.mochila ?? []); out.cinturon = structuredClone(out.cinturon); out.equipo = structuredClone(out.equipo);
  out.mochila = compactarPilas(out.mochila);
  for (const y of [...out.mochila, ...out.cinturon.items, ...Object.values(out.equipo ?? {})]) if (y?.contenido?.length) compactarDentro(y);
  repartirPilas(out);
  // Los PG actuales nunca pueden pasar de los máximos: si pasa (datos antiguos), el máximo sube.
  if (out.pg.actual > out.pg.max) out.pg.max = out.pg.actual;
  // El Agotamiento por clima va dentro del Agotamiento (Катя, 28-dic): los antiguos estados agotCalor/agotFrio pasan a _agot.
  for (const [id, k] of [['agotCalor', 'calor'], ['agotFrio', 'frio']] as const) {
    if (!out.estados?.includes(id) && !out.estadosDetalle?.[id]) continue;
    const n = out.estadosDetalle?.[id]?.agot ?? 0;
    out.estados = (out.estados ?? []).filter((e) => e !== id);
    const d = { ...(out.estadosDetalle ?? {}) }; delete d[id];
    if (n) d._agot = { ...(d._agot ?? {}), [k]: (d._agot?.[k] ?? 0) + n };
    out.estadosDetalle = d;
  }
  ajustarMaltrecho(out);
  return out;
}

/**
 * Objetos de versiones anteriores: las pociones pasan a «Consumible»; lo que estaba en yelmo, amuleto, capa…
 * como «Objeto» toma la categoría de su hueco; y el antiguo selector de tamaño del cinturón se convierte
 * en un cinturón equipado de ese tamaño (si tenías algo en él o habías elegido mediano/grande).
 */
function migrarObjetos(out: Personaje) {
  const todos = [...out.mochila ?? [], ...out.cinturon?.items ?? [], ...Object.values(out.equipo ?? {})];
  for (const it of todos) if (it && it.tipo === 'pocion') it.tipo = 'consumible';
  // El «Daño extra» del arma ahora es una mejora más (Daño con armas, con su tipo).
  for (const it of todos) {
    if (!it?.danoExtra) continue;
    const [f, ...resto] = it.danoExtra.trim().split(/\s+/);
    const t = resto.join(' ');
    const tipo = t ? t.charAt(0).toUpperCase() + t.slice(1) : undefined;
    const b = /d/i.test(f) ? { donde: 'dano', valor: 0, dado: f.replace(/^\+/, ''), tipo } : { donde: 'dano', valor: parseInt(f, 10) || 0, tipo };
    if (b.dado || b.valor) it.bonos = [...(it.bonos ?? []), b];
    delete it.danoExtra;
  }
  // El «Bonificador mágico» (+1/+2/+3) ahora es una mejora más: ataque y daño en armas y munición, CA en armaduras y escudos.
  for (const it of [...todos, ...todos.map((t) => t?.municionItem)]) {
    if (!it?.magico) continue;
    const n = it.magico;
    if (it.tipo === 'arma' || it.tipo === 'municion') it.bonos = [...(it.bonos ?? []), { donde: 'arma:bono', valor: n }];
    else if (it.tipo === 'armadura' || it.tipo === 'escudo') it.bonos = [...(it.bonos ?? []), { donde: 'CA', valor: n }];
    else continue;
    it.magico = 0; // 0 (no borrar): así un «+1» en el nombre no se vuelve a sumar.
  }
  // Antes, «ataque»/«daño» en un arma o munición valían solo para ella: ahora eso es «Ataque/Daño del arma».
  for (const it of [...todos, ...todos.map((t) => t?.municionItem)]) {
    if (!it || (it.tipo !== 'arma' && it.tipo !== 'municion') || !it.bonos?.length || it.bonosV2) continue;
    it.bonos = it.bonos.map((b) => (b.donde === 'ataque' || b.donde === 'dano' ? { ...b, donde: `arma:${b.donde}` } : b));
    it.bonosV2 = true;
  }
  // La munición y sus contenedores tienen ya su categoría.
  for (const it of todos) {
    if (!it || it.tipo === 'arma') continue;
    if (/^(flechas?|virotes?|balas?|dardos? de cerbatana|proyectiles? de honda)\b/i.test(it.nombre) && (it.tipo === 'consumible' || it.tipo === 'otro')) it.tipo = 'municion';
    else if (/^(aljaba|estuche para virotes|bolsa para balas|estuche para dardos)/i.test(it.nombre) && it.tipo === 'otro') it.tipo = 'contenedorMunicion';
  }
  for (const [r, t] of Object.entries(TIPO_RANURA) as [RanuraEquipo, NonNullable<(typeof TIPO_RANURA)[RanuraEquipo]>][]) {
    const it = out.equipo[r];
    if (it && it.tipo === 'otro') it.tipo = t;
  }
  const viejo = out.cinturon?.tamano;
  if (viejo) {
    if (!out.equipo.cinto && (out.cinturon.items.length || viejo !== 'pequeño'))
      out.equipo.cinto = { id: `cint${Date.now().toString(36)}`, nombre: 'Cinturón', descripcion: '', precio: '', cantidad: 1, tipo: 'cinturon', cinturon: viejo };
    const { tamano: _t, ...resto } = out.cinturon;
    out.cinturon = resto;
  }
  if (out.equipo.cinto && out.equipo.cinto.tipo === 'cinturon' && !out.equipo.cinto.cinturon) out.equipo.cinto.cinturon = 'pequeño';
}

export function nuevaMontura(nombre = ''): Montura {
  return {
    id: uid(), nombre, tipo: '', foto: '', pg: { max: 0, actual: 0 }, ca: '',
    velocidad: { andando: 0, volando: '', nadando: '', trepando: '' },
    caracteristicas: Object.fromEntries(ATRIBUTOS.map((a) => [a, 10])) as Record<Atributo, number>,
    rasgos: [], equipo: [], espaciosEquipo: 3, carga: [], espaciosCarga: 0, notas: '',
  };
}
export function normalizarMontura(m: Partial<Montura>): Montura {
  const b = nuevaMontura();
  return { ...b, ...m, pg: { ...b.pg, ...m.pg }, velocidad: { ...b.velocidad, ...m.velocidad }, caracteristicas: { ...b.caracteristicas, ...m.caracteristicas } } as Montura;
}

/** Maltrecho va solo con la vida: por debajo de la mitad de los PG máximos se pone y por encima se quita, venga de donde venga el cambio. */
export function ajustarMaltrecho(p: Pick<Personaje, 'pg' | 'estados'>) {
  const est = p.estados ?? [];
  if (est.includes('muerto') || !p.pg?.max) return;
  const debe = p.pg.actual > 0 && p.pg.actual < p.pg.max / 2;
  if (debe && !est.includes('maltrecho')) p.estados = [...est, 'maltrecho'];
  else if (!debe && est.includes('maltrecho')) p.estados = est.filter((e) => e !== 'maltrecho');
}
