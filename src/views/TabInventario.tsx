import { Fragment, useEffect, useRef, useState } from 'react';
import { useFicha } from './Ficha';
import { BotonAnadir, Buscador, Etiqueta, ListaDatos, Modal, Numero, Seccion, Texto, TextoLargo } from '../ui';
import { cargarObjetos, itemDeBase, normalizarTexto, type ObjetoBase } from '../data';
import { datosCarga, datosObjeto, nombreTamano } from '../carga';
import {
  HABILIDADES, capacidadCinturon, MAX_MONEDAS, MAX_MUNICION, NOMBRE_MONEDA, VALOR_PC, espaciosCinturon, ponerEnRanura, type EstadoCarga,
  bolsaMonedas, cabeEnMochila, espaciosNuevosMochila, maxEn, maxPila, meterEnMochila, car, convertir, embolsarExceso, espaciosItem, espaciosLibresMochila, estadoCarga, leerPrecio, uid, usaMunicion,
  bonoArma,
} from '../rules';
import { NOMBRE_TAMANO, tipoContenedor } from '../contenedoresTam';
import { firmaObjeto } from '../rules';
import { activoEnCampana, esPensado, necesitaPermiso, nombreEnganche, pedirPermiso, peticiones } from '../permisosAtado';
import { MAX_DIMINUTOS_BOLSILLO, cabenEnBolsillo, meterEnBolsillo, motivoBolsillo, objetosBolsillo, sacarDeBolsillo } from '../bolsillos';
import { bloquesContenedor, claveSuelto, huecosSueltos, efectoGuardar, esApilable, porHuecoSuelto, resumenContenedor, tiemposMochila, NIVELES_CARGA, cabeTamanoCinturon, capacidadU, esRigido, huecosCapacidad, huecosCinturon, huecosUsadosEn, indiceCalidad, tamanoDe, unidadesDentro } from '../huecos';
import { CALIDADES, CATEGORIAS_ITEM, TAMANOS, type Enganche, type Tamano, MONEDAS, RANURAS_EQUIPO, TIPO_RANURA, cabeEnRanura, ATRIBUTOS, type Atributo, type Item, type Moneda, type Personaje, type RanuraEquipo } from '../types';
import { L, T, idioma, RU_MONEDAS, RU_ATRIBUTOS } from '../i18n';
import { tr } from '../ru';
import { td } from '../datosRu';
import { nombreBotin, nombreConLiquido, useBotin } from '../botin';
import { CATS_ARMA, CATS_ARMADURA, EditorBonos, EditorObjeto, SelectorRecuperable, ponerSubcategoria, valorCategoria } from './EditorObjeto';
import { fijoBono, opcionesBono, porcBono } from '../bonosObjetos';
import { ModalDejar, SeccionAlijos, useAlijos } from './Alijos';
import { cambiarItems } from '../alijos';
import { SeccionBiblioteca } from './BibliotecaObjetos';
import { useSoyMaster } from '../useSoyMaster';
import { visiblesBiblioteca } from '../bibliotecaObjetos';
import { CAP_CONTENEDOR, PILA_MUNICION_CINTURON, esContenedor, huecoEnContenedores, meterMunicionCinturon, municionDentro, nombreMunicion, recogerSueltas } from '../municion';
import { ModalVaciar } from './Rellenar';
import { MONEDAS_OBJ, bolsasMonedero, contarMonedas, convertirEn, esBolsaMonedero, MAX_MONEDERO, infoMoneda, pagar, pagarCon, recibir, fuentesPago, propuestaPago, riquezasMonedero, textoNoLlega, textoPC, valorEleccion, valorParaPagar, valorTotalPC } from '../monedero';
import { ENGANCHES, ENGANCHE_FAROL, cabeEnEnganche, tieneFarol } from '../huecos';
import { valorHabilidad } from '../rules';
import { admiteObjetos, puedeVerter, usosLibres, usosCaben, usosEnBase, fmtL, textoLiquido, envasar, esFragil, esLiquidoBase, esRecipiente, itemLiquido, listaDe, meterDentro, motivoNoCabe, porId, precioUso, precioEnvasado, precioGranel, recipienteHabitual, recipientesBase, recipientesPara, separarUno, trasvasar, verter, precioPC } from '../contenedores';
import { ModalRellenar } from './Rellenar';
import { CLASES_CANAL, PRECIO_CANAL, activarCanal, cadaItem, canalesDe, claseCanal, debeActivarse, nombreConCanales, unirCanal, type ClaseCanal } from '../canalizadores';
import { ModalRecargar, ModalUsar } from './ModalUsar';
import { comidaDe, porCuartos, aplicarUso, estaDesafinado, estaRota, precioReparar, reparar, tieneUsar, usaCombustible, type DondeUso } from '../usar';
import { costeMateriales, fabricables } from '../fabricar';
import { useDados } from '../dice';
import { registrarPago, registrarUso } from '../tiradasPartida';
import { ModalCantidad } from './BotinMaster';
import { avisar, preguntar, repetible } from '../dialogos';
import { estaPodrida, malSeVe } from '../estadosBase';
import { bebidaDe } from '../estadosBase';
import { beber } from '../comidaBebida';

/** Saca n unidades del objeto de la hoja (todo si n ≥ cantidad) y devuelve esa parte. */
const sacarDe = (lugar: Lugar) => (x: Personaje, n: number): Item | null => {
  const y = leer(x, lugar); if (!y) return null;
  if (n >= y.cantidad) return quitar(x, lugar);
  y.cantidad -= n;
  return { ...structuredClone(y), id: uid(), cantidad: n };
};

/** Al cambiar el tipo de un objeto propio, le damos los datos mínimos para que funcione como arma, armadura o escudo. */
export function conTipo(it: Item, tipo: Item['tipo']): Item {
  const y: Item = { ...it, tipo, detalles: { ...(it.detalles ?? {}) } };
  if (tipo === 'arma' && !y.detalles!['Daño']) Object.assign(y.detalles!, { 'Daño': '1d6 Cortante', 'Propiedades': y.detalles!['Propiedades'] ?? '' });
  if (tipo === 'armadura' && !/^\d/.test(y.detalles!['Clase de armadura'] ?? '')) Object.assign(y.detalles!, { 'Clase de armadura': '11 + modificador de Destreza', 'Fuerza': '--', 'Sigilo': '--' });
  if (tipo === 'escudo' && !y.detalles!['Clase de armadura']) y.detalles!['Clase de armadura'] = '+2';
  if (tipo === 'cinturon') y.cinturon = y.cinturon ?? 'pequeño'; else delete y.cinturon;
  if (!Object.keys(y.detalles!).length) delete y.detalles;
  return y;
}

/** Categoría del objeto. `fija`: va en un hueco del equipo que solo acepta esa categoría (no se puede cambiar). */
/** Las armas y armaduras salen con su subcategoría (arma sencilla, armadura pesada…). */
export function SelectorTamano({ it, set }: { it: Item; set: (t: Tamano) => void }) {
  return (
    <Etiqueta texto={L('Tamaño (huecos)', 'Размер (ячейки)')}>
      <select className="campo" value={tamanoDe(it)} onChange={(e) => set(e.target.value as Tamano)}>
        {TAMANOS.map((t) => <option key={t.id} value={t.id}>{L(t.es, t.ru)} ({t.id === 'gargantuesco' ? '4+' : t.huecos})</option>)}
      </select>
    </Etiqueta>
  );
}
export function SelectorTipo({ it, set, fija }: { it: Item; set: (y: Item) => void; fija?: boolean }) {
  return (
    <Etiqueta texto={L('Categoría', 'Категория')}>
      <select className="campo" value={valorCategoria(it)} disabled={fija && it.tipo !== 'arma' && it.tipo !== 'armadura'} onChange={(e) => {
        const [t, sub] = e.target.value.split('|') as [Item['tipo'], string?];
        const y = t === it.tipo ? structuredClone(it) : conTipo(it, t);
        if (sub) ponerSubcategoria(y, sub);
        set(y);
      }}>
        {CATEGORIAS_ITEM.filter((c) => !fija || c.id === it.tipo).flatMap((c) => c.id === 'arma' ? CATS_ARMA.map(([es, ru]) => <option key={es} value={`arma|${es}`}>{L(es, ru)}</option>)
          : c.id === 'armadura' ? CATS_ARMADURA.map(([id, es, ru]) => <option key={id} value={`armadura|${id}`}>{L(es, ru)}</option>)
          : [<option key={c.id} value={c.id}>{L(c.nombre, c.ru)}</option>])}
      </select>
    </Etiqueta>
  );
}
const tieneEditor = (t: Item['tipo']) => t === 'arma' || t === 'armadura' || t === 'escudo' || t === 'cinturon' || t === 'mochila';
const sinMochila = () => L('No llevas mochila: equipa una en «Equipo» → «Mochila» para tener huecos de mochila.', 'Рюкзака нет: надень его в «Снаряжение» → «Рюкзак», чтобы появились ячейки рюкзака.');
const sinCinturon = () => L('No llevas cinturón: equipa uno en «Equipo» → «Cinturón» para tener espacios de acceso rápido.', 'Пояса нет: надень его в «Снаряжение» → «Пояс», чтобы появились ячейки быстрого доступа.');
const nombreRanura = (r: RanuraEquipo) => tr(RANURAS_EQUIPO.find((x) => x.id === r)!.nombre);

type Lugar = { zona: 'mochila' | 'cinturon'; i: number } | { zona: 'equipo'; r: RanuraEquipo };
type Destino = { zona: 'mochila' | 'cinturon' } | { zona: 'equipo'; r: RanuraEquipo };

function leer(p: Personaje, l: Lugar): Item | null {
  if (l.zona === 'equipo') return p.equipo[l.r];
  return (l.zona === 'mochila' ? p.mochila : p.cinturon.items)[l.i] ?? null;
}
/** Dónde está ahora el objeto con ese id (mochila, cinturón o equipo). */
function lugarPorId(p: Personaje, id: string): Lugar | null {
  if (!id) return null;
  let i = p.mochila.findIndex((y) => y.id === id); if (i >= 0) return { zona: 'mochila', i };
  i = p.cinturon.items.findIndex((y) => y.id === id); if (i >= 0) return { zona: 'cinturon', i };
  const r = (Object.keys(p.equipo) as RanuraEquipo[]).find((k) => p.equipo[k]?.id === id);
  return r ? { zona: 'equipo', r } : null;
}
function quitar(p: Personaje, l: Lugar): Item | null {
  if (l.zona === 'equipo') return ponerEnRanura(p, l.r, null);
  const arr = l.zona === 'mochila' ? p.mochila : p.cinturon.items;
  return arr.splice(l.i, 1)[0] ?? null;
}
export function poner(p: Personaje, it: Item, d: Destino) {
  if (d.zona === 'equipo') { const prev = ponerEnRanura(p, d.r, it); if (prev) guardarOSuelo(p, prev); }
  else if (d.zona === 'mochila') meterEnMochila(p, it);
  else alCinturon(p, it);
}
/**
 * Al equipar o pasar al cinturón solo se mueve una unidad del montón (también la munición: para llevar
 * un montón de 20, se lleva el contenedor). A la mochila se mueve todo. Devuelve false si no cabe.
 */
function moverParte(p: Personaje, upd: (f: (x: Personaje) => void) => void, it: Item, desde: Lugar, d: Destino): boolean {
  const parte = d.zona === 'cinturon' && it.tipo === 'municion' ? Math.max(1, Math.min(it.cantidad, municionQueCabeCinturon(p, it))) : d.zona !== 'mochila' && it.cantidad > 1 ? 1 : it.cantidad;
  const todo = parte >= it.cantidad;
  if (!(d.zona === 'cinturon' && it.tipo === 'municion' && municionQueCabeCinturon(p, it) > 0) && !cabe(p, { ...it, cantidad: parte }, d, todo ? desde : undefined)) return false;
  upd((x) => { const y = sacarDe(desde)(x, parte); if (y) poner(x, y, d); });
  return true;
}
const deDosManos = (x: Item | null | undefined) => !!x && /dos manos|двуруч/i.test(`${x.detalles?.['Propiedades'] ?? ''} ${x.detalles?.['Propiedad'] ?? ''}`);
const versatil = (x: Item | null | undefined) => !!x && /vers[aá]til|универсальн/i.test(`${x.detalles?.['Propiedades'] ?? ''} ${x.detalles?.['Propiedad'] ?? ''}`);
/** En el Monedero solo van bolsas (o una bolsa grande) con riquezas: nunca un barril ni otro contenedor. */
function okMonedero(p: Personaje, d: Destino, it: Item): boolean {
  if (d.zona === 'equipo' && (d.r === 'monedero' || d.r === 'monedero2')) {
    if (!esBolsaMonedero(it)) { alert(L('En el Monedero solo va una bolsa o una bolsa grande, y solo con riquezas (monedas, gemas, joyas…).', 'В кошелёк — только мешочек или большой мешок, и только с ценностями.')); return false; }
    const otra = d.r === 'monedero' ? p.equipo.monedero2 : p.equipo.monedero;
    if (otra && otra.id !== it.id && capacidadU(otra) + capacidadU(it) > MAX_MONEDERO) { alert(L(`En el Monedero van como mucho 2 bolsas que entre las dos no pasen de ${MAX_MONEDERO} de volumen: ${capacidadU(otra)} + ${capacidadU(it)} = ${capacidadU(otra) + capacidadU(it)}.`, `В кошельке — до 2 мешочков, вместе не больше ${MAX_MONEDERO} единиц.`)); return false; }
    if (capacidadU(it) > MAX_MONEDERO) { alert(L(`Esta bolsa es de ${capacidadU(it)} de volumen: en el Monedero caben como mucho ${MAX_MONEDERO}.`, `Слишком большой мешок для кошелька.`)); return false; }
  }
  return true;
}
/**
 * Al poner algo en una mano, pregunta antes (Sí / No; con No no se equipa):
 * - si en la otra mano hay un arma a dos manos (si está en la misma, se sustituye sin preguntar);
 * - si lo que equipas es a dos manos o versátil y ya llevas algo en la otra mano.
 */
export function confirmarDosManos(p: Personaje, d: Destino, desde?: Lugar, it?: Item): boolean {
  if (d.zona !== 'equipo' || (d.r !== 'manoHabil' && d.r !== 'manoTorpe')) return true;
  const otra = d.r === 'manoHabil' ? 'manoTorpe' : 'manoHabil';
  // Si viene de la otra mano, en ella queda lo que había en esta.
  const queda = desde?.zona === 'equipo' && desde.r === otra ? p.equipo[d.r] : p.equipo[otra];
  // Tamaño (Катя 29-dic): en una mano, hasta Grande; Enorme, solo con las dos manos libres; Gargantuesco, nunca.
  if (it && tamanoDe(it) === 'gargantuesco') { alert(L('Un objeto Gargantuesco no se puede llevar en las manos.', 'Исполинский предмет нельзя нести в руках.')); return false; }
  if (it && tamanoDe(it) === 'enorme' && queda) { alert(L(`Un objeto Enorme se lleva con las dos manos: suelta antes «${td(queda.nombre)}».`, `Огромный предмет несут двумя руками: сначала освободи «${td(queda.nombre)}».`)); return false; }
  if (queda && tamanoDe(queda) === 'enorme' && it) { alert(L(`Llevas «${td(queda.nombre)}», que es Enorme, con las dos manos.`, `«${td(queda.nombre)}» — огромный, занимает обе руки.`)); return false; }
  if (queda && deDosManos(queda)) return confirm(L(`Llevas «${queda.nombre}», que es a dos manos, en la otra mano. ¿Seguro que quieres equipar este objeto?`, `В другой руке «${queda.nombre}» — двуручное. Точно надеть этот предмет?`));
  if (queda && it && (deDosManos(it) || versatil(it))) return confirm(L(`«${it.nombre}» es ${deDosManos(it) ? 'a dos manos' : 'versátil'} y ya tienes «${queda.nombre}» equipado en la otra mano. ¿Seguro que quieres equiparlo?`, `«${it.nombre}» — ${deDosManos(it) ? 'двуручное' : 'универсальное'}, а в другой руке уже «${queda.nombre}». Точно надеть?`));
  return true;
}
const mochilaLlena = (p: Personaje) => { const c = estadoCarga(p); return c.mochila ? L(`No cabe en la mochila (${c.usados}/${c.capacidad} huecos). Saca, vende o tira algo antes.`, `Не помещается в рюкзак (${c.usados}/${c.capacidad} ячеек). Сначала вынь, продай или выброси что-нибудь.`) : sinMochila(); };
/** ¿Se puede hacer el movimiento sin pasar de 22 espacios en la mochila? Si no, avisa. */
export function cabe(p: Personaje, it: Item, d: Destino, desde?: Lugar): boolean {
  if (d.zona === 'equipo' && !cabeEnRanura(d.r, it.tipo)) {
    alert(L(`En «${nombreRanura(d.r)}» solo puedes equipar objetos de esa categoría.`, `В слот «${nombreRanura(d.r)}» можно надеть только предметы этой категории.`));
    return false;
  }
  if (!okMonedero(p, d, it)) return false;
  if (!confirmarDosManos(p, d, desde, it)) return false;
  if (d.zona === 'cinturon' && desde?.zona !== 'cinturon') {
    const cap = capacidadCinturon(p);
    if (!cap) { alert(sinCinturon()); return false; }
    if (!cabeTamanoCinturon(it)) { alert(L('En el cinturón solo caben objetos hasta Grande (las armas, de cualquier tamaño).', 'На пояс помещаются предметы до Большого размера (оружие — любого).')); return false; }
    const usadosC = espaciosCinturon(p.cinturon.items);
    if (usadosC + huecosCinturon(it) > cap) { alert(L(`No cabe en el cinturón (${usadosC}/${cap} huecos; ocupa ${huecosCinturon(it)}).`, `Не помещается на пояс (${usadosC}/${cap} ячеек; нужно ${huecosCinturon(it)}).`)); return false; }
  }
  if (desde?.zona === 'mochila' && d.zona === 'mochila') return true;
  // La mochila que se quita lleva su contenido: si no cabe en la nueva, se queda en el suelo.
  if (d.zona === 'equipo' && d.r === 'mochila') return true;
  if (d.zona === 'mochila' && !p.equipo.mochila) { alert(sinMochila()); return false; }
  let necesita: Item | null = null;
  if (d.zona === 'mochila') necesita = it;
  else if (d.zona === 'equipo' && p.equipo[d.r] && desde?.zona !== 'mochila') necesita = p.equipo[d.r];
  if (!necesita) return true;
  const libres = espaciosLibresMochila(p) + (desde?.zona === 'mochila' ? huecosSueltos(p.mochila) - huecosSueltos(p.mochila.filter((y) => y.id !== it.id)) : 0);
  if (espaciosNuevosMochila(p, necesita) <= libres) return true;
  alert(mochilaLlena(p));
  return false;
}

export function TabInventario() {
  const { p, upd } = useFicha();
  const [abierto, setAbierto] = useState<Lugar | null>(null);
  const [anadir, setAnadir] = useState<Destino | null>(null);
  const carga = estadoCarga(p);
  const capCint = capacidadCinturon(p);
  const usadosCint = espaciosCinturon(p.cinturon.items);
  /** Soltar lo arrastrado: dentro de un contenedor, o a la otra lista (mochila ↔ cinturón, con las mismas reglas que los botones). */
  /** Lo de dentro de un contenedor desplegado, abierto en su ventana (sacar, usar…). */
  const [verDentro, setVerDentro] = useState<{ c: string; it: Item } | null>(null);
  const aviso = useAviso();
  /** Al arrastrar un montón dentro de un contenedor: cuántos meter (Катя 30-dic). */
  const [cuantos, setCuantos] = useState<{ it: Item; max: number; hacer: (n: number) => void } | null>(null);
  const soltar = (d: Soltar) => {
    const lista = (z: string): Item[] => (z.startsWith('dentro:') ? porId(p, z.slice(7))?.contenido ?? [] : z.startsWith('equipo:') ? [p.equipo[z.slice(7) as RanuraEquipo]].filter((y): y is Item => !!y) : z.startsWith('atado:') ? p.equipo.mochila?.atado?.[z.slice(6) as Enganche] ?? [] : z === 'cinturon' ? p.cinturon.items : p.mochila);
    if (d.deZona.startsWith('equipo:') || d.deZona.startsWith('atado:')) return;
    const it = lista(d.deZona)[d.de];
    if (!it) return;
    const deDentro = d.deZona.startsWith('dentro:') ? d.deZona.slice(7) : null;
    const desde: Lugar = { zona: d.deZona === 'cinturon' ? 'cinturon' : 'mochila', i: d.de };
    /** Saca n unidades de donde estaba (lista suelta o dentro de un contenedor). */
    const sacar = (x: Personaje, n: number): Item | null => {
      if (!deDentro) return sacarDe(desde)(x, n);
      const c = porId(x, deDentro); const l = c?.contenido; if (!l) return null;
      const k = l.findIndex((y) => y.id === it.id); if (k < 0) return null;
      if (n >= l[k].cantidad) return l.splice(k, 1)[0];
      l[k].cantidad -= n; return { ...structuredClone(l[k]), id: uid(), cantidad: n };
    };
    // Meter dentro: en el centro de la fila de un contenedor, o en la lista de uno desplegado.
    const destinoC = d.aZona.startsWith('dentro:') && !d.dentro ? porId(p, d.aZona.slice(7)) : d.dentro && d.a !== null ? lista(d.aZona)[d.a] : null;
    if (destinoC) {
      const contiene = (x: Item, id: string): boolean => (x.contenido ?? []).some((y) => y.id === id || contiene(y, id));
      if (destinoC.id === it.id || destinoC.id === deDentro || contiene(it, destinoC.id)) return;
      let n = 0; while (n < it.cantidad && !motivoNoCabe(destinoC, { ...it, cantidad: n + 1 })) n++;
      if (!n) { aviso.info(motivoNoCabe(destinoC, { ...it, cantidad: 1 }) ?? L('No cabe.', 'Не влезает.')); return; }
      const meter = (k: number) => { aviso.pedir(efectoGuardar(destinoC, { ...it, cantidad: k }), () => upd((x) => { const y = sacar(x, k); const cc = unoDe(x, destinoC.id); if (cc && y) meterDentro(cc, y); })); };
      if (it.cantidad > 1) { setCuantos({ it, max: n, hacer: meter }); return; }
      meter(n);
      return;
    }
    if (d.aZona.startsWith('dentro:') || d.aZona.startsWith('equipo:') || d.aZona.startsWith('atado:') || d.aZona === d.deZona) return;
    const aZona = d.aZona === 'cinturon' ? 'cinturon' as const : 'mochila' as const;
    if (!deDentro) { moverParte(p, upd, it, desde, { zona: aZona }); return; }
    // Sacar de un contenedor a la mochila (todo) o al cinturón (una unidad).
    const parte = aZona === 'cinturon' && it.cantidad > 1 ? 1 : it.cantidad;
    if (!cabe(p, { ...it, cantidad: parte }, { zona: aZona })) return;
    const c = porId(p, deDentro);
    aviso.pedir(c ? efectoGuardar(c, { ...it, cantidad: parte }, true) : null, () => upd((x) => { const y = sacar(x, parte); if (y) poner(x, y, { zona: aZona }); }));
  };

  return (
    <div className="tab">
      {aviso.nodo}
      {cuantos && <ModalCantidad titulo={L(`¿Cuántos metes? ${td(cuantos.it.nombre)}`, `Сколько положить? ${td(cuantos.it.nombre)}`)} it={{ ...cuantos.it, cantidad: cuantos.max }}
        boton={L('Meter', 'Положить')} onClose={() => setCuantos(null)} onOk={(n) => { cuantos.hacer(Math.max(1, Math.min(cuantos.max, n))); setCuantos(null); }} />}
            <Seccion titulo="Equipo">
        <ul className="ranuras">
          {RANURAS_EQUIPO.filter((r) => r.id !== 'monedero' && r.id !== 'monedero2').map((r) => {
            const it = p.equipo[r.id];
            return (
              <li key={r.id} className="ranura">
                <span className="ranura-icono">{r.icono}</span>
                <div className="ranura-cuerpo">
                  <small>{tr(r.nombre)}</small>
                  {it && desplegable(it) && (it.cantidad || 1) <= 1
                    // Un contenedor en el equipo (en la mano, la espalda…) también se despliega y se llena arrastrando (Катя 29-dic).
                    ? <ListaItems sinAsa zona={`equipo:${r.id}`} items={[it]} limites={[Infinity]} capacidad={Infinity} huecos={() => 0} onSoltar={soltar} onAbrirDentro={(c, y) => setVerDentro({ c, it: y })} onAbrir={() => setAbierto({ zona: 'equipo', r: r.id })} />
                    : it ? <button className="item-boton" onClick={() => setAbierto({ zona: 'equipo', r: r.id })}>{td(it.nombre)}{resumenItem(it)}</button>
                    : <button className="btn enlace" onClick={() => setAnadir({ zona: 'equipo', r: r.id })}>+ {L('Equipar', 'Надеть')}</button>}
                </div>
              </li>
            );
          })}
        </ul>
      </Seccion>

      <Seccion titulo="Mochila" extra={carga.mochila && <span className={`contador-limite ${carga.sobreMaximo ? 'malo' : carga.nivel > 0 ? 'aviso' : ''}`}>{carga.usados}/{carga.capacidad}</span>}>
        {!carga.mochila ? <>
          <p className="nota">{sinMochila()}</p>
          {p.mochila.length > 0 && <ListaItems items={p.mochila} limites={[0]} onAbrir={(i) => setAbierto({ zona: 'mochila', i })} />}
        </> : <>
          <p className="nota">{td(carga.mochila.nombre)} · {nombreCalidad(carga.mochila)}: {carga.capacidad - carga.huecosFue} {L('huecos', 'ячеек')} + {carga.huecosFue} {L('de FUE', 'за Силу')}{carga.tipo === 'morral' ? L(' (todos sin penalización)', ' (все без штрафа)') : ''}.</p>
          <p className="nota pequena porque-mochila"><PorQue lineas={[POR_QUE_MOCHILA]} /></p>
          <p className="nota pequena">⏱ {L(`Quitártela: ${tiemposMochila(carga.mochila).quitar} · Ponértela: ${tiemposMochila(carga.mochila).poner}`, `Снять: ${tiemposMochila(carga.mochila).quitar} · Надеть: ${tiemposMochila(carga.mochila).poner}`)}</p>
          <BarraCarga carga={carga} />
          <p className={carga.nivel > 0 ? 'aviso-carga' : 'nota'}><strong>{L(NIVELES_CARGA[carga.nivel].es, NIVELES_CARGA[carga.nivel].ru)}</strong>
            {carga.nivelEfectos !== carga.nivel || carga.nivelVelocidad !== carga.nivel ? L(' (tu mochila te lo rebaja)', ' (рюкзак снижает уровень)') : ''}
            {carga.penalizacion < 0 ? ` · ${L('Velocidad', 'Скорость')} ${carga.penalizacion} ${L('pies', 'фт')}` : ''}{carga.efecto ? ` · ${carga.efecto}` : ''}</p>
          {fijasMochila(carga) && <p className="nota pequena">{fijasMochila(carga)}</p>}
          {carga.sobreMaximo && <p className="error">{L(`Llevas ${carga.usados} huecos y tu mochila da ${carga.capacidad}. Saca o deja algo.`, `Занято ${carga.usados} ячеек, а рюкзак даёт ${carga.capacidad}. Вынь или оставь что-нибудь.`)}</p>}
          <ListaItems verHuecos zona="mochila" onSoltar={soltar} onAbrirDentro={(c, y) => setVerDentro({ c, it: y })} items={p.mochila} limites={carga.limites} capacidad={carga.capacidad} bajaVel={carga.nivel - carga.nivelVelocidad} onAbrir={(i) => setAbierto({ zona: 'mochila', i })} mostrarTramos onMover={(de, a) => upd((x) => { const [y] = x.mochila.splice(de, 1); x.mochila.splice(a, 0, y); })} />
          <BotonAnadir onClick={() => carga.usados >= carga.capacidad ? alert(mochilaLlena(p)) : setAnadir({ zona: 'mochila' })}>Añadir a la mochila</BotonAnadir>
        </>}
      </Seccion>

      <Seccion titulo="Cinturón" extra={<span className={`contador-limite ${usadosCint > capCint ? 'malo' : ''}`}>{usadosCint}/{capCint}</span>}>
        {p.equipo.cinto
          ? <p className="nota">{L(`${td(p.equipo.cinto.nombre)} · ${nombreCalidad(p.equipo.cinto)}: ${capCint} huecos. Sacar algo cuesta una acción adicional. Nada se apila suelto (un objeto por hueco; los grandes ocupan 2) y no cuenta para la carga.`, `«${td(p.equipo.cinto.nombre)}» · ${nombreCalidad(p.equipo.cinto)}: ${capCint} ячеек. Достать — бонусное действие. Ничего не складывается в стопку (один предмет на ячейку; большие — 2), в груз не считается.`)}</p>
          : <p className="nota">{sinCinturon()}</p>}
        {usadosCint > capCint && <p className="error">{L('El cinturón está lleno: pasa algo a la mochila.', 'Пояс полон: переложи что-нибудь в рюкзак.')}</p>}
        {(capCint > 0 || p.cinturon.items.length > 0) && <ListaItems zona="cinturon" onSoltar={soltar} onAbrirDentro={(c, y) => setVerDentro({ c, it: y })} items={p.cinturon.items} limites={[capCint]} capacidad={capCint} huecos={huecosCinturon} onAbrir={(i) => setAbierto({ zona: 'cinturon', i })} onMover={(de, a) => upd((x) => { const [y] = x.cinturon.items.splice(de, 1); x.cinturon.items.splice(a, 0, y); })} />}
        {capCint > 0 && <BotonAnadir onClick={() => usadosCint >= capCint ? alert(L('El cinturón está lleno.', 'Пояс полон.')) : setAnadir({ zona: 'cinturon' })}>Añadir al cinturón</BotonAnadir>}
      </Seccion>

      {p.equipo.ropa && <SeccionBolsillos />}
      {p.equipo.mochila && <SeccionAtado soltar={soltar} onAbrirDentro={(c, y) => setVerDentro({ c, it: y })} />}
      <SeccionMonedero onPonerBolsa={(r) => setAnadir({ zona: 'equipo', r })} onAbrir={(r) => setAbierto({ zona: 'equipo', r })} />
      <SeccionAlijos />
      <SeccionBiblioteca />

      {abierto && leer(p, abierto) && <ModalItem lugar={abierto} onClose={() => setAbierto(null)} />}
      {verDentro && <ModalDevolver donde="contenedor" it={verDentro.it} onClose={() => setVerDentro(null)} onSacar={(x, n) => sacarDeLista(porId(x, verDentro.c)?.contenido, verDentro.it.id, n)} />}
      {anadir && <ModalAnadir destino={anadir} onClose={() => setAnadir(null)} />}
    </div>
  );
}

/** «+1 CA, +2 Sigilo»: resumen de las mejoras de un objeto. */
export function textoBonos(it: Item): string {
  const op = opcionesBono(HABILIDADES.map((h) => ({ id: h.id, nombre: tr(h.nombre) })));
  return (it.bonos ?? []).map((b) => {
    if (b.donde === 'nota') return b.texto?.trim() ?? '';
    if (b.donde === 'conjuro') return b.conjuro?.nombre ? `✨ ${td(b.conjuro.nombre)}${b.conjuro.cargas ? ` (${b.conjuro.cargas.max} ${L('cargas', 'зар.')})` : ''}` : '';
    if (b.donde.startsWith('comp:hab:') || b.donde.startsWith('comp:salv:') || b.donde.startsWith('pericia:')) { const o = op.find((x) => x.id === b.donde); return o ? L(o.es, o.ru) : ''; }
    if (b.donde.startsWith('comp:')) return b.texto?.trim() ? `${L('Competencia', 'Владение')}: ${b.texto.trim()}` : '';
    const o = op.find((x) => x.id === b.donde);
    const nombre = (o ? L(o.es, o.ru) : b.donde).replace(/\s*\((solo esta arma|todas)\)/, '');
    const pc = porcBono(b), fj = fijoBono(b);
    const num = [b.dado ? (b.dado.startsWith('-') ? b.dado : `+${b.dado}`) : '', pc ? `${pc > 0 ? '+' : ''}${pc}%` : '', fj ? `${fj > 0 ? '+' : ''}${fj}` : ''].filter(Boolean).join(' ') || '+0';
    return `${num} ${nombre}${b.tipo ? ` (${b.tipo.toLowerCase()})` : ''}`;
  }).filter(Boolean).join(', ');
}
/** Antorchas, velas…: lo que le queda en usos (por cuartos) y en minutos (Катя 29-dic). */
const FRAC: Record<number, string> = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
function textoCuartos(it: Item): string | null {
  if (!porCuartos(it)) return null;
  const n = it.gasto?.n ?? 1, q = Math.max(0, Math.min(n, it.queda ?? n));
  const ent = Math.floor(q), fr = Math.round((q - ent) * 4) / 4;
  const num = ent && fr ? `${ent} ${FRAC[fr]}` : fr ? FRAC[fr] : String(ent);
  return L(`${num}/${n} ${n === 1 ? 'uso' : 'usos'} (${Math.round(q * 60)} min)`, `${num}/${n} исп. (${Math.round(q * 60)} мин)`);
}
/**
 * Lo que ve el jugador (Катя 30-dic): la comida que solo se diferencia en los días (o en un mal estado que aún no se nota)
 * sale en UNA línea; el máster ve cada una aparte. Devuelve, por línea, el índice del primero y el objeto como se ve.
 */
const malJugador = (d?: number) => (!d || !malSeVe(d) ? 0 : estaPodrida(d) ? 2 : 1);
/** El máster: buena, en mal estado o podrida (sin días; Катя 30-dic). */
const malMaster = (d?: number) => (!d ? 0 : estaPodrida(d) ? 2 : 1);
function lineasVisibles(items: Item[], indices: number[], ajeno?: boolean): { i: number; it: Item; elegir: () => number }[] {
  const malVisible = ajeno ? malMaster : malJugador;
  const out: { i: number; it: Item; f: string; ids: number[]; elegir: () => number }[] = [];
  for (const i of indices) {
    const y = items[i];
    const f = firmaObjeto({ ...y, dias: undefined, diasMal: malVisible(y.diasMal) || undefined });
    const ya = out.find((x) => x.f === f);
    if (ya) { ya.it = { ...ya.it, cantidad: (ya.it.cantidad || 1) + (y.cantidad || 1), diasMal: Math.max(ya.it.diasMal ?? 0, malVisible(y.diasMal) ? y.diasMal ?? 0 : 0) || undefined }; ya.ids.push(i); }
    else {
      const ids = [i];
      // Varias en la misma línea: al abrirla se coge una al azar (según cuántas hay de cada; Катя 30-dic).
      const elegir = () => { const pesos = ids.map((k) => Math.max(1, items[k].cantidad || 1)); let x = Math.random() * pesos.reduce((a, b) => a + b, 0); for (let k = 0; k < ids.length; k++) { x -= pesos[k]; if (x < 0) return ids[k]; } return ids[ids.length - 1]; };
      out.push({ i, f, ids, elegir, it: { ...y, diasMal: malVisible(y.diasMal) ? y.diasMal : undefined } });
    }
  }
  return out;
}
/** Comida estropeada (Катя 30-dic): el jugador la ve los días 4–5 («en mal estado») y desde el 6.º («podrida»); el máster, siempre, con los días. */
function MalEstado({ dias, it }: { dias: number; it: Item }) {
  // Fuera de una hoja (suelo, alijos) no hay contexto: se ve como lo vería el jugador.
  const ajeno = (useFicha() as ReturnType<typeof useFicha> | undefined)?.ajeno;
  // El máster ve también la comida aún buena: cuántos días lleva y cuántos le quedan (Катя 30-dic).
  if (ajeno && !dias) return comidaDe(it) ? <span className="cant buena-estado"> {L('(en buen estado)', '(свежее)')}</span> : null;
  if (!dias) return null;
  if (ajeno) return <span className="cant mal-estado"> {estaPodrida(dias) ? L('(podrida)', '(гнилое)') : L('(en mal estado)', '(испорчено)')}</span>;
  if (!malSeVe(dias)) return null;
  return <span className="cant mal-estado"> {estaPodrida(dias) ? L('(podrida)', '(гнилое)') : L('(en mal estado)', '(испорчено)')}</span>;
}
const resumenItem = (it: Item, sinTam = false) => <>
  {!!it.canalizadores?.length && <span className="cant canal"> · {it.canalizadores.map((c) => c.clase).join(' · ')}</span>}
  {it.tipo === 'ropa' && it.acorazada && <span className="cant"> {L('acorazada', 'бронированная')}</span>}
  {it.tipo === 'ropa' && !!it.bolsillos?.some((x) => x.oculto) && <span className="cant"> · {L(`${it.bolsillos.filter((x) => x.oculto).length} bolsillo${it.bolsillos.filter((x) => x.oculto).length > 1 ? 's' : ''} oculto${it.bolsillos.filter((x) => x.oculto).length > 1 ? 's' : ''}`, 'потайные карманы')}</span>}
  {it.cantidad > 1 && <span className="cant"> ×{it.cantidad}</span>}
  {it.liquido && <span className="cant"> · 💧 {td(it.liquido.item.nombre)} {it.liquido.usos}/{usosCaben(it)}</span>}
  {(!!it.diasMal || it.dias != null) && <MalEstado dias={it.diasMal ?? 0} it={it} />}
  {textoCuartos(it) && <span className="cant"> · {it.cantidad > 1 && it.queda != null ? L('una empezada: ', 'одна начата: ') : ''}{textoCuartos(it)}{it.cantidad > 1 && it.queda == null ? L(' cada una', ' каждая') : ''}</span>}
  {it.queda != null && (it.gasto?.n ?? 1) === 1 && it.queda < 1 && !!it.detalles?.['Puntos'] && <span className="cant"> · {it.cantidad > 1 ? L('una empezada: ', 'одна начата: ') : ''}{it.queda === 0.5 ? L('queda media', 'осталась половина') : L(`queda ${String(it.queda).replace('.', ',')}`, `осталось ${it.queda}`)}</span>}
  {it.queda != null && (it.gasto?.n ?? 1) > 1 && it.queda < (it.gasto?.n ?? 1) && !!it.detalles?.['Puntos'] && <span className="cant"> · {L(`una empezada (${it.queda}/${it.gasto?.n})`, `начатый (${it.queda}/${it.gasto?.n})`)}</span>}
  {tipoContenedor(it) && !sinTam && <span className="cant"> · {NOMBRE_TAMANO[tamanoDe(it)].toLowerCase()}</span>}
  {!tipoContenedor(it) && !!it.contenido?.length && it.tipo !== 'mochila' && <span className="cant"> · {L(`${it.contenido.reduce((s2, y) => s2 + y.cantidad, 0)} dentro`, `внутри: ${it.contenido.reduce((s2, y) => s2 + y.cantidad, 0)}`)}</span>}
  {esContenedor(it) && <span className="cant"> · 🏹 {it.municion ?? 0}/{CAP_CONTENEDOR}</span>}
  {it.precio && <span className="precio">{it.precio}</span>}
</>;

const nombreCalidad = (it: Item) => { const i = indiceCalidad(it.calidad); return L(CALIDADES[i].es, CALIDADES[i].ru); };
/** Penalizaciones fijas de la mochila puesta (no dependen de lo que lleve). */
function fijasMochila(c: EstadoCarga): string {
  const out: string[] = [];
  if (c.tipo === 'viaje' || (c.tipo === 'explorador' && indiceCalidad(c.mochila?.calidad) < 2)) out.push(L('Desventaja en Sigilo siempre, aunque vaya vacía.', 'Помеха на Скрытность всегда, даже пустой.'));
  if (c.tipo === 'armazon') out.push(L('Desventaja en Sigilo y Acrobacias siempre.', 'Помеха на Скрытность и Акробатику всегда.'));
  if (c.tipo === 'contrabandista') out.push(L('Silenciosa: no sufres la desventaja en Sigilo del nivel Cargado.', 'Бесшумный: нет помехи на Скрытность от уровня «Нагружен».'));
  if (c.tipo === 'morral') out.push(L('Ligero: nunca te penaliza.', 'Лёгкий: никогда не даёт штрафов.'));
  return out.join(' ');
}

/** Barra de huecos: cada tramo de color es un nivel de carga, hasta lo que da la mochila. */
function BarraCarga({ carga }: { carga: EstadoCarga }) {
  const max = Math.max(1, carga.capacidad, carga.usados);
  const pct = (n: number) => `${(n / max) * 100}%`;
  return (
    <div className="barra-carga" title={L(`${carga.usados} huecos usados`, `Занято ячеек: ${carga.usados}`)}>
      {carga.limites.map((h, i) => { const desde = i ? carga.limites[i - 1] : 0; const w = Math.max(0, Math.min(h, carga.capacidad) - Math.min(desde, carga.capacidad)); return w > 0 && <div key={i} className={`zona ${i ? `t${i - 1}` : 'libre'}`} style={{ width: pct(w) }} />; })}
      <div className="relleno" style={{ width: pct(Math.min(carga.usados, max)) }} />
    </div>
  );
}
/** Avisos con el formato de la app (dialogos.tsx): pedir(texto, ok) pregunta Sí / No; info(texto) solo avisa. */
function useAviso() {
  return { nodo: null, pedir: (texto: string | null, ok: () => void) => { if (texto) preguntar(texto, ok); else ok(); }, info: (texto: string) => avisar(texto) };
}
const POR_QUE_CONT = [
  'Si todo es del mismo tipo, se guarda junto y se aprovecha el volumen (pequeño = 20, diminuto = 1; 100 por hueco).',
  'Si mezclas tipos, cada tipo va en sus propios huecos (5 pequeños o 100 diminutos por hueco).',
  'En cofres, cestas y barriles basta la misma categoría (todo armas, todo armaduras…); en bolsas y sacos, mismo tipo y subtipo.',
];
export const POR_QUE_MOCHILA = 'Sueltos en la mochila, solo se apilan objetos idénticos (2 pequeños o 50 diminutos por hueco). Si los metes en un contenedor solo de ese tipo, se aprovecha el volumen.';
/** Botón «¿Por qué?» que despliega la regla. */
export function PorQue({ lineas }: { lineas: string[] }) {
  const [ver, setVer] = useState(false);
  return <>
    <button type="button" className="btn-porque" title={L('¿Por qué?', 'Почему?')} aria-label={L('¿Por qué?', 'Почему?')} aria-expanded={ver} onClick={(e) => { e.stopPropagation(); setVer(!ver); }}>ℹ️</button>
    {ver && <span className="porque-texto">{lineas.map((l) => <span key={l}>{l}</span>)}</span>}
  </>;
}
/** Cuadraditos de huecos (Катя 30-dic): uno por hueco; lleno, rellenado de abajo arriba en proporción, o solo el borde si está libre. */
export function Cubos({ rellenos, titulo, clases }: { rellenos: number[]; titulo: string; clases?: string[] }) {
  return <span className="cubos" title={titulo} aria-label={titulo} role="img">{rellenos.map((f, i) => <span key={i} className={`cubo ${f >= 1 - 1e-9 ? 'lleno' : f > 0 ? 'medio' : 'libre'}${clases?.[i] ? ` ${clases[i]}` : ''}`}><span style={{ height: `${Math.round(Math.max(0, Math.min(1, f)) * 100)}%` }} /></span>)}</span>;
}
const nHuecos = (n: number) => (n === 1 ? L('1 hueco', '1 ячейка') : L(`${n} huecos`, `${n} ячеек`));
const fmtVol = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
/** Cabecera de un contenedor (Катя 30-dic): icono, nombre y sus cuadraditos; debajo, el modo en verde (exclusivo) o amarillo (mezcla) y «¿Por qué?». */
export function VistaContenedor({ c }: { c: Item }) {
  if (c.tipo !== 'contenedor' || esRecipiente(c)) return null;
  const r = resumenContenedor(c);
  const b = bloquesContenedor(c);
  const usados = b.cabecera.filter((f) => f > 0).length;
  const titulo = r.exclusivo ? L(`${fmtVol(r.volUsado)} de ${r.volTotal} de volumen`, `${fmtVol(r.volUsado)} из ${r.volTotal}`) : L(`${usados} de ${b.total} huecos ocupados`, `Занято ${usados} из ${b.total}`);
  return (
    <div className="vista-cont">
      <div className="vc-cabecera"><span>📦 {td(c.nombre)}</span><span className="vc-derecha"><Cubos rellenos={b.cabecera} titulo={titulo} />{r.exclusivo && !r.vacio && <small>{fmtVol(r.volUsado)} / {r.volTotal} vol.</small>}</span></div>
      {r.vacio ? <div className="vc-modo">{L('Vacío', 'Пусто')} <PorQue lineas={POR_QUE_CONT} /></div>
        : r.exclusivo ? <div className="vc-modo verde">✅ {L(`Solo ${r.deQue}: todo junto, se aprovecha el volumen`, `Только ${r.deQue}: всё вместе`)} <PorQue lineas={POR_QUE_CONT} /></div>
          : <div className="vc-modo amarillo">🔀 {L('Mezcla: cada tipo va en sus propios huecos', 'Смесь: каждый тип в своих ячейках')} <PorQue lineas={POR_QUE_CONT} /></div>}
    </div>
  );
}
/**
 * La lista de dentro ES la vista de huecos (Катя 30-dic): un bloque por objeto que ocupa sus huecos (con su tamaño y
 * sus cuadraditos) o por grupo que comparte hueco («Frasco · 2 de 5»), con una línea por objeto. En exclusivo, un bloque.
 * `linea(y, j, extra)` pinta cada objeto (un <li>); `extra` va a la derecha.
 */
function BloquesContenedor({ c, linea }: { c: Item; linea: (y: Item, j: number, extra?: React.ReactNode, elegir?: () => number) => React.ReactNode }) {
  const dentro = c.contenido ?? [];
  const ajeno = (useFicha() as ReturnType<typeof useFicha> | undefined)?.ajeno;
  const lineas = (ids: number[]) => lineasVisibles(dentro, ids, ajeno).map(({ i, it, elegir }) => linea(it, i, undefined, elegir));
  const b = bloquesContenedor(c);
  return <>{b.bloques.map((bl) => {
    if (b.exclusivo) return <li key="ex" className="bloque-h"><ul className="bloque-lineas">{lineas(bl.indices)}</ul></li>;
    if (!bl.grupo) {
      const j = bl.indices[0], y = dentro[j];
      return <li key={y.id} className="bloque-h"><ul className="bloque-lineas">{linea(y, j, <span className="bloque-der">{!tipoContenedor(y) && <small className="tam-gris">{NOMBRE_TAMANO[tamanoDe(y)]}</small>}<Cubos rellenos={bl.rellenos} titulo={L(`Ocupa ${nHuecos(bl.rellenos.length)}`, `Занимает ${bl.rellenos.length}`)} /></span>)}</ul></li>;
    }
    const tit = bl.rellenos.length === 1 ? L(`1 hueco compartido: ${bl.cuantos} de ${bl.caben}`, `1 общая ячейка: ${bl.cuantos} из ${bl.caben}`) : L(`${bl.rellenos.length} huecos compartidos: ${bl.cuantos} de ${bl.caben}`, `${bl.rellenos.length} общих ячеек: ${bl.cuantos} из ${bl.caben}`);
    return <li key={bl.indices.map((j) => dentro[j].id).join()} className="bloque-h grupo">
      <div className="bloque-cab"><span>{td(bl.nombre)} · {bl.cuantos} {L('de', 'из')} {bl.caben}</span><Cubos rellenos={bl.rellenos} titulo={tit} /></div>
      <ul className="bloque-lineas">{lineas(bl.indices)}</ul>
    </li>;
  })}</>;
}

/** Adónde se suelta un objeto arrastrado: otra lista (mochila o cinturón), una posición, o dentro de un contenedor. */
export interface Soltar { deZona: string; de: number; aZona: string; a: number | null; dentro: boolean }
/** Lista de objetos con sus huecos. `limites`: hasta qué hueco llega cada nivel (en el cinturón, solo su capacidad). */
/** Contenedores que se pueden desplegar en la lista (bolsas, sacos, cofres… o lo que lleve algo dentro). */
/** En la mochila (Катя 30-dic): un montón que comparte hueco, «1 de 2» y su cuadradito a medias; lo que ocupa huecos enteros, su tamaño y un cuadradito por hueco. */
const huecoFila = (it: Item, n: number) => {
  const por = porHuecoSuelto(it);
  if (esApilable(it) && !it.bolsa && (it.tipo !== 'contenedor' || !it.contenido?.length)) { const h = Math.max(1, n); return <><small>{it.cantidad} {L('de', 'из')} {por * h}</small><Cubos rellenos={Array.from({ length: h }, (_, k) => Math.max(0, Math.min(1, it.cantidad / por - k)))} titulo={h === 1 ? L(`1 hueco compartido: ${it.cantidad} de ${por}`, `1 общая ячейка: ${it.cantidad} из ${por}`) : L(`${h} huecos: ${it.cantidad} de ${por * h}`, `${h} ячеек`)} /></>; }
  return <>{!tipoContenedor(it) && <small className="tam-gris">{NOMBRE_TAMANO[tamanoDe(it)]}</small>}{n > 0 && <Cubos rellenos={Array(n).fill(1)} titulo={L(`Ocupa ${nHuecos(n)}`, `Занимает ${n}`)} />}</>;
};
const desplegable = (it: Item) => !it.liquido && (it.tipo === 'contenedor' || !!it.contenido?.length);
const CLAVE_ABIERTOS = 'dicetavern.contenedoresAbiertos';
function ListaItems({ items, limites, capacidad, huecos = espaciosItem, onAbrir, onAbrirDentro, mostrarTramos, onMover, onSoltar, zona = '', bajaVel = 0, sinAsa, verHuecos }: { /** Mochila: en cada fila cuánto lleva de lo que cabe en su hueco (Катя 30-dic). */ verHuecos?: boolean; /** Fila de arriba sin asa (el contenedor del equipo: se despliega, pero no se arrastra). */ sinAsa?: boolean; items: Item[]; limites: number[]; capacidad?: number; bajaVel?: number; huecos?: (it: Item) => number; onAbrir: (i: number) => void; onAbrirDentro?: (contenedor: string, it: Item) => void; mostrarTramos?: boolean; onMover?: (de: number, a: number) => void; onSoltar?: (s: Soltar) => void; zona?: string }) {
  // Arrastrar: se coge del asa ⠿ (dedo o ratón). Se puede soltar en la misma lista (ordenar), en la otra (mochila ↔ cinturón),
  // encima de un contenedor (en el centro de su fila se mete dentro; en los bordes, se coloca al lado) o en un contenedor desplegado.
  // Lo de dentro de un contenedor desplegado (zona «dentro:<id>») se arrastra igual: fuera, a otra lista o a otro contenedor.
  const [arrastre, setArrastre] = useState<{ de: number; a: number; dz: string } | null>(null);
  const [abiertos, setAbiertos] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(CLAVE_ABIERTOS) ?? '[]'); } catch { return []; } });
  const alternar = (id: string) => setAbiertos((l) => { const n = l.includes(id) ? l.filter((x) => x !== id) : [...l, id].slice(-30); try { localStorage.setItem(CLAVE_ABIERTOS, JSON.stringify(n)); } catch { /* sin almacenamiento */ } return n; });
  const marcado = useRef<Element | null>(null);
  const destino = useRef<Omit<Soltar, 'deZona' | 'de'> | null>(null);
  const marcar = (el: Element | null, clase: string) => {
    if (marcado.current && (marcado.current !== el || !marcado.current.classList.contains(clase))) marcado.current.classList.remove('destino-dentro', 'destino-lista', 'destino-abajo', 'destino-arriba');
    marcado.current = el; if (el) el.classList.add(clase);
  };
  const calcular = (x: number, y: number, de: number, dz: string) => {
    const el = document.elementFromPoint(x, y);
    const ol = el?.closest('[data-zona]'); const li = el?.closest('li[data-i]');
    if (!ol) { destino.current = null; marcar(null, ''); return; }
    const aZona = ol.getAttribute('data-zona') ?? '';
    const a = li && ol.contains(li) ? Number(li.getAttribute('data-i')) : null;
    const r = li?.getBoundingClientRect();
    const dentro = !!li && a !== null && li.hasAttribute('data-contenedor') && !(aZona === dz && a === de) && !!r && y > r.top + r.height * 0.25 && y < r.bottom - r.height * 0.25;
    destino.current = { aZona, a, dentro };
    if (dentro) marcar(li!, 'destino-dentro');
    else if (aZona !== dz) marcar(ol, 'destino-lista');
    else { marcar(null, ''); if (a !== null && dz === zona) setArrastre({ de, a, dz }); }
  };
  // Al arrastrar cerca del borde de arriba o de abajo de la pantalla, la página se desplaza sola (en el móvil no hay rueda).
  const auto = useRef<{ t: number; y: number; de: number; x: number; dz: string; el: Element | Window } | null>(null);
  const desplazable = (el: Element | null): Element | Window => {
    for (let e = el?.parentElement; e; e = e.parentElement) { const o = getComputedStyle(e).overflowY; if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight) return e; }
    return window;
  };
  const pararAuto = () => { if (auto.current) clearInterval(auto.current.t); auto.current = null; };
  const moverAuto = (x: number, y: number, de: number, dz: string, el: Element) => {
    if (!auto.current) {
      const cont = desplazable(el);
      const t = window.setInterval(() => {
        const a = auto.current; if (!a) return;
        const r = a.el instanceof Window ? { top: 0, bottom: window.innerHeight } : (a.el as Element).getBoundingClientRect();
        const borde = 70, v = a.y < r.top + borde ? -(r.top + borde - a.y) / 3 : a.y > r.bottom - borde ? (a.y - (r.bottom - borde)) / 3 : 0;
        if (!v) return;
        a.el.scrollBy(0, Math.max(-25, Math.min(25, v)));
        calcular(a.x, a.y, a.de, a.dz);
      }, 30);
      auto.current = { t, y, x, de, dz, el: cont };
    }
    auto.current.x = x; auto.current.y = y; auto.current.de = de; auto.current.dz = dz;
  };
  useEffect(() => pararAuto, []);
  const asa = (i: number, dz: string) => (onMover || onSoltar) && (
    <span className="asa-arrastre" title={L('Arrastra para ordenar, pasar a la mochila o al cinturón, o meter en un contenedor', 'Перетащи: упорядочить, переложить или положить в контейнер')}
      onPointerDown={(e) => { e.preventDefault(); (e.target as Element).setPointerCapture(e.pointerId); setArrastre({ de: i, a: i, dz }); destino.current = null; }}
      onPointerMove={(e) => { if (arrastre) { calcular(e.clientX, e.clientY, arrastre.de, arrastre.dz); moverAuto(e.clientX, e.clientY, arrastre.de, arrastre.dz, e.currentTarget); } }}
      onPointerUp={() => {
        pararAuto();
        const d = destino.current, a0 = arrastre;
        marcar(null, ''); setArrastre(null); destino.current = null;
        if (!a0 || !d) return;
        if (d.dentro || d.aZona !== a0.dz) { repetible(() => onSoltar?.({ deZona: a0.dz, de: a0.de, ...d })); return; }
        if (a0.dz === zona && a0.a !== a0.de) onMover?.(a0.de, a0.a);
      }}
      onPointerCancel={() => { pararAuto(); marcar(null, ''); setArrastre(null); }}>⠿</span>
  );
  /** Lo de dentro de un contenedor desplegado. */
  const botonDesplegar = (it: Item) => {
    const abierto = abiertos.includes(it.id);
    return <button type="button" className="desplegar-cont" aria-expanded={abierto} title={abierto ? L('Plegar', 'Свернуть') : L('Ver lo de dentro', 'Показать содержимое')} onClick={() => alternar(it.id)}>{abierto ? '▾' : '▸'}</button>;
  };
  /** Lo de dentro de un contenedor desplegado (los contenedores de dentro también se despliegan). */
  const listaDentro = (c: Item, prof = 0): React.ReactNode => {
    const dz = `dentro:${c.id}`;
    const dentro = c.contenido ?? [];
    return (
      <li className="dentro-contenedor">
        <VistaContenedor c={c} />
        <ol className={`lista-items lista-dentro${dentro.length ? '' : ' vacia'}`} data-zona={dz}>
          {dentro.length === 0 ? <li className="vacio">{L('Vacío: arrastra algo aquí.', 'Пусто: перетащи сюда.')}</li>
            : <BloquesContenedor c={c} linea={(y, j, extra, elegir) => {
              const abre = prof < 6 && desplegable(y) && (y.cantidad || 1) <= 1;
              return (<Fragment key={y.id}>
                <li data-i={j} data-contenedor={admiteObjetos(y) ? '' : undefined} className={arrastre?.dz === dz && arrastre.de === j ? 'arrastrando' : ''}>
                  {asa(j, dz)}
                  {abre && botonDesplegar(y)}
                  <button className="item-boton" onClick={() => onAbrirDentro?.(c.id, elegir ? dentro[elegir()] : y)}>{td(y.nombre)}{resumenItem(y, !!extra)}</button>
                  {extra}
                </li>
                {abre && abiertos.includes(y.id) && listaDentro(y, prof + 1)}
              </Fragment>);
            }} />}
        </ol>
      </li>
    );
  };
  let pos = 0, tramo = 0;
  const ajenoF = (useFicha() as ReturnType<typeof useFicha> | undefined)?.ajeno;
  const cap = capacidad ?? limites[limites.length - 1];
  if (items.length === 0) return <ol className="lista-items vacia" data-zona={zona || undefined}><li className="vacio">{L('Vacío.', 'Пусто.')}</li></ol>;
  // Mochila (Катя 30-dic): el mismo objeto con otro contenido o días comparte hueco: un bloque con una línea por cada uno.
  const grupos: number[][] = [];
  if (verHuecos) {
    const donde = new Map<string, number[]>();
    items.forEach((it, i) => { const k = claveSuelto(it); const g = k ? donde.get(k) : undefined; if (g) g.push(i); else { const n = [i]; grupos.push(n); if (k) donde.set(k, n); } });
  } else items.forEach((_, i) => grupos.push([i]));
  const fila = (it: Item, i: number, clase: string, extra?: React.ReactNode, elegir?: () => number) => {
    const abre = !!onAbrirDentro && desplegable(it) && (it.cantidad || 1) <= 1;
    const abierto = abre && abiertos.includes(it.id);
    return (<Fragment key={it.id}>
      <li data-i={i} data-contenedor={admiteObjetos(it) ? '' : undefined} className={`${clase}${arrastre?.dz === zona && arrastre.de === i ? ' arrastrando' : ''}${arrastre?.dz === zona && arrastre.a === i && arrastre.de !== i ? (arrastre.de < i ? ' destino-abajo' : ' destino-arriba') : ''}`}>
        {!sinAsa && asa(i, zona)}
        {abre && botonDesplegar(it)}
        <button className="item-boton" onClick={() => onAbrir(elegir ? elegir() : i)}>{td(it.nombre)}{resumenItem(it, verHuecos)}</button>
        {extra}
      </li>
      {abierto && listaDentro(it)}
    </Fragment>);
  };
  return (
    <ol className="lista-items" data-zona={zona || undefined}>
      {grupos.map((g) => {
        const lista = g.map((i) => items[i]);
        // Montones del MISMO objeto: cada línea es un pack (un hueco lleno, p. ej. 50 virotes) con sus cuadraditos (Катя 30-dic).
        const firmaP = (y: Item) => y.tipo === 'municion' ? `m:${y.nombre.trim().toLowerCase()}` : firmaObjeto(y);
        if (g.length > 1 && new Set(lista.map(firmaP)).size === 1) return <Fragment key={lista.map((y) => y.id).join()}>{g.map((i) => {
          const y = items[i]; const n1 = huecos(y); pos += n1;
          const niv = mostrarTramos ? limites.findIndex((h) => pos <= h) : -1; const fu = pos > cap;
          const v = niv > 0 ? NIVELES_CARGA[Math.max(0, niv - bajaVel)].velocidad : 0; const t1 = fu ? 99 : v;
          const sp = t1 !== tramo && (fu || v < 0) ? (fu ? L('No cabe', 'Не влезает') : L(`Reducción de velocidad: −${-v} pies`, `Снижение скорости: −${-v} фт`)) : null;
          tramo = t1;
          const cl = fu ? 'sobre t3' : niv > 0 ? `sobre t${niv - 1}` : '';
          return <Fragment key={y.id}>{sp && <li className={`separador-carga ${fu ? 't3' : `t${niv - 1}`}`}>{sp}</li>}{fila(y, i, cl, verHuecos && <span className="hueco-fila">{huecoFila(y, n1)}</span>)}</Fragment>;
        })}</Fragment>;
        const n = g.length > 1 ? huecosSueltos(lista) : huecos(items[g[0]]);
        pos += n;
        const nivel = mostrarTramos ? limites.findIndex((h) => pos <= h) : -1;
        const fuera = pos > cap;
        // Un separador donde empieza cada tramo de penalización (en vez de «−5p» en cada objeto).
        const vel = nivel > 0 ? NIVELES_CARGA[Math.max(0, nivel - bajaVel)].velocidad : 0;
        const t = fuera ? 99 : vel;
        const separador = t !== tramo && (fuera || vel < 0) ? (fuera ? L('No cabe', 'Не влезает') : L(`Reducción de velocidad: −${-vel} pies`, `Снижение скорости: −${-vel} фт`)) : null;
        tramo = t;
        const clase = fuera ? 'sobre t3' : nivel > 0 ? `sobre t${nivel - 1}` : '';
        const sep = separador && <li key={`sep${g[0]}`} className={`separador-carga ${fuera ? 't3' : `t${nivel - 1}`}`}>{separador}</li>;
        if (g.length === 1) return <Fragment key={items[g[0]].id}>{sep}{fila(items[g[0]], g[0], clase, verHuecos && <span className="hueco-fila">{huecoFila(items[g[0]], n)}</span>)}</Fragment>;
        // Si para quien mira todo sale en una sola línea, una fila normal (sin cabecera de grupo).
        const vis = lineasVisibles(items, g, ajenoF);
        if (vis.length === 1) return <Fragment key={lista.map((y) => y.id).join()}>{sep}{fila(vis[0].it, vis[0].i, clase, <span className="hueco-fila">{huecoFila(vis[0].it, n)}</span>, vis[0].elegir)}</Fragment>;
        const total = lista.reduce((s2, y) => s2 + Math.max(1, y.cantidad || 1), 0);
        const por = porHuecoSuelto(lista[0]);
        const rellenos = Array.from({ length: n }, (_, k) => Math.max(0, Math.min(1, total / por - k)));
        return <Fragment key={lista.map((y) => y.id).join()}>{sep}
          <li className={`bloque-h grupo ${clase}`}>
            <div className="bloque-cab"><span>{td(lista[0].nombre)} · {total} {L('de', 'из')} {por * n}</span><Cubos rellenos={rellenos} titulo={n === 1 ? L(`1 hueco compartido: ${total} de ${por}`, `1 общая ячейка: ${total} из ${por}`) : L(`${n} huecos compartidos: ${total} de ${por * n}`, `${n} общих ячеек`)} /></div>
            <ul className="bloque-lineas">{lineasVisibles(items, g, ajenoF).map(({ i, it, elegir }) => fila(it, i, '', undefined, elegir))}</ul>
          </li>
        </Fragment>;
      })}
    </ol>
  );
}

/** Cuánta munición cabe en el cinturón: lo que falta en sus contenedores, en una pila igual y, si hay hueco, en un espacio nuevo. */
function municionQueCabeCinturon(x: Personaje, it: Item): number {
  const pila = x.cinturon.items.find((y) => y.tipo === 'municion' && y.nombre.toLowerCase() === it.nombre.toLowerCase());
  return huecoEnContenedores(x.cinturon.items, it) + (pila ? Math.max(0, PILA_MUNICION_CINTURON - pila.cantidad) : 0) + (cabeCinturon(x, { ...it, cantidad: 1 }) ? PILA_MUNICION_CINTURON : 0);
}
/** Munición al cinturón: primero llena sus aljabas o estuches, luego la pila que ya haya y luego un espacio nuevo. */
/** Al cinturón: la munición llena antes sus contenedores; un contenedor recoge la munición suelta. */
/** El contenedor con ese id; si es un montón de iguales (bolsas vacías), separa uno para meter cosas solo en ese. */
function unoDe(x: Personaje, id: string): Item | null {
  const c = porId(x, id); const l = listaDe(x, id);
  return c && l && (c.cantidad || 1) > 1 ? separarUno(l, c) : c;
}
function alCinturon(x: Personaje, it: Item) {
  if (it.tipo === 'municion') { meterMunicionCinturon(x, it); return; }
  x.cinturon.items.push(it);
  if (esContenedor(it)) recogerSueltas(x.cinturon.items, it);
}
/** Cabe en el cinturón (sin avisar). */
const cabeCinturon = (x: Personaje, it: Item) => { const cap = capacidadCinturon(x); return cap > 0 && cabeTamanoCinturon(it) && espaciosCinturon(x.cinturon.items) + huecosCinturon(it) <= cap; };
/** A la mochila si cabe; si no, al suelo. Devuelve dónde acabó. */
function guardarOSuelo(x: Personaje, it: Item): 'mochila' | 'suelo' {
  if (cabeEnMochila(x, it)) { meterEnMochila(x, it); return 'mochila'; }
  x.suelo = [...(x.suelo ?? []), it];
  return 'suelo';
}
/** Lo que se reemplaza vuelve al sitio del que salió el otro (si cabe), si no a la mochila y, como último recurso, al suelo. */
function devolver(x: Personaje, it: Item, origen: Lugar): 'origen' | 'mochila' | 'suelo' {
  if (origen.zona === 'cinturon' && cabeCinturon(x, it)) { alCinturon(x, it); return 'origen'; }
  if (origen.zona === 'equipo' && !x.equipo[origen.r] && cabeEnRanura(origen.r, it.tipo)) { ponerEnRanura(x, origen.r, it); return 'origen'; }
  return guardarOSuelo(x, it);
}
const avisoSuelo = (n: string) => alert(L(`«${n}» no cabía en la mochila: lo has dejado en el suelo.`, `«${n}» не поместился в рюкзак: он остался на земле.`));

export function ModalItem({ lugar: lugar0, onClose, equiparYa, soloEquipar }: { lugar: Lugar; onClose: () => void; /** Abrir directamente en «Equipar» (desde Combate). */ equiparYa?: boolean; /** Solo preguntar dónde se equipa (sin abrir el objeto). */ soloEquipar?: boolean }) {
  const { p, upd, ajeno: ajenoF, bloqueado } = useFicha();
  // Se sigue el objeto por su id: si cambia de posición (al meter o sacar cosas), sigue abierto el mismo.
  const [idAbierto] = useState(() => leer(p, lugar0)?.id ?? '');
  const lugar = lugarPorId(p, idAbierto) ?? lugar0;
  // El máster también puede robar a sus propios personajes.
  const masterPropio = useSoyMaster(p.id);
  const puedeRobar = ajenoF || masterPropio;
  const botin = useBotin(false);
  /** El máster se lleva el objeto (o parte del montón) a su botín. */
  const robar = async () => {
    let n = it.cantidad;
    if (it.cantidad > 1) {
      const r = prompt(L(`¿Cuántos robas? (1–${it.cantidad})`, `Сколько украсть? (1–${it.cantidad})`), String(it.cantidad));
      if (r === null) return;
      n = Math.max(1, Math.min(it.cantidad, parseInt(r, 10) || 0));
      if (!n) return;
    }
    const robado: Item = { ...structuredClone(it), id: uid(), cantidad: n, robadoA: p.nombre || undefined };
    if (!(await botin.cambiar((l) => [...l, robado]))) return;
    upd((x) => { const y = leer(x, lugar); if (!y) return; if (n >= y.cantidad) quitar(x, lugar); else y.cantidad -= n; });
    onClose();
  };
  const it = leer(p, lugar) ?? ({ id: '', nombre: '', descripcion: '', precio: '', cantidad: 0, tipo: 'otro' } as Item);
  const [equipar, setEquipar] = useState(!!equiparYa);
  const [editar, setEditar] = useState(false);
  const set = (f: (it: Item) => void) => upd((x) => { const y = leer(x, lugar); if (y) f(y); });
  const [reemplazar, setReemplazar] = useState(false);
  const [rellenar, setRellenar] = useState(false);
  const [vaciar, setVaciar] = useState(false);
  const [verMunicion, setVerMunicion] = useState(false);
  // Equipo, cinturón y mochila: todo se puede mover entre sí. Si el sitio está lleno se ofrece reemplazar; el último recurso es el suelo.
  const parte = (d: Destino) => (d.zona !== 'mochila' && it.cantidad > 1 ? 1 : it.cantidad);
  const mover = (d: Destino) => {
    const n = parte(d);
    const pieza = { ...it, cantidad: n };
    if (d.zona === 'equipo') {
      if (!cabeEnRanura(d.r, it.tipo)) { alert(L(`En «${nombreRanura(d.r)}» solo puedes equipar objetos de esa categoría.`, `В слот «${nombreRanura(d.r)}» можно надеть только предметы этой категории.`)); return; }
      if (!okMonedero(p, d, it) || !confirmarDosManos(p, d, lugar, it)) return;
      let fue: string = '';
      upd((x) => { const y = sacarDe(lugar)(x, n); if (!y) return; const prev = ponerEnRanura(x, d.r, y); if (prev && devolver(x, prev, lugar) === 'suelo') fue = prev.nombre; });
      if (fue) avisoSuelo(fue);
      onClose(); return;
    }
    if (d.zona === 'cinturon') {
      if (lugar.zona === 'equipo' && lugar.r === 'cinto') { alert(L('El cinturón no se puede guardar dentro de sí mismo.', 'Пояс нельзя положить в самого себя.')); return; }
      if (!capacidadCinturon(p)) { alert(sinCinturon()); return; }
      if (it.tipo === 'municion') {
        const k = Math.min(it.cantidad, municionQueCabeCinturon(p, it));
        if (!k) { setReemplazar(true); return; }
        upd((x) => { const y = sacarDe(lugar)(x, k); if (y) meterMunicionCinturon(x, y); });
        if (k < it.cantidad) alert(L(`En el cinturón solo caben ${k}: el resto se queda donde estaba.`, `На пояс поместилось только ${k}: остальное осталось на месте.`));
        onClose(); return;
      }
      if (!cabeCinturon(p, pieza)) { setReemplazar(true); return; }
      upd((x) => { const y = sacarDe(lugar)(x, n); if (y) alCinturon(x, y); });
      onClose(); return;
    }
    // Un contenedor lleno que no cabe: se puede dejar parte de su contenido en el suelo hasta que quepa.
    if (!cabeEnMochila(p, pieza) && it.contenido?.length && n >= it.cantidad) {
      if (!confirm(L(`Lleno no cabe en la mochila (${mochilaLlena(p)}). ¿Dejar parte de su contenido en el suelo hasta que quepa? (Si no, ábrelo y saca tú lo que quieras, o elige otro sitio.)`, `Полным не влезает в рюкзак. Оставить часть содержимого на земле, пока не влезет? (Или открой и вынь сам, или выбери другое место.)`))) return;
      upd((x) => {
        const y = sacarDe(lugar)(x, n); if (!y) return;
        while (y.contenido?.length && !cabeEnMochila(x, y)) x.suelo = [...(x.suelo ?? []), y.contenido.pop()!];
        if (cabeEnMochila(x, y)) meterEnMochila(x, y); else x.suelo = [...(x.suelo ?? []), y];
      });
      onClose(); return;
    }
    // A la mochila: si no cabe, pregunta si lo dejas en el suelo.
    if (!cabeEnMochila(p, pieza)) {
      if (!confirm(L(`${mochilaLlena(p)}\n\n¿Dejar «${it.nombre}» en el suelo?`, `${mochilaLlena(p)}\n\nОставить «${it.nombre}» на земле?`))) return;
      upd((x) => { const y = sacarDe(lugar)(x, n); if (y) x.suelo = [...(x.suelo ?? []), y]; });
      onClose(); return;
    }
    upd((x) => { const y = sacarDe(lugar)(x, n); if (y) meterEnMochila(x, y); });
    onClose();
  };
  const [usar, setUsar] = useState(false);
  const [recargar, setRecargar] = useState(false);
  const [fabricar, setFabricar] = useState(false);
  const [vender, setVender] = useState(false);
  const [dejar, setDejar] = useState(false);
  const [tirarN, setTirarN] = useState<number | null>(null);
  if (usar) return <ModalUsar id={idAbierto} donde={lugar.zona === 'equipo' ? (lugar.r === 'manoHabil' || lugar.r === 'manoTorpe' ? 'mano' : 'equipo') : lugar.zona} onClose={() => { setUsar(false); if (!porId(p, idAbierto)) onClose(); }} />;
  if (!it.id || it.id !== idAbierto) return null;
  if (it.bolsa) return <ModalBolsa lugar={lugar} onClose={onClose} />;
  if (recargar) return <ModalRecargar id={it.id} onClose={() => setRecargar(false)} />;
  if (fabricar) return <ModalFabricar toolId={it.id} onClose={() => setFabricar(false)} />;
  if (soloEquipar) return (
    <Modal titulo={L(`¿Dónde equipas «${td(it.nombre)}»?`, `Куда надеть «${td(it.nombre)}»?`)} onClose={onClose}>
      <div className="lista-opciones">
        {RANURAS_EQUIPO.filter((r) => cabeEnRanura(r.id, it.tipo) && (!r.id.startsWith('monedero') || esBolsaMonedero(it))).map((r) => <button key={r.id} className="btn" onClick={() => mover({ zona: 'equipo', r: r.id })}>{r.icono} {tr(r.nombre)}{p.equipo[r.id] ? L(` (cambia ${p.equipo[r.id]!.nombre})`, ` (заменит «${p.equipo[r.id]!.nombre}»)`) : ''}</button>)}
      </div>
    </Modal>
  );
  return (
    <Modal titulo={nombreConCanales(it, td(it.nombre))} onClose={onClose}
      pie={<div className="acciones-item">
        {tieneUsar(it) && <button className="btn primario" onClick={() => setUsar(true)}>{L('Usar', 'Использовать')}</button>}
        {it.detalles?.['Fabricar'] && <button className="btn" onClick={() => setFabricar(true)}>🔨 {L('Fabricar', 'Изготовить')}</button>}
        {(estaRota(it) || estaDesafinado(it)) && <button className="btn" onClick={() => {
          const pc = precioReparar(it);
          if (!confirm(L(`${estaRota(it) ? 'Reparar' : 'Afinar'} «${it.nombre}» cuesta el 75 % de su precio: ${textoPC(pc)}. ¿Pagar?`, `Починить за ${textoPC(pc)}?`))) return;
          if (!simular(p, (x) => pagar(x, pc))) { alert(L('No te llega el dinero.', 'Не хватает денег.')); return; }
          upd((x) => { if (pagar(x, pc)) reparar(x, it.id); });
          registrarPago(textoPC(pc), `${estaRota(it) ? 'reparar' : 'afinar'} ${it.nombre}`);
        }}>🔧 {estaRota(it) ? L('Reparar', 'Починить') : L('Afinar', 'Настроить')} ({textoPC(precioReparar(it))})</button>}
        {usaCombustible(it) && <button className="btn" onClick={() => setRecargar(true)}>🛢️ {L(`Recargar aceite (${it.queda ?? 0}/6 h)`, `Заправить масло (${it.queda ?? 0}/6 ч)`)}</button>}
        {lugar.zona !== 'equipo' && <button className="btn" onClick={() => setEquipar(true)}>{L('Equipar', 'Надеть')}{it.tipo === 'mochila' ? ` (${tiemposMochila(it).poner})` : ''}</button>}
        {lugar.zona === 'equipo' && (lugar.r === 'manoHabil' || lugar.r === 'manoTorpe') && <button className="btn" onClick={() => mover({ zona: 'equipo', r: lugar.r === 'manoHabil' ? 'manoTorpe' : 'manoHabil' })}>{lugar.r === 'manoHabil' ? L('✋ A la mano torpe', '✋ В другую руку') : L('✋ A la mano hábil', '✋ В ведущую руку')}{(() => { const o = p.equipo[lugar.r === 'manoHabil' ? 'manoTorpe' : 'manoHabil']; return o ? L(` (cambia ${o.nombre})`, ` (заменит «${o.nombre}»)`) : ''; })()}</button>}
        {lugar.zona !== 'cinturon' && !(lugar.zona === 'equipo' && lugar.r === 'cinto') && <button className="btn" onClick={() => mover({ zona: 'cinturon' })}>{L('Al cinturón', 'На пояс')}</button>}
        {lugar.zona !== 'mochila' && <button className="btn" onClick={() => mover({ zona: 'mochila' })}>{lugar.zona === 'equipo' ? L('Quitar del equipo (a la mochila)', 'Снять (в рюкзак)') : L('A la mochila', 'В рюкзак')}{lugar.zona === 'equipo' && it.tipo === 'mochila' ? ` (${tiemposMochila(it).quitar})` : ''}</button>}
        <button className="btn" onClick={() => setDejar(true)}>🪨 {L('Tirar o dejar en alijo', 'Бросить или в тайник')}</button>
        {puedeRobar && <button className="btn robar" onClick={robar}>🫳 {L('Robar', 'Украсть')}</button>}
        <button className="btn vender" onClick={() => setVender(true)}>{L('Vender', 'Продать')}</button>
        <button className="btn peligro" onClick={() => { if (it.cantidad > 1) { setTirarN(it.cantidad); return; } if (confirm(L(`¿Tirar ${it.nombre}?${it.tipo === 'mochila' && (lugar.zona === 'equipo' ? p.mochila.length : it.contenido?.length) ? ' Se pierde también todo lo que lleva dentro.' : ''}`, `Выбросить «${it.nombre}»?${it.tipo === 'mochila' && (lugar.zona === 'equipo' ? p.mochila.length : it.contenido?.length) ? ' Всё содержимое тоже пропадёт.' : ''}`))) { upd((x) => { quitar(x, lugar); }); onClose(); } }}>{L('Tirar', 'Выбросить')}</button>
      </div>}>
      {it.liquido && <>
        <p className="nota"><strong>💧 {td(it.liquido.item.nombre)}</strong> · {it.liquido.usos}/{usosCaben(it)} {L('usos', 'исп.')}</p>
        <ListaDatos datos={datosObjeto(it.liquido.item)} />
        {it.liquido.item.descripcion && <TextoLargo texto={it.liquido.item.descripcion} />}
        <p className="nota pequena">{L('Recipiente', 'Сосуд')}: {td(it.nombre)}</p>
      </>}
      <ListaDatos datos={datosObjeto(it)} />
      {it.descripcion && <TextoLargo texto={it.descripcion} />}
      <BloqueCanales it={it} sacar={() => (x) => sacarDe(lugar)(x, 1)} onUnido={onClose} />
      <div className="rejilla-campos">
        <Etiqueta texto="Nombre"><input className="campo" value={it.nombre} onChange={(e) => set((y) => { y.nombre = e.target.value; })} /></Etiqueta>
        <Etiqueta texto="Cantidad"><Numero valor={it.cantidad} min={1} max={maxEn(it, lugar.zona)} set={(n) => set((y) => { y.cantidad = Math.min(n, maxEn(y, lugar.zona)); })} /></Etiqueta>
        <Etiqueta texto="Precio (si lo sabes)"><input className="campo" value={it.precio} placeholder="p. ej. 25po" onChange={(e) => set((y) => { y.precio = e.target.value; })} /></Etiqueta>
        {!it.tipoM && !it.bolsa && <SelectorTamano it={it} set={(t) => set((y) => { y.tamano = t; y.propio = true; })} />}
        {!it.bolsa && <SelectorTipo it={it} fija={lugar.zona === 'equipo' && !!TIPO_RANURA[lugar.r]} set={(n) => set((y) => { Object.assign(y, n); })} />}
      </div>
      {it.tipo === 'arma' && <AtributosArma it={it} />}
      {it.tipo === 'municion' && <SelectorRecuperable it={it} set={(f) => set((y) => { f(y); y.propio = true; })} />}
      {lugar.zona === 'equipo' && TIPO_RANURA[lugar.r] && <p className="nota pequena">{L('Para cambiarle la categoría, quítatelo primero del equipo.', 'Чтобы сменить категорию, сначала сними предмет.')}</p>}
      {editar ? <>
        {tieneEditor(it.tipo) && <EditorObjeto it={it} set={(f) => set((y) => { f(y); y.propio = true; })} />}
        <EditorBonos it={it} set={(f) => set((y) => { f(y); y.propio = true; })} />
      </> : <>
        {it.bonos?.length ? <p className="mejoras-item">✨ {textoBonos(it)}</p> : null}
        <button className="btn pequeno" onClick={() => setEditar(true)}>✎ {tieneEditor(it.tipo) ? L('Editar daño, propiedades, mejoras (+1 a la CA, al daño…)', 'Изменить урон, свойства, бонусы (+1 к КД, урону…)') : L('Editar mejoras (+1 a la CA, al daño, a una salvación…)', 'Изменить бонусы (+1 к КД, урону, спасброску…)')}</button>
      </>}
      {esContenedor(it) && (
        <div className="municion">
          <span>🏹 {L('Munición dentro', 'Внутри')}: <strong>{it.municion ?? 0}/{CAP_CONTENEDOR}</strong>{it.municion ? ` (${td(nombreMunicion(it))})` : ''}</span>
          <button className="btn" onClick={() => setRellenar(true)}>{L('Rellenar', 'Пополнить')}</button>
          {(it.municion ?? 0) > 0 && <button className="btn" onClick={() => setVaciar(true)}>{L('Vaciar', 'Высыпать')}</button>}
          {(it.municion ?? 0) > 0 && <button className="btn" onClick={() => setVerMunicion(true)}>ℹ️ {L('Ver / editar munición', 'Боеприпасы: смотреть / изменить')}</button>}
        </div>
      )}
      {verMunicion && <ModalMunicionDentro lugar={lugar} onClose={() => setVerMunicion(false)} />}
      {rellenar && <ModalRellenar contId={it.id} onClose={() => setRellenar(false)} />}
      {vaciar && <ModalVaciar contId={it.id} onClose={() => setVaciar(false)} />}
      {(admiteObjetos(it) || esRecipiente(it)) && <BloqueContenido it={it} monedero={lugar.zona === 'equipo' && (lugar.r === 'monedero' || lugar.r === 'monedero2')} />}
      {(() => { const h = lugar.zona === 'cinturon' ? huecosCinturon(it) : espaciosItem(it); return lugar.zona === 'equipo' ? <p className="nota">{L('Puesto: no cuenta para la carga.', 'Надето: в груз не считается.')}{it.tipo === 'mochila' ? L(` Lleva dentro ${p.mochila.length} objeto${p.mochila.length === 1 ? '' : 's'}: si te la quitas, van con ella.`, ` Внутри предметов: ${p.mochila.length}; если снять, они останутся в нём.`) : ''}</p>
        : <p className="nota">{L(`Ocupa ${h} hueco${h > 1 ? 's' : ''}${esContenedor(it) ? ', con su munición dentro' : ''}.`, `Занимает ячеек: ${h}${esContenedor(it) ? ', вместе с боеприпасами' : ''}.`)}{it.contenido?.length ? L(` Lleva dentro ${it.contenido.length} objeto${it.contenido.length === 1 ? '' : 's'}.`, ` Внутри предметов: ${it.contenido.length}.`) : ''}</p>; })()}
      <Etiqueta texto="Descripción"><Texto multilinea filas={4} valor={it.descripcion} set={(v) => set((y) => { y.descripcion = v; })} /></Etiqueta>
      {vender && <ModalVender lugar={lugar} onClose={() => setVender(false)} onVendido={onClose} />}
      {equipar && (
        <Modal titulo="¿Dónde lo equipas?" onClose={() => setEquipar(false)}>
          <div className="lista-opciones">
            {RANURAS_EQUIPO.filter((r) => cabeEnRanura(r.id, it.tipo) && (!r.id.startsWith('monedero') || esBolsaMonedero(it))).map((r) => <button key={r.id} className="btn" onClick={() => mover({ zona: 'equipo', r: r.id })}>{r.icono} {tr(r.nombre)}{p.equipo[r.id] ? L(` (cambia ${p.equipo[r.id]!.nombre})`, ` (заменит «${p.equipo[r.id]!.nombre}»)`) : ''}</button>)}
          </div>
        </Modal>
      )}
      {reemplazar && (() => {
        const n = parte({ zona: 'cinturon' });
        const pieza = { ...it, cantidad: n };
        const cap = capacidadCinturon(p), usados = espaciosCinturon(p.cinturon.items);
        const opciones = p.cinturon.items.map((b, j) => ({ b, j })).filter(({ b }) => usados - huecosCinturon(b) + huecosCinturon(pieza) <= cap);
        const cambiar = (j: number) => {
          let fue = '';
          upd((x) => { const y = sacarDe(lugar)(x, n); if (!y) return; const [b] = x.cinturon.items.splice(j, 1); alCinturon(x, y); if (b && devolver(x, b, lugar) === 'suelo') fue = b.nombre; });
          if (fue) avisoSuelo(fue);
          setReemplazar(false); onClose();
        };
        return (
          <Modal titulo={L('El cinturón está lleno', 'Пояс полон')} onClose={() => setReemplazar(false)}>
            <p className="nota">{L(`No cabe «${it.nombre}» (${usados}/${cap} espacios). ¿Por cuál lo cambias? Lo que saques irá ${lugar.zona === 'equipo' ? 'a donde estaba este objeto si puede, si no' : ''} a la mochila (o al suelo si no cabe).`, `«${it.nombre}» не помещается (${usados}/${cap}). На что заменить? Убранное пойдёт ${lugar.zona === 'equipo' ? 'на место этого предмета, если можно, иначе' : ''} в рюкзак (или на землю).`)}</p>
            <div className="lista-opciones">
              {opciones.map(({ b, j }) => <button key={b.id} className="btn" onClick={() => cambiar(j)}>⇄ {td(b.nombre)}{b.cantidad > 1 ? ` ×${b.cantidad}` : ''}</button>)}
              {!opciones.length && <p className="nota">{L('Ni quitando un objeto cabría.', 'Не поместится, даже если убрать один предмет.')}</p>}
              {lugar.zona !== 'mochila' && <button className="btn" onClick={() => { setReemplazar(false); mover({ zona: 'mochila' }); }}>🎒 {L('Mejor a la mochila', 'Лучше в рюкзак')}</button>}
              <button className="btn" onClick={() => { upd((x) => { const y = sacarDe(lugar)(x, n); if (y) x.suelo = [...(x.suelo ?? []), y]; }); setReemplazar(false); onClose(); }}>🪨 {L('Dejarlo en el suelo', 'Оставить на земле')}</button>
            </div>
          </Modal>
        );
      })()}
      {dejar && <ModalDejar it={it} sacar={sacarDe(lugar)} onClose={() => { setDejar(false); onClose(); }} />}
      {tirarN !== null && <Modal titulo={L(`Tirar: ${td(it.nombre)}`, `Выбросить: ${td(it.nombre)}`)} onClose={() => setTirarN(null)}
        pie={<button className="btn peligro" onClick={() => { const k = Math.max(1, Math.min(it.cantidad, tirarN)); upd((x) => { sacarDe(lugar)(x, k); }); setTirarN(null); if (k >= it.cantidad) onClose(); }}>{L(`Tirar ${Math.max(1, Math.min(it.cantidad, tirarN))}`, `Выбросить ${Math.max(1, Math.min(it.cantidad, tirarN))}`)}</button>}>
        <p className="nota">{L('Se pierden (no van al suelo). Para dejarlos en el suelo o en un alijo, usa «Tirar o dejar en alijo».', 'Пропадут насовсем. Чтобы оставить на полу или в тайнике — «Бросить или в тайник».')}</p>
        <Etiqueta texto={L(`Cuántos (de ${it.cantidad})`, `Сколько (из ${it.cantidad})`)}><Numero valor={Math.max(1, Math.min(it.cantidad, tirarN))} min={1} max={it.cantidad} set={setTirarN} /></Etiqueta>
      </Modal>}
    </Modal>
  );
}

// ------------------------------------------------------------ Canalizadores (v1.3)
/** Canalizadores de este objeto: el suelto (interruptor Activo y «Unir a un objeto») o los unidos a él. */
function BloqueCanales({ it, sacar, onUnido }: { it: Item; sacar: () => (x: Personaje) => Item | null; onUnido: () => void }) {
  const { p, upd } = useFicha();
  const [unir, setUnir] = useState(false);
  const suelto = claseCanal(it);
  const vistos = canalesDe(p).filter((c) => (suelto ? c.id === it.id : !c.suelto && c.item.id === it.id));
  if (!vistos.length) return null;
  const estado = (c: typeof vistos[number]) => c.activo && c.equipado ? <span className="exito">✨ {L('Funciona: cuenta como foco.', 'Работает: считается фокусировкой.')}</span>
    : !c.activo ? <span className="nota">{L('No está activo (solo funciona 1 de cada clase).', 'Не активен (работает только 1 каждого вида).')}</span>
    : <span className="aviso-suave">{c.suelto ? L('No funciona: tiene que estar en una mano.', 'Не работает: должен быть в руке.') : L('No funciona: el objeto tiene que estar equipado (en las manos o en su hueco).', 'Не работает: предмет должен быть надет (в руках или в своём слоте).')}</span>;
  const candidatos: Item[] = [];
  if (suelto) cadaItem(p, (y) => { if (y.id !== it.id && !claseCanal(y) && !candidatos.some((z) => z.id === y.id) && y.tipo !== 'consumible') candidatos.push(y); });
  return (
    <div className="bloque-canales">
      {vistos.map((c) => (
        <div key={c.id} className="fila-canal">
          <label className="casilla"><input type="checkbox" checked={c.activo} onChange={(e) => upd((x) => activarCanal(x, c.id, e.target.checked))} /> 🔮 <strong>{c.clase}</strong> · {L('Activo', 'Активен')}</label>
          {estado(c)}
        </div>
      ))}
      {suelto && <button className="btn" onClick={() => setUnir(true)}>🔗 {L('Unir a un objeto', 'Прикрепить к предмету')}</button>}
      {unir && (
        <Modal titulo={L(`Unir ${suelto} a…`, `Прикрепить: ${suelto}`)} onClose={() => setUnir(false)}>
          <p className="nota">{L('El objeto lo mostrará junto a su nombre y no cambia de tamaño. Si el objeto se pierde, se vende o se destruye, el canalizador se va con él.', 'Предмет покажет его рядом с названием, размер не меняется. Если предмет потерян, продан или уничтожен, канал пропадает вместе с ним.')}</p>
          {!candidatos.length ? <p className="nota">{L('No llevas ningún otro objeto.', 'Других предметов нет.')}</p> : <div className="lista-opciones">
            {candidatos.map((y) => <button key={y.id} className="btn" onClick={() => { upd((x) => { const c = sacar()(x); const host = porId(x, y.id); const l = host ? listaDe(x, y.id) : null; if (c && host) unirCanal(l ? separarUno(l, host) : host, c); }); setUnir(false); onUnido(); }}>{nombreConCanales(y, td(y.nombre))}</button>)}
          </div>}
        </Modal>
      )}
    </div>
  );
}

/** Con qué característica ataca y hace daño el arma (Auto = la que toca por reglas). No se cambia a menudo: va aquí y no en Combate. */
function AtributosArma({ it }: { it: Item }) {
  const { p, upd } = useFicha();
  const { auto } = bonoArma(p, it);
  const elegido = p.atrArmas?.[it.id] ?? {};
  return (
    <div className="atr-arma">
      {(['ataque', 'dano'] as const).map((k) => (
        <label key={k}>{k === 'ataque' ? L('Ataque con', 'Атака от') : L('Daño con', 'Урон от')}
          <select className="campo" value={elegido[k] ?? ''} onChange={(e) => upd((x) => {
            const v = e.target.value as Atributo | '';
            const actual = { ...(x.atrArmas?.[it.id] ?? {}) };
            if (v) actual[k] = v; else delete actual[k];
            x.atrArmas = { ...(x.atrArmas ?? {}), [it.id]: actual };
          })}>
            <option value="">{L('Auto', 'Авто')} ({T(RU_ATRIBUTOS, auto)})</option>
            {ATRIBUTOS.map((a) => <option key={a} value={a}>{T(RU_ATRIBUTOS, a)}</option>)}
          </select>
        </label>
      ))}
    </div>
  );
}

/** La munición que hay dentro de un contenedor: ver sus datos y cambiarla (nombre, recuperable, mejoras, descripción). */
function ModalMunicionDentro({ lugar, onClose }: { lugar: Lugar; onClose: () => void }) {
  const { p, upd } = useFicha();
  const cont = leer(p, lugar);
  const mun = municionDentro(cont);
  const [editar, setEditar] = useState(false);
  if (!cont || !mun) return null;
  const set = (f: (m: Item) => void) => upd((x) => {
    const c = leer(x, lugar); if (!c) return;
    const m = structuredClone(municionDentro(c)!); f(m); m.propio = true;
    c.municionItem = { ...m, id: '', cantidad: 1 }; c.municionDe = m.nombre;
  });
  return (
    <Modal titulo={`${td(mun.nombre)} · ${cont.municion ?? 0}/${CAP_CONTENEDOR}`} onClose={onClose}>
      <p className="nota pequena">{L(`Dentro de «${cont.nombre}». Los cambios valen para toda la munición de este contenedor.`, `Внутри «${cont.nombre}». Изменения касаются всех боеприпасов в этом контейнере.`)}</p>
      {mun.detalles && <ListaDatos datos={mun.detalles} />}
      <Etiqueta texto="Nombre"><input className="campo" value={mun.nombre} onChange={(e) => set((m) => { m.nombre = e.target.value; })} /></Etiqueta>
      <SelectorRecuperable it={mun} set={set} />
      {editar ? <EditorBonos it={mun} set={set} /> : <>
        {mun.bonos?.length ? <p className="mejoras-item">✨ {textoBonos(mun)}</p> : null}
        <button className="btn pequeno" onClick={() => setEditar(true)}>✎ {L('Editar mejoras (+1 al ataque, al daño…)', 'Изменить бонусы (+1 к атаке, урону…)')}</button>
      </>}
      <Etiqueta texto="Descripción"><Texto multilinea filas={4} valor={mun.descripcion} set={(v) => set((m) => { m.descripcion = v; })} /></Etiqueta>
    </Modal>
  );
}

function ModalVender({ lugar, onClose, onVendido }: { lugar: Lugar; onClose: () => void; onVendido: () => void }) {
  const { p, upd } = useFicha();
  const it = leer(p, lugar)!;
  const precio = leerPrecio(it.precio);
  const [cant, setCant] = useState(it.cantidad);
  const [moneda, setMoneda] = useState<Moneda>(precio?.moneda ?? 'PO');
  const [txt, setTxt] = useState(precio ? String(Math.floor(precio.cantidad * cant)) : '');
  const total = parseInt(txt, 10);
  const ok = !isNaN(total) && total >= 0 && cant >= 1 && cant <= it.cantidad;
  const cambiarCant = (c: number) => { setCant(c); if (precio) setTxt(String(Math.floor(precio.cantidad * c))); };
  const vender = () => {
    if (!ok) return;
    const donde = simular(p, (x) => { const y = leer(x, lugar); if (!y) return null; if (cant >= y.cantidad) quitar(x, lugar); else y.cantidad -= cant; return recibir(x, [{ m: moneda, n: total }]); });
    upd((x) => {
      const y = leer(x, lugar); if (!y) return;
      if (cant >= y.cantidad) quitar(x, lugar); else y.cantidad -= cant;
      recibir(x, [{ m: moneda, n: total }]);
    });
    avisoMonedas(donde);
    onClose(); onVendido();
  };
  return (
    <Modal titulo={`${L('Vender', 'Продать')} ${td(it.nombre)}`} onClose={onClose}
      pie={<button className="btn primario" disabled={!ok} onClick={vender}>{L('Vender', 'Продать')}{ok ? L(` por ${total} ${moneda}`, ` за ${total} ${moneda}`) : ''}</button>}>
      <div className="rejilla-campos">
        {it.cantidad > 1 && <Etiqueta texto={L(`Cuántos (tienes ${it.cantidad})`, `Сколько (есть ${it.cantidad})`)}><Numero valor={cant} min={1} max={it.cantidad} set={cambiarCant} /></Etiqueta>}
        <Etiqueta texto="Te pagan"><input className="campo" inputMode="numeric" value={txt} onChange={(e) => setTxt(e.target.value.replace(/\D/g, ''))} placeholder="0" /></Etiqueta>
        <Etiqueta texto="Moneda"><select className="campo" value={moneda} onChange={(e) => setMoneda(e.target.value as Moneda)}>{MONEDAS.map((m) => <option key={m} value={m}>{m} · {T(RU_MONEDAS, NOMBRE_MONEDA[m])}</option>)}</select></Etiqueta>
      </div>
      <p className="nota">{precio ? L(`Precio de la ficha: ${it.precio}${cant > 1 ? ' cada uno' : ''}. Cambia la cifra si el mercader paga otra cosa.`, `Цена в листе: ${it.precio}${cant > 1 ? ' за штуку' : ''}. Измени сумму, если торговец платит иначе.`) : L('Este objeto no tiene precio: escribe lo que te paguen.', 'У предмета нет цены: впиши, сколько заплатили.')}</p>
      <p className="nota">{L('Las monedas van a tu Monedero; lo que no quepa, a la mochila y luego al suelo.', 'Монеты пойдут в кошелёк; что не влезет — в рюкзак, потом на землю.')}</p>
    </Modal>
  );
}

function ModalBolsa({ lugar, onClose }: { lugar: Lugar; onClose: () => void }) {
  const { p, upd, ajeno } = useFicha();
  const puedeRobar = useSoyMaster(p.id) || ajeno;
  const botin = useBotin(false);
  const [dejarB, setDejarB] = useState(false);
  const it = leer(p, lugar)!;
  const [txtRobo, setTxtRobo] = useState(String(it.bolsa!.cantidad));
  const nRobo = parseInt(txtRobo, 10);
  const okRobo = !isNaN(nRobo) && nRobo > 0 && nRobo <= it.bolsa!.cantidad;
  /** El máster se lleva todo el saco o solo parte de las monedas. */
  const robarBolsa = async () => {
    if (!okRobo) return;
    const m = it.bolsa!.moneda;
    if (!(await botin.cambiar((l) => [...l, { ...bolsaMonedas(m, nRobo), robadoA: p.nombre || undefined }]))) return;
    upd((x) => {
      const y = leer(x, lugar); if (!y?.bolsa) return;
      y.bolsa.cantidad -= nRobo;
      if (y.bolsa.cantidad <= 0) quitar(x, lugar);
      else { y.nombre = `Bolsa de ${NOMBRE_MONEDA[m].toLowerCase()} (${y.bolsa.cantidad} ${m})`; y.descripcion = `Una bolsa con ${y.bolsa.cantidad} ${m}. Ocupa un espacio en la mochila.`; }
    });
    onClose();
  };
  const b = it.bolsa!;
  const iguales = [...p.mochila, ...p.cinturon.items].filter((y) => y.bolsa?.moneda === b.moneda).length;
  const hueco = Math.max(0, MAX_MONEDAS - p.monedas[b.moneda]);
  const maxSacar = Math.min(b.cantidad, hueco);
  const [txt, setTxt] = useState(String(maxSacar));
  const n = parseInt(txt, 10);
  const ok = !isNaN(n) && n > 0 && n <= maxSacar;
  const sacar = () => {
    if (!ok) return;
    upd((x) => {
      const y = leer(x, lugar); if (!y?.bolsa) return;
      x.monedas[b.moneda] += n;
      y.bolsa.cantidad -= n;
      if (y.bolsa.cantidad <= 0) quitar(x, lugar);
      else { y.nombre = `Bolsa de ${NOMBRE_MONEDA[b.moneda].toLowerCase()} (${y.bolsa.cantidad} ${b.moneda})`; y.descripcion = `Una bolsa con ${y.bolsa.cantidad} ${b.moneda}. Ocupa un espacio en la mochila.`; }
    });
    onClose();
  };
  return (
    <Modal titulo={td(it.nombre)} onClose={onClose}
      pie={<div className="acciones-item">
        {!ajeno && <button className="btn primario" disabled={!ok} onClick={sacar}>{L('Pasar a mis monedas', 'Переложить в мои монеты')}</button>}
        <button className="btn" onClick={() => setDejarB(true)}>🪨 {L('Tirar o dejar en alijo', 'Бросить или в тайник')}</button>
        {puedeRobar && <button className="btn robar" disabled={!okRobo} onClick={robarBolsa}>🫳 {okRobo && nRobo === b.cantidad ? L('Robar toda la bolsa', 'Украсть весь кошель') : L(`Robar ${okRobo ? nRobo : ''} ${b.moneda}`, `Украсть ${okRobo ? nRobo : ''} ${b.moneda}`)}</button>}
        {lugar.zona === 'mochila' && <button className="btn" onClick={() => { if (!cabe(p, it, { zona: 'cinturon' }, lugar)) return; upd((x) => { const y = quitar(x, lugar); if (y) poner(x, y, { zona: 'cinturon' }); }); onClose(); }}>{L('Al cinturón', 'На пояс')}</button>}
        {lugar.zona === 'cinturon' && <button className="btn" onClick={() => { if (!cabe(p, it, { zona: 'mochila' }, lugar)) return; upd((x) => { const y = quitar(x, lugar); if (y) poner(x, y, { zona: 'mochila' }); }); onClose(); }}>{L('A la mochila', 'В рюкзак')}</button>}
        <button className="btn peligro" onClick={() => { if (confirm(L(`¿Eliminar esta bolsa con ${b.cantidad} ${b.moneda}?`, `Удалить кошель с ${b.cantidad} ${b.moneda}?`))) { upd((x) => { quitar(x, lugar); }); onClose(); } }}>{L('Eliminar bolsa', 'Удалить кошель')}</button>
        {iguales > 1 && <button className="btn peligro" onClick={() => {
          if (!confirm(L(`¿Eliminar las ${iguales} bolsas de ${NOMBRE_MONEDA[b.moneda].toLowerCase()} (${b.moneda})?`, `Удалить все кошели (${iguales}) с ${b.moneda}?`))) return;
          upd((x) => { x.mochila = x.mochila.filter((y) => y.bolsa?.moneda !== b.moneda); x.cinturon.items = x.cinturon.items.filter((y) => y.bolsa?.moneda !== b.moneda); });
          onClose();
        }}>{L(`Eliminar las ${iguales} de ${b.moneda}`, `Удалить все ${iguales} (${b.moneda})`)}</button>}
      </div>}>
      <p>{L('Dentro hay', 'Внутри')} <strong>{b.cantidad} {b.moneda}</strong>. {L(`En tu bolsa de ${NOMBRE_MONEDA[b.moneda].toLowerCase()} tienes`, `В основном кошеле (${T(RU_MONEDAS, NOMBRE_MONEDA[b.moneda]).toLowerCase()}):`)} {p.monedas[b.moneda]}/{MAX_MONEDAS}.</p>
      {ajeno ? (
        <Etiqueta texto={L(`Cuántas robas (máx. ${b.cantidad})`, `Сколько украсть (макс. ${b.cantidad})`)}><input className="campo" inputMode="numeric" value={txtRobo} onChange={(e) => setTxtRobo(e.target.value.replace(/\D/g, ''))} /></Etiqueta>
      ) : maxSacar === 0 ? <p className="error">{L(`Tu bolsa de ${b.moneda} está llena. Gasta o convierte monedas primero.`, `Кошель ${b.moneda} полон. Сначала потрать или обменяй монеты.`)}</p> : (
        <>
          <Etiqueta texto={L(`Cuántas sacas (máx. ${maxSacar})`, `Сколько достать (макс. ${maxSacar})`)}><input className="campo" inputMode="numeric" value={txt} onChange={(e) => setTxt(e.target.value.replace(/\D/g, ''))} /></Etiqueta>
          {ok && <p className="formula-grande">{p.monedas[b.moneda]} + {n} = <strong>{p.monedas[b.moneda] + n} {b.moneda}</strong></p>}
        </>
      )}
      {dejarB && <ModalDejar it={it} sacar={sacarDe(lugar)} onClose={() => { setDejarB(false); onClose(); }} />}
    </Modal>
  );
}

function ModalAnadir({ destino, onClose }: { destino: Destino; onClose: () => void }) {
  const { p, upd, ajeno: ajenoF } = useFicha();
  const [pagando, setPagando] = useState<{ coste: number; que: string; poner: (x: Personaje) => void } | null>(null);
  const masterPropio = useSoyMaster(p.id);
  const botin = useBotin(!!ajenoF || masterPropio);
  /** El máster da un objeto de su botín al jugador. */
  const dar = async (it: Item) => {
    if (!cabe(p, it, destino)) return;
    if (!(await botin.cambiar((l) => l.filter((x) => x.id !== it.id)))) return;
    const { robadoA: _r, ...limpio } = it; // a quién se robó solo lo ve el máster en su botín
    upd((x) => poner(x, { ...limpio, id: uid() }, destino));
    onClose();
  };
  const [base, setBase] = useState<ObjetoBase[] | null>(null);
  const [borrador, setBorrador] = useState<Item | null>(null);
  /** Objeto de la base elegido (para cambiarle la calidad). */
  const [elegido, setElegido] = useState<ObjetoBase | null>(null);
  const [liquido, setLiquido] = useState<ObjetoBase | null>(null);
  /** Canalizador que se añade con el objeto (v1.3: «Añadir extra»). */
  const [extra, setExtra] = useState<ClaseCanal | ''>('');
  /** Objeto creado ahora (no sale de la base): al añadirlo se guarda en la biblioteca de la partida. */
  const [nuevo, setNuevo] = useState(false);
  const { biblioteca } = useAlijos();
  const deBiblioteca: ObjetoBase[] = visiblesBiblioteca(biblioteca?.items).map((it) => ({ nombre: it.nombre, descripcion: it.descripcion, precio: it.precio, tipo: it.tipo, categoria: L('📚 Biblioteca de la partida', '📚 Библиотека партии'), detalles: it.detalles, maxPorEspacio: it.maxPorEspacio, item: it }));
  useEffect(() => { cargarObjetos().then(setBase); }, []);
  const sueltos = destino.zona === 'equipo' ? [...p.mochila.map((it, i) => ({ it, l: { zona: 'mochila' as const, i } })), ...p.cinturon.items.map((it, i) => ({ it, l: { zona: 'cinturon' as const, i } }))].filter(({ it }) => !it.bolsa && cabeEnRanura(destino.r, it.tipo)) : [];
  /** Hueco que solo acepta una categoría (yelmo, anillo…): el objeto nuevo será de esa categoría. */
  const tipoFijo = destino.zona === 'equipo' ? TIPO_RANURA[destino.r] : undefined;
  const nombreDestino = destino.zona === 'equipo' ? tr(RANURAS_EQUIPO.find((r) => r.id === destino.r)!.nombre) : destino.zona === 'mochila' ? L('la mochila', 'рюкзак') : L('el cinturón', 'пояс');

  if (liquido && base) return <ModalComprarLiquido o={liquido} base={base} destino={destino} onClose={onClose} />;
  if (pagando) return <ModalPagar precio={pagando.coste} que={pagando.que} alPagar={pagando.poner} onClose={onClose} />;
  if (borrador) return (
    <Modal titulo={L(`Añadir a ${nombreDestino}`, `Добавить: ${nombreDestino}`)} onClose={onClose}
      pie={<div className="fila-botones">{[true, false].map((comprar) => { const b0: Item = { ...borrador, cantidad: destino.zona === 'mochila' ? borrador.cantidad : 1 }; const coste = precioPC(b0.precio) * (b0.cantidad || 1) + (extra && !claseCanal(b0) ? precioPC(PRECIO_CANAL[extra]) * (b0.cantidad || 1) : 0); return comprar && !coste ? null : <button key={String(comprar)} className={`btn ${comprar ? 'primario' : ''}`} disabled={!borrador.nombre.trim()} onClick={() => {
        // Катя 29-dic: en cualquier hueco, lo nuevo se compra (paga su precio) o se añade gratis (encontrado).
        if (comprar && valorParaPagar(p) < coste) { alert(textoNoLlega(p, coste)); return; }
        const b: Item = { ...b0 };
        if (!cabe(p, b, destino)) return;
        // Canalizador suelto: activo si no hay otro activo de su clase. «Añadir extra»: va unido al objeto y se suma su precio.
        const cl = claseCanal(b);
        if (cl) b.activo = debeActivarse(p, cl);
        if (extra && !cl) {
          b.canalizadores = [...(b.canalizadores ?? []), { id: uid(), clase: extra, activo: debeActivarse(p, extra) }];
          const total = precioPC(b.precio) + precioPC(PRECIO_CANAL[extra]);
          if (total) b.precio = textoPC(total).replace(/\s+/g, '');
        }
        // Los objetos creados (o editados) se marcan «propio» y van solos a la biblioteca de la partida.
        const final = nuevo || b.bonos?.length ? { ...b, propio: true } : b;
        // Comprar: se abre la ventana de pago del Monedero para elegir con qué se paga (Катя 29-dic).
        if (comprar) { setPagando({ coste, que: td(b.nombre), poner: (x) => poner(x, final, destino) }); return; }
        upd((x) => { poner(x, final, destino); });
        onClose();
      }}>{comprar ? L(`🪙 Comprar (${textoPC(coste)})`, `🪙 Купить (${textoPC(coste)})`) : L('🎁 Añadir gratis', '🎁 Добавить бесплатно')}</button>; })}</div>}>
      <ListaDatos datos={['arma', 'armadura', 'escudo'].includes(borrador.tipo) ? datosCarga(borrador) : datosObjeto(borrador)} />
      <div className="rejilla-campos">
        <Etiqueta texto="Nombre"><input className="campo" value={borrador.nombre} onChange={(e) => setBorrador({ ...borrador, nombre: e.target.value })} /></Etiqueta>
        <Etiqueta texto="Cantidad"><Numero valor={destino.zona === 'mochila' ? borrador.cantidad : 1} min={1} max={destino.zona === 'mochila' ? 999 : 1} set={(n) => setBorrador({ ...borrador, cantidad: n })} /></Etiqueta>
        <Etiqueta texto="Precio (si lo sabes)"><input className="campo" value={borrador.precio} placeholder="p. ej. 25po" onChange={(e) => setBorrador({ ...borrador, precio: e.target.value })} /></Etiqueta>
        <SelectorTipo it={borrador} fija={!!tipoFijo} set={setBorrador} />
        {!borrador.tipoM && <SelectorTamano it={borrador} set={(t) => setBorrador({ ...borrador, tamano: t })} />}
        {!borrador.tipoM && <Etiqueta texto={L('Subtipo', 'Подтип')}><input className="campo" value={borrador.subtipo ?? ''} placeholder={L('p. ej. Daga, Gema, Poción', 'напр. Кинжал, Самоцвет')} onChange={(e) => setBorrador({ ...borrador, subtipo: e.target.value })} /></Etiqueta>}
      </div>
      {elegido?.calidades && elegido.calidades.length > 1 && (
        <Etiqueta texto={L('Calidad', 'Качество')}>
          <div className="segmentado">
            {elegido.calidades.map((c) => <button key={c.id} type="button" className={(borrador.calidad ?? elegido.calidad) === c.id ? 'activo' : ''} onClick={() => setBorrador({ ...itemDeBase({ ...elegido, calidad: c.id }, borrador.id, borrador.cantidad), nombre: borrador.nombre === elegido.nombre ? elegido.nombre : borrador.nombre, calidad: c.id })}>{c.nombre} · {c.precio}</button>)}
          </div>
        </Etiqueta>
      )}
      {!claseCanal(borrador) && borrador.tipo !== 'consumible' && (
        <Etiqueta texto={L('Añadir extra', 'Добавить дополнение')}>
          <select className="campo" value={extra} onChange={(e) => setExtra(e.target.value as ClaseCanal | '')}>
            <option value="">{L('Ninguno', 'Нет')}</option>
            {CLASES_CANAL.map((c) => <option key={c} value={c}>{c} (+{PRECIO_CANAL[c]})</option>)}
          </select>
          {extra && <small className="nota">{L(`Precio: ${borrador.precio || '0'} + ${PRECIO_CANAL[extra]}. Va unido al objeto (no cambia su tamaño).`, `Цена: ${borrador.precio || '0'} + ${PRECIO_CANAL[extra]}.`)}</small>}
        </Etiqueta>
      )}
      {borrador.tipo === 'arma' && <AtributosArma it={borrador} />}
      {borrador.tipo === 'municion' && <SelectorRecuperable it={borrador} set={(f) => setBorrador((b) => { if (!b) return b; const y = structuredClone(b); f(y); return y; })} />}
      <EditorObjeto it={borrador} set={(f) => setBorrador((b) => { if (!b) return b; const y = structuredClone(b); f(y); return y; })} />
      <EditorBonos it={borrador} set={(f) => setBorrador((b) => { if (!b) return b; const y = structuredClone(b); f(y); return y; })} />
      <Etiqueta texto="Descripción"><Texto multilinea filas={5} valor={borrador.descripcion} set={(v) => setBorrador((b) => b && { ...b, descripcion: v })} placeholder="Qué hace, cuánto cura, cuánto daño…" /></Etiqueta>
    </Modal>
  );

  return (
    <Modal titulo={L(`Añadir a ${nombreDestino}`, `Добавить: ${nombreDestino}`)} onClose={onClose}>
      {(ajenoF || masterPropio) && (
        <>
          <h4>👑 {L('Tu botín de máster', 'Твоя добыча мастера')}</h4>
          {botin.error ? <p className="error">{botin.error}</p> : !botin.items ? <p className="nota">{L('Cargando…', 'Загрузка…')}</p>
            : botin.items.length === 0 ? <p className="nota">{L('Vacío. Roba algo desde el inventario de un jugador (botón «Robar»).', 'Пусто. Укради что-нибудь из инвентаря игрока (кнопка «Украсть»).')}</p>
            : <div className="lista-opciones">{botin.items.map((it) => <button key={it.id} className="btn" onClick={() => dar(it)}>{nombreBotin(it)}{it.robadoA && <small className="robado-a"> · {L('de', 'у')} {it.robadoA}</small>}</button>)}</div>}
          {sueltos.length === 0 && <h4>{L('Nuevo objeto', 'Новый предмет')}</h4>}
        </>
      )}
      {sueltos.length > 0 && (
        <>
          <h4>{L('De tu inventario', 'Из инвентаря')}</h4>
          <div className="lista-opciones">
            {sueltos.map(({ it, l }) => <button key={it.id} className="btn" onClick={() => { if (moverParte(p, upd, it, l, destino)) onClose(); }}>{nombreConLiquido(it)}{it.cantidad > 1 ? ` ×${it.cantidad}` : ''} <small>({l.zona === 'mochila' ? L('mochila', 'рюкзак') : L('cinturón', 'пояс')})</small></button>)}
          </div>
          <h4>{L('Nuevo objeto', 'Новый предмет')}</h4>
        </>
      )}
      {!base ? <p>{L('Cargando base de objetos…', 'Загружаю базу предметов…')}</p> : (
        <Buscador<ObjetoBase>
          items={[...deBiblioteca, ...base]} texto={(o) => [o.nombre, o.subtipo, o.detalles?.['Peligro']?.split(' ')[0]].filter(Boolean).join(' · ')} placeholder="Busca el objeto…" crear={L('objeto', 'предмет')}
          filtro={(o) => (!tipoFijo || o.tipo === tipoFijo) && (destino.zona !== 'equipo' || (destino.r !== 'monedero' && destino.r !== 'monedero2') || /^bolsa( grande)?$/i.test(o.subtipo ?? o.nombre))}
          render={(o) => <span className="res-conjuro"><strong>{o.item ? '📚 ' : ''}{td(o.nombre)}</strong><small>{td(o.categoria)}{nombreTamano(o) ? ` · ${nombreTamano(o)}` : ''}{o.precio ? ` · ${o.precio}` : ''}{o.detalles?.['Daño'] ? ` · ${o.detalles['Daño']}` : ''}{o.detalles?.['Clase de armadura'] ? ` · ${L('CA', 'КД')} ${o.detalles['Clase de armadura']}` : ''}</small></span>}
          onElegir={(o) => { if (typeof o !== 'string' && !o.item && esLiquidoBase(o)) { setLiquido(o); return; } setNuevo(typeof o === 'string'); setElegido(typeof o === 'string' || o.item ? null : o); setBorrador(typeof o === 'string'
            ? conTipo({ id: uid(), nombre: o, descripcion: '', precio: '', cantidad: 1, tipo: 'otro', tamano: 'mediano' }, tipoFijo ?? 'otro')
            : o.item ? { ...structuredClone(o.item), id: uid(), cantidad: 1 }
            : itemDeBase(o, uid())); }}
        />
      )}
    </Modal>
  );
}

// ------------------------------------------------------------ Monedero (monedas como objetos)
/** Lo que pasaría (en una copia de la hoja): upd aplica el cambio más tarde y no devuelve nada. */
const simular = <T,>(p: Personaje, f: (x: Personaje) => T): T => f(structuredClone(p));
function avisoMonedas(d: { monedero: number; mochila: number; suelo: number } | null) {
  if (!d || (!d.mochila && !d.suelo)) return;
  alert(L(`No todo cabía en el Monedero: ${[d.monedero && `${d.monedero} en el Monedero`, d.mochila && `${d.mochila} sueltas en la mochila`, d.suelo && `${d.suelo} en el suelo`].filter(Boolean).join(', ')}.`,
    `В кошелёк влезло не всё: ${[d.monedero && `${d.monedero} в кошельке`, d.mochila && `${d.mochila} в рюкзаке`, d.suelo && `${d.suelo} на земле`].filter(Boolean).join(', ')}.`));
}

function SeccionMonedero({ onPonerBolsa, onAbrir }: { onPonerBolsa: (r: 'monedero' | 'monedero2') => void; onAbrir: (r: 'monedero' | 'monedero2') => void }) {
  const { p } = useFicha();
  const [modal, setModal] = useState<'recibir' | 'pagar' | 'convertir' | null>(null);
  const total = valorTotalPC(p);
  const cuenta = contarMonedas(p);
  const bolsa1 = p.equipo.monedero, bolsa2 = p.equipo.monedero2;
  const fila = (r: 'monedero' | 'monedero2', b: Item | null | undefined) => (
    <li key={r} className="ranura">
      <span className="ranura-icono">👛</span>
      <div className="ranura-cuerpo">
        <small>{r === 'monedero' ? L('Bolsa', 'Мешочек') : L('Segunda bolsa', 'Второй мешочек')}</small>
        {b ? <>
          <button className="item-boton" onClick={() => onAbrir(r)}>{td(b.nombre)}<span className="precio">{String(Math.round(unidadesDentro(b) * 10) / 10).replace('.', ',')}/{capacidadU(b)} vol.</span></button>
          {(b.contenido ?? []).length > 0 && <small className="nota pequena">{b.contenido!.map((y) => `${y.cantidad} ${td(y.nombre).toLowerCase()}`).join(' · ')}</small>}
        </> : <button className="btn enlace" onClick={() => onPonerBolsa(r)}>+ {L('Poner una bolsa', 'Положить мешочек')}</button>}
      </div>
    </li>
  );
  return (
    <Seccion titulo="Monedero" extra={<span className="contador-limite">{textoPC(total)}</span>}>
      <p className="nota">{L('Las monedas son objetos: van en el Monedero (hasta 2 bolsas que entre las dos no pasen de 500 de volumen, solo con riquezas; no cuenta para la carga) o donde las guardes. Cada moneda tiene ½ de volumen: en una bolsa de 100 caben 200.', 'Монеты — это предметы: лежат в кошельке (1 большой мешок или 1–2 мешочка, только ценности; в груз не считается) или там, куда их положишь. В мешочек влезает 100, в большой — 200.')}</p>
      <ul className="ranuras">
        {fila('monedero', bolsa1)}
        {(bolsa2 || (bolsa1 && capacidadU(bolsa1) < MAX_MONEDERO)) && fila('monedero2', bolsa2)}
      </ul>
      <p className="nota">{L('Total que llevas', 'Всего с собой')}: <strong>{textoPC(total)}</strong>{MONEDAS_OBJ.some((x) => cuenta[x.m]) ? ` (${MONEDAS_OBJ.filter((x) => cuenta[x.m]).map((x) => `${cuenta[x.m]} ${x.m}`).join(', ')})` : ''}</p>
      <div className="fila-botones">
        <button className="btn" onClick={() => setModal('recibir')}>💰 {L('Recibir monedas', 'Получить монеты')}</button>
        <button className="btn" disabled={!total} onClick={() => setModal('pagar')}>🪙 {L('Pagar', 'Заплатить')}</button>
        {bolsasMonedero(p).some((b) => (b.contenido ?? []).some((y) => infoMoneda(y))) && <button className="btn" onClick={() => setModal('convertir')}>⇄ {L('Convertir', 'Обменять')}</button>}
      </div>
      {modal === 'recibir' && <ModalRecibir onClose={() => setModal(null)} />}
      {modal === 'pagar' && <ModalPagar onClose={() => setModal(null)} />}
      {modal === 'convertir' && <ModalConvertirBolsa onClose={() => setModal(null)} />}
    </Seccion>
  );
}

function ModalRecibir({ onClose }: { onClose: () => void }) {
  const { p, upd } = useFicha();
  const [n, setN] = useState<Record<string, string>>({});
  const lista = MONEDAS_OBJ.map((x) => ({ m: x.m, n: parseInt(n[x.m] ?? '', 10) || 0 })).filter((x) => x.n > 0);
  const guardar = () => { avisoMonedas(simular(p, (x) => recibir(x, lista))); upd((x) => { recibir(x, lista); }); onClose(); };
  return (
    <Modal titulo={L('Recibir monedas', 'Получить монеты')} onClose={onClose} pie={<button className="btn primario" disabled={!lista.length} onClick={guardar}>{L('Guardar', 'Сохранить')}</button>}>
      <div className="rejilla-campos">
        {[...MONEDAS_OBJ].reverse().map((x) => <Etiqueta key={x.m} texto={`${x.nombre} (${x.m} · ${x.precio})`}><input className="campo" inputMode="numeric" value={n[x.m] ?? ''} placeholder="0" onChange={(e) => setN({ ...n, [x.m]: e.target.value.replace(/\D/g, '') })} /></Etiqueta>)}
      </div>
      <p className="nota">{L('Van primero al Monedero; lo que no quepa, suelto a la mochila (50 por hueco) y, si tampoco, al suelo.', 'Сначала в кошелёк; что не влезет — в рюкзак (50 на ячейку), а если и там нет места — на землю.')}</p>
    </Modal>
  );
}

/**
 * Pagar (Катя 29-dic): eliges cuántas de cada moneda y qué gemas o joyas del Monedero das, sabiendo cuántas llevas.
 * Con precio (una compra): dice si llega, cuánto falta o el cambio (vuelve en monedas al Monedero), y al pagar hace `alPagar`.
 */
export function ModalPagar({ onClose, precio, que, alPagar, despues }: { onClose: () => void; precio?: number; que?: string; alPagar?: (x: Personaje) => void; despues?: () => void }) {
  const { p, upd } = useFicha();
  // Катя 29-dic: monedas, gemas y joyas de cada sitio (Monedero primero), y eliges la combinación.
  const fuentes = fuentesPago(p);
  const [el, setEl] = useState<Record<string, number>>({});
  const total = valorEleccion(p, el);
  const mal = fuentes.find((f) => (el[f.it.id] ?? 0) > f.it.cantidad);
  const llega = precio === undefined ? total > 0 : total >= precio;
  const ok = llega && !mal;
  const hacer = () => {
    const r = simular(p, (x) => pagarCon(x, el, precio));
    if (r?.error) { alert(r.error); return; }
    upd((x) => { const rr = pagarCon(x, el, precio); if (!rr.error) alPagar?.(x); });
    if (r && !r.error) {
      const con = fuentes.filter((f) => (el[f.it.id] ?? 0) > 0).map((f) => `${el[f.it.id]} ${td(f.it.nombre)}`).join(', ');
      registrarPago(textoPC(precio ?? total), que, [con && `con ${con}`, r.cambio > 0 && `cambio ${textoPC(r.cambio)}`].filter(Boolean).join('; '));
    }
    if (r && r.cambio > 0) { alert(L(`Pagado. Te devuelven ${textoPC(r.cambio)} de cambio.`, `Оплачено. Сдача: ${textoPC(r.cambio)}.`)); if (r.donde) avisoMonedas(r.donde); }
    despues?.();
    onClose();
  };
  /** Rellena con lo que la app calcula mejor; luego puedes cambiarlo y pagar. */
  const automatico = () => {
    if (precio === undefined) return;
    if (valorParaPagar(p) < precio) { alert(textoNoLlega(p, precio)); return; }
    setEl(propuestaPago(p, precio));
  };
  const grupos = [...new Set(fuentes.map((f) => f.donde))];
  return (
    <Modal titulo={que ? L(`Pagar: ${que}`, `Оплата: ${que}`) : L('Pagar', 'Заплатить')} onClose={onClose}
      pie={<div className="fila-botones">
        {precio !== undefined && <button className="btn" onClick={automatico} title={L('Rellena con lo que la app calcula mejor; luego puedes cambiarlo antes de pagar.', 'Заполнит само; потом можно поправить.')}>⚡ {L('Automático', 'Автоматически')}</button>}
        <button className="btn primario" disabled={!ok} onClick={hacer}>{L('Pagar', 'Заплатить')}{total > 0 ? ` ${textoPC(total)}` : ''}</button>
      </div>}>
      {precio !== undefined && <p className="total-pagar">{L('Precio', 'Цена')}: <strong>{textoPC(precio)}</strong></p>}
      {precio !== undefined && valorParaPagar(p) < precio && <p className="error">{textoNoLlega(p, precio)}</p>}
      {!fuentes.length ? <p className="nota">{L('No llevas monedas ni riquezas.', 'Нет ни монет, ни ценностей.')}</p> : (
        <table className="tabla-pagar">
          <thead><tr><th></th><th>{L('Tienes', 'Есть')}</th><th>{L('Das', 'Даёшь')}</th></tr></thead>
          <tbody>{grupos.map((g) => (
            <Fragment key={g}>
              <tr className="grupo-pagar"><td colSpan={3}>{g.startsWith('Monedero') ? '👛' : '🎒'} {g}</td></tr>
              {fuentes.filter((f) => f.donde === g).map((f) => (
                <tr key={f.it.id} className={(el[f.it.id] ?? 0) > f.it.cantidad ? 'malo' : ''}>
                  <td>{infoMoneda(f.it) ? '🪙' : '💎'} {td(f.it.nombre)} <small>({f.pc ? textoPC(f.pc) : L('sin precio', 'без цены')})</small></td>
                  <td>{f.it.cantidad}</td>
                  <td><input className="campo" inputMode="numeric" value={el[f.it.id] ? String(el[f.it.id]) : ''} placeholder="0" disabled={!f.pc}
                    onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, ''), 10); setEl((o) => ({ ...o, [f.it.id]: isNaN(n) ? 0 : Math.min(n, f.it.cantidad) })); }} /></td>
                </tr>
              ))}
            </Fragment>
          ))}</tbody>
        </table>
      )}
      <p className="total-pagar">{L('Das', 'Даёшь')}: <strong>{total > 0 ? textoPC(total) : '—'}</strong>
        {precio !== undefined && total > 0 && (total < precio ? <span className="error"> · {L(`falta ${textoPC(precio - total)}`, `не хватает ${textoPC(precio - total)}`)}</span> : total > precio ? <span> · {L(`cambio ${textoPC(total - precio)}`, `сдача ${textoPC(total - precio)}`)}</span> : <span> · {L('justo', 'ровно')}</span>)}</p>
      <p className="nota pequena">{L('Automático tira primero del Monedero. El cambio vuelve en monedas al Monedero.', 'Сначала из кошелька; сдача — монетами в кошелёк.')}</p>
    </Modal>
  );
}

function ModalConvertirBolsa({ onClose }: { onClose: () => void }) {
  const { p, upd } = useFicha();
  const bolsas = bolsasMonedero(p);
  const [bi, setBi] = useState(0);
  const b = bolsas[bi] ?? bolsas[0];
  const hay = MONEDAS_OBJ.filter((x) => (b?.contenido ?? []).some((y) => infoMoneda(y)?.m === x.m));
  const [de, setDe] = useState<Moneda>(hay[0]?.m ?? 'PC');
  const [a, setA] = useState<Moneda>('PO');
  const [txt, setTxt] = useState('');
  const n = parseInt(txt, 10) || 0;
  const hacer = () => {
    const err = simular(p, (x) => { const bb = bolsasMonedero(x)[bi]; return bb ? convertirEn(bb, de, a, n) : 'Sin bolsa.'; });
    if (err) { alert(err); return; }
    upd((x) => { const bb = bolsasMonedero(x)[bi]; if (bb) convertirEn(bb, de, a, n); });
    onClose();
  };
  return (
    <Modal titulo={L('Convertir monedas', 'Обменять монеты')} onClose={onClose} pie={<button className="btn primario" disabled={n <= 0 || de === a} onClick={hacer}>{L('Convertir', 'Обменять')}</button>}>
      {bolsas.length > 1 && <Etiqueta texto={L('Bolsa', 'Мешочек')}><select className="campo" value={bi} onChange={(e) => setBi(+e.target.value)}>{bolsas.map((x, i) => <option key={x.id} value={i}>{i + 1}. {td(x.nombre)}</option>)}</select></Etiqueta>}
      <div className="rejilla-campos">
        <Etiqueta texto={L('De', 'Из')}><select className="campo" value={de} onChange={(e) => setDe(e.target.value as Moneda)}>{hay.map((x) => <option key={x.m} value={x.m}>{x.m} · {x.nombre} ({(b?.contenido ?? []).find((y) => infoMoneda(y)?.m === x.m)?.cantidad})</option>)}</select></Etiqueta>
        <Etiqueta texto={L('A', 'В')}><select className="campo" value={a} onChange={(e) => setA(e.target.value as Moneda)}>{MONEDAS_OBJ.map((x) => <option key={x.m} value={x.m}>{x.m} · {x.nombre}</option>)}</select></Etiqueta>
        <Etiqueta texto={L('Cuántas', 'Сколько')}><input className="campo" inputMode="numeric" value={txt} placeholder="0" onChange={(e) => setTxt(e.target.value.replace(/\D/g, ''))} /></Etiqueta>
      </div>
      {n > 0 && de !== a && (() => {
        const d = MONEDAS_OBJ.find((x) => x.m === de)!, h = MONEDAS_OBJ.find((x) => x.m === a)!;
        const tiene = (b?.contenido ?? []).find((y) => infoMoneda(y)?.m === de)?.cantidad ?? 0;
        const exacto = (n * d.pc) % h.pc === 0;
        return <p className={`resultado-convertir${!exacto || n > tiene ? ' error' : ''}`}>{n > tiene ? L(`Solo tienes ${tiene} de ${d.nombre.toLowerCase()} en esta bolsa.`, `Есть только ${tiene}.`)
          : exacto ? <>{L('Resultado', 'Итог')}: {n} {d.nombre.toLowerCase()} → <strong>{(n * d.pc) / h.pc} {h.nombre.toLowerCase()}</strong></> : L(`${n} de ${d.nombre.toLowerCase()} no dan un número exacto de ${h.nombre.toLowerCase()}.`, 'Не делится нацело.')}</p>;
      })()}
      <p className="nota">{L('Se cambian dentro de la misma bolsa, según su valor (100 PC = 1 PO). Si el resultado no cabe, te avisa.', 'Обмен внутри одного мешочка по стоимости (100 ММ = 1 ЗМ). Если не влезет — предупредит.')}</p>
    </Modal>
  );
}

// ------------------------------------------------------------ Elegir un objeto suelto (mochila o cinturón)
/** De dónde se coge algo: mochila, cinturón, dentro de un contenedor, el suelo local o un alijo (o el suelo compartido) de la partida. */
type Suelto = { it: Item; l: { zona: 'mochila' | 'cinturon'; i: number } | { zona: 'dentro'; c: string; id: string } | { zona: 'sueloLocal'; id: string } | { zona: 'alijo'; a: string; id: string }; donde?: string };
const avisoPeticion = (it: Item, e: Enganche) => L(`«${td(it.nombre)}» no es lo pensado para el enganche ${nombreEnganche(e)}: se lo he pedido al máster. Se atará cuando diga que sí.`, `«${td(it.nombre)}» — не для этого крепления: запрос отправлен мастеру.`);
function ModalElegirSuelto(props: Parameters<typeof ElegirSueltoBase>[0] & { /** También lo de dentro de bolsas y cofres, el suelo y los alijos (Катя 30-dic: bolsillos). */ ampliado?: boolean }) {
  return props.ampliado ? <ElegirSueltoAmpliado {...props} /> : <ElegirSueltoBase {...props} />;
}
/**
 * Con lo de dentro de los contenedores, el suelo y los alijos (necesita la partida: solo se carga al abrir).
 * Катя 30-dic: en desplegables (Mochila, Cinturón, Suelo, cada alijo) y cada cofre o bolsa, desplegable dentro.
 */
function ElegirSueltoAmpliado({ titulo, motivo, onElegir, onClose }: Parameters<typeof ElegirSueltoBase>[0]) {
  const { p } = useFicha();
  const { suelo, alijos } = useAlijos();
  const vale = (it: Item) => !it.bolsa && !motivo({ ...it, cantidad: 1 });
  const boton = (s: Suelto) => <button key={s.it.id} className="btn" onClick={() => onElegir(s)}>{nombreConLiquido(s.it)}{s.it.cantidad > 1 ? ` ×${s.it.cantidad}` : ''}</button>;
  /** Un objeto: botón si cabe y, si lleva cosas dentro, un desplegable con ellas. null si no hay nada que elegir. */
  const nodo = (it: Item, l: Suelto['l'], prof: number): React.ReactNode => {
    const dentro = !esRecipiente(it) && prof < 6 ? (it.contenido ?? []).map((y) => nodo(y, { zona: 'dentro', c: it.id, id: y.id }, prof + 1)).filter(Boolean) : [];
    const b = vale(it) ? boton({ it, l }) : null;
    if (!dentro.length) return b;
    return <Fragment key={it.id}>{b}<details className="elegir-grupo"><summary>📦 {td(it.nombre)}</summary><div className="lista-opciones">{dentro}</div></details></Fragment>;
  };
  const grupo = (clave: string, nombre: string, hijos: React.ReactNode[], abierto = false) => {
    const h = hijos.filter(Boolean);
    return h.length ? <details key={clave} className="elegir-grupo" open={abierto}><summary>{nombre} <small>({h.length})</small></summary><div className="lista-opciones">{h}</div></details> : null;
  };
  const equipados = Object.values(p.equipo).filter((y): y is Item => !!y && y.tipo !== 'mochila' && !!y.contenido?.length);
  const grupos = [
    grupo('mochila', L('🎒 Mochila', '🎒 Рюкзак'), p.mochila.map((it, i) => nodo(it, { zona: 'mochila', i }, 0)), true),
    grupo('cinturon', L('🪢 Cinturón', '🪢 Пояс'), p.cinturon.items.map((it, i) => nodo(it, { zona: 'cinturon', i }, 0))),
    grupo('equipo', L('🧥 Equipo', '🧥 Снаряжение'), equipados.map((it) => { const d = (it.contenido ?? []).map((y) => nodo(y, { zona: 'dentro', c: it.id, id: y.id }, 1)).filter(Boolean); return d.length ? <details key={it.id} className="elegir-grupo"><summary>📦 {td(it.nombre)}</summary><div className="lista-opciones">{d}</div></details> : null; })),
    grupo('suelo', L('⬇️ Suelo', '⬇️ Пол'), [...(p.suelo ?? []).map((y) => (vale(y) ? boton({ it: y, l: { zona: 'sueloLocal', id: y.id } }) : null)), ...(suelo?.items ?? []).map((y) => (vale(y) ? boton({ it: y, l: { zona: 'alijo', a: suelo!.id, id: y.id } }) : null))]),
    ...(alijos ?? []).map((a) => grupo(a.id, `🗃️ ${a.nombre}`, a.items.map((y) => (vale(y) ? boton({ it: y, l: { zona: 'alijo', a: a.id, id: y.id } }) : null)))),
  ].filter(Boolean);
  return (
    <Modal titulo={titulo} onClose={onClose}>
      {grupos.length ? <div className="elegir-arbol">{grupos}</div> : <p className="nota">{L('No tienes nada que quepa aquí.', 'Нет ничего подходящего.')}</p>}
    </Modal>
  );
}
function ElegirSueltoBase({ titulo, motivo, onElegir, onClose, principal, titulo2, extra = [] }: { extra?: Suelto[]; titulo: string; motivo: (it: Item) => string | null; onElegir: (s: Suelto) => void; onClose: () => void; /** Lo que va primero (lo pensado); el resto sale aparte bajo titulo2. */ principal?: (it: Item) => boolean; titulo2?: string }) {
  const { p } = useFicha();
  const todos: Suelto[] = [...p.mochila.map((it, i) => ({ it, l: { zona: 'mochila' as const, i } })), ...p.cinturon.items.map((it, i) => ({ it, l: { zona: 'cinturon' as const, i } })), ...extra];
  const validos = todos.filter((s) => !s.it.bolsa && !motivo({ ...s.it, cantidad: 1 }));
  return (
    <Modal titulo={titulo} onClose={onClose}>
      {validos.length === 0 ? <p className="nota">{L('No llevas en la mochila ni en el cinturón nada que quepa aquí.', 'В рюкзаке и на поясе нет ничего подходящего.')}</p>
        : (() => {
          const boton = (s: Suelto) => <button key={s.it.id} className="btn" onClick={() => onElegir(s)}>{nombreConLiquido(s.it)}{s.it.cantidad > 1 ? ` ×${s.it.cantidad}` : ''} <small>({s.donde ? td(s.donde) : s.l.zona === 'mochila' ? L('mochila', 'рюкзак') : L('cinturón', 'пояс')})</small></button>;
          if (!principal) return <div className="lista-opciones">{validos.map(boton)}</div>;
          const a = validos.filter((s) => principal(s.it)), b = validos.filter((s) => !principal(s.it));
          return <>
            {a.length ? <div className="lista-opciones">{a.map(boton)}</div> : <p className="nota">{L('No llevas lo pensado para este enganche.', 'Нет предмета для этого крепления.')}</p>}
            {b.length > 0 && <><h4 className="titulo-alijo">{titulo2}</h4><div className="lista-opciones">{b.map(boton)}</div></>}
          </>;
        })()}
    </Modal>
  );
}
/** Saca n unidades de la mochila o del cinturón. */
function sacarSuelto(x: Personaje, l: Suelto['l'], n: number): Item | null {
  if (l.zona === 'dentro') return sacarDeLista(porId(x, l.c)?.contenido, l.id, n);
  if (l.zona === 'sueloLocal') return sacarDeLista(x.suelo, l.id, n);
  if (l.zona === 'alijo') return null;
  const arr = l.zona === 'mochila' ? x.mochila : x.cinturon.items;
  const y = arr[l.i]; if (!y) return null;
  if (n >= y.cantidad) return arr.splice(l.i, 1)[0];
  y.cantidad -= n;
  return { ...structuredClone(y), id: uid(), cantidad: n };
}
/** Saca n unidades (o todo) del objeto con ese id de una lista (contenido de un contenedor, un enganche…). */
function sacarDeLista(l: Item[] | undefined, id: string, n: number): Item | null {
  if (!l) return null;
  const k = l.findIndex((y) => y.id === id); if (k < 0) return null;
  if (n >= l[k].cantidad) return l.splice(k, 1)[0];
  l[k].cantidad -= n;
  return { ...structuredClone(l[k]), id: uid(), cantidad: n };
}
/**
 * Lo que está dentro de un contenedor, en un enganche o en un bolsillo (Катя 29-dic): Usar (si se puede), Mover y Tirar.
 * Mover: a la mochila, al cinturón, a un hueco de equipo o de Atado a la mochila donde quepa, o al suelo o a un alijo.
 */
function ModalDevolver({ it, onSacar, onClose, donde }: { it: Item; onSacar: (x: Personaje, n: number) => Item | null; onClose: () => void; /** Para el botón Usar: de dónde se saca. */ donde?: DondeUso }) {
  const { p, upd } = useFicha();
  const [vista, setVista] = useState<'inicio' | 'usar' | 'mover' | 'tirar' | 'dejar'>('inicio');
  const [tirarN, setTirarN] = useState(it.cantidad);
  if (vista === 'usar' && donde) return <ModalUsar id={it.id} donde={donde} onClose={onClose} />;
  if (vista === 'dejar') return <ModalDejar it={it} sacar={onSacar} onClose={onClose} />;
  const uno = { ...it, cantidad: 1 };
  const ir = (d: 'mochila' | 'cinturon') => {
    const n = d === 'cinturon' ? 1 : it.cantidad;
    if (d === 'mochila' && !cabeEnMochila(p, it)) { alert(mochilaLlena(p)); return; }
    if (d === 'cinturon' && !cabeCinturon(p, uno)) { alert(capacidadCinturon(p) ? L('No cabe en el cinturón.', 'Не помещается на пояс.') : sinCinturon()); return; }
    upd((x) => { const y = onSacar(x, n); if (!y) return; if (d === 'mochila') meterEnMochila(x, y); else alCinturon(x, y); });
    onClose();
  };
  const ranuras = RANURAS_EQUIPO.filter((r) => r.id !== 'mochila' && cabeEnRanura(r.id, it.tipo) && (!r.id.startsWith('monedero') || esBolsaMonedero(it)));
  const equipar = (r: RanuraEquipo) => {
    const d: Destino = { zona: 'equipo', r };
    if (!okMonedero(p, d, uno) || !confirmarDosManos(p, d, undefined, uno)) return;
    upd((x) => { const y = onSacar(x, 1); if (y) poner(x, y, d); });
    onClose();
  };
  const m = p.equipo.mochila;
  const enganches = m ? [...ENGANCHES, ...(tieneFarol(m) ? [ENGANCHE_FAROL] : [])].filter((e) => !cabeEnEnganche(e.id, uno, m.atado?.[e.id] ?? [])) : [];
  const atar = (e: Enganche) => {
    if (necesitaPermiso(p, e, it)) { upd((x) => pedirPermiso(x, e, it)); alert(avisoPeticion(it, e)); onClose(); return; }
    const ya = m?.atado?.[e] ?? [];
    const n = e === 'antorchas' && /^antorcha/i.test(it.nombre) ? Math.min(it.cantidad, 5 - ya.reduce((t, y) => t + y.cantidad, 0)) : 1;
    upd((x) => {
      const mm = x.equipo.mochila; if (!mm) return;
      const y = onSacar(x, n); if (!y) return;
      mm.atado ??= {};
      const lista = mm.atado[e] ??= [];
      // Antorchas: juntas solo si les queda lo mismo (una a medias va aparte, para poder tirarla).
      const igual = e === 'antorchas' ? lista.find((z) => firmaObjeto(z) === firmaObjeto(y)) : undefined;
      if (igual) igual.cantidad += y.cantidad; else lista.push(y);
    });
    onClose();
  };
  const tirar = (n: number) => { upd((x) => { onSacar(x, n); }); onClose(); };
  if (vista === 'tirar') return (
    <Modal titulo={L(`Tirar: ${td(it.nombre)}`, `Выбросить: ${td(it.nombre)}`)} onClose={() => setVista('inicio')}
      pie={<button className="btn peligro" onClick={() => tirar(Math.max(1, Math.min(it.cantidad, tirarN)))}>{L(`Tirar ${Math.max(1, Math.min(it.cantidad, tirarN))}`, `Выбросить ${Math.max(1, Math.min(it.cantidad, tirarN))}`)}</button>}>
      <p className="nota">{L('Se pierden (no van al suelo). Para dejarlos en el suelo o en un alijo, usa Mover.', 'Пропадут. Чтобы положить на пол, используй «Переместить».')}</p>
      <Etiqueta texto={L(`Cuántos (de ${it.cantidad})`, `Сколько (из ${it.cantidad})`)}><Numero valor={Math.max(1, Math.min(it.cantidad, tirarN))} min={1} max={it.cantidad} set={setTirarN} /></Etiqueta>
    </Modal>
  );
  if (vista === 'mover') return (
    <Modal titulo={L(`Mover: ${td(it.nombre)}`, `Переместить: ${td(it.nombre)}`)} onClose={onClose} pie={<button className="btn" onClick={() => setVista('inicio')}>‹ {L('Volver', 'Назад')}</button>}>
      <div className="lista-opciones">
        <button className="btn" onClick={() => ir('mochila')}>🎒 {L('A la mochila', 'В рюкзак')}{it.cantidad > 1 ? ` (${it.cantidad})` : ''}</button>
        <button className="btn" onClick={() => ir('cinturon')}>🎗️ {L('Al cinturón', 'На пояс')}{it.cantidad > 1 ? L(' (1)', ' (1)') : ''}</button>
        <button className="btn" onClick={() => setVista('dejar')}>🪨 {L('Dejar en el suelo o en un alijo', 'На пол или в тайник')}</button>
      </div>
      {ranuras.length > 0 && <><h4 className="titulo-alijo">{L('Equipo', 'Снаряжение')}</h4>
        <div className="lista-opciones">{ranuras.map((r) => { const hay = p.equipo[r.id]; return <button key={r.id} className="btn" onClick={() => equipar(r.id)}>{r.icono} {tr(r.nombre)}{hay ? <small> · {L('cambia por', 'вместо')} {td(hay.nombre)}</small> : null}</button>; })}</div></>}
      {enganches.length > 0 && <><h4 className="titulo-alijo">{L('Atado a la mochila', 'Привязать к рюкзаку')}</h4>
        <div className="lista-opciones">{enganches.map((e) => <button key={e.id} className="btn" onClick={() => atar(e.id)}>{e.id === 'farol' ? '🏮' : '🪢'} {L(e.es, e.ru)}</button>)}</div></>}
    </Modal>
  );
  return (
    <Modal titulo={td(it.nombre)} onClose={onClose}>
      <ListaDatos datos={datosObjeto(it)} />
      {it.descripcion && <TextoLargo texto={it.descripcion} />}
      {(() => { const vivo = porId(p, it.id); return vivo && (admiteObjetos(vivo) || esRecipiente(vivo)) ? <BloqueContenido it={vivo} monedero={false} /> : null; })()}
      <div className="lista-opciones fila-3">
        {donde && tieneUsar(it) && <button className="btn primario" onClick={() => setVista('usar')}>{L('Usar', 'Использовать')}</button>}
        <button className="btn" onClick={() => setVista('mover')}>↔️ {L('Mover', 'Переместить')}</button>
        <button className="btn peligro" onClick={() => { if (it.cantidad > 1) setVista('tirar'); else if (confirm(L(`¿Tirar «${td(it.nombre)}»? Se pierde.`, `Выбросить «${td(it.nombre)}»?`))) tirar(1); }}>🗑 {L('Tirar', 'Выбросить')}</button>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------ Atado a la mochila
const TAM_ES: Record<string, string> = { diminuto: 'diminuto', pequeno: 'pequeño', mediano: 'mediano', grande: 'grande' };
/** Lo que va en cada enganche (tabla de la v1.5): su objeto y, en su lugar, 1 objeto de hasta ese tamaño (de contenedores, solo rígidos). */
function textoEnganche(e: Enganche): string {
  const PENSADO: Record<string, string> = { antorchas: 'Hasta 5 antorchas', cantimplora: '1 cantimplora o 1 odre', yesquero: '1 yesquero o pedernal', cuerda: '1 cuerda', petate: '1 petate o saco de dormir', manta: '1 manta invernal', tienda: '1 tienda (de cualquier tamaño)', farol: '1 lámpara o linterna' };
  if (e === 'farol') return PENSADO.farol;
  const d = ENGANCHES.find((x) => x.id === e)!;
  return L(`${PENSADO[e]}, o 1 objeto ${TAM_ES[d.max]} o menor (contenedor rígido: hasta ${TAM_ES[['diminuto', 'diminuto', 'pequeno', 'mediano'][['diminuto', 'pequeno', 'mediano', 'grande'].indexOf(d.max)]]})`, `${d.ru} или 1 предмет до размера ${d.max}`);
}
function SeccionAtado({ soltar, onAbrirDentro }: { soltar: (d: Soltar) => void; onAbrirDentro: (c: string, it: Item) => void }) {
  const { p, upd } = useFicha();
  const m = p.equipo.mochila!;
  const atado = m.atado ?? {};
  const [atar, setAtar] = useState<Enganche | null>(null);
  const [ver, setVer] = useState<{ e: Enganche; i: number } | null>(null);
  const filas = [...ENGANCHES, ...(tieneFarol(m) || atado.farol?.length ? [ENGANCHE_FAROL] : [])];
  return (
    <Seccion titulo="Atado a la mochila">
      <p className="nota">{L('Enganches por fuera de la mochila: no cuentan para la carga. Sacar algo cuesta una acción. Si sueltas o te quitas la mochila, lo atado se va con ella.', 'Крепления снаружи рюкзака: в груз не считаются. Достать — действие. Если снять или бросить рюкзак, привязанное уходит вместе с ним.')}</p>
      <ul className="ranuras">
        {filas.map((e) => {
          const items = atado[e.id] ?? [];
          const lleno = e.id === 'antorchas' ? items.some((y) => !/^antorcha/i.test(y.nombre)) || items.reduce((s, y) => s + y.cantidad, 0) >= 5 : items.length > 0;
          return (
            <li key={e.id} className="ranura">
              <span className="ranura-icono">{e.id === 'farol' ? '🏮' : '🪢'}</span>
              <div className="ranura-cuerpo">
                <small>{L(e.es, e.ru)}{e.id === 'farol' ? L(' (ilumina sin ocupar mano)', ' (светит без рук)') : ''}</small>
                <small className="nota pequena enganche-ayuda">{textoEnganche(e.id)}</small>
                {items.map((y, i) => desplegable(y) && (y.cantidad || 1) <= 1
                  // Un contenedor rígido atado también se despliega y se llena arrastrando (Катя 29-dic).
                  ? <ListaItems key={y.id} sinAsa zona={`atado:${e.id}`} items={[y]} limites={[Infinity]} capacidad={Infinity} huecos={() => 0} onSoltar={soltar} onAbrirDentro={onAbrirDentro} onAbrir={() => setVer({ e: e.id, i })} />
                  : <button key={y.id} className="item-boton" onClick={() => setVer({ e: e.id, i })}>{td(y.nombre)}{resumenItem(y)}</button>)}
                {peticiones(p).filter((x) => x.e === e.id).map((x) => <small key={x.id} className="nota pequena">⏳ {L(`Esperando al máster: ${td(x.nombre)}`, `Ждёт мастера: ${td(x.nombre)}`)}</small>)}
                {!lleno && <button className="btn enlace" onClick={() => setAtar(e.id)}>+ {L('Atar', 'Привязать')}</button>}
              </div>
            </li>
          );
        })}
      </ul>
      {atar && <ModalElegirSuelto titulo={L('Atar a la mochila', 'Привязать к рюкзаку')} motivo={(it) => cabeEnEnganche(atar, it, atado[atar] ?? [])}
        principal={(it) => esPensado(atar, it)} titulo2={activoEnCampana(p) ? L('Con permiso del máster', 'С разрешения мастера') : L('Otros objetos que caben', 'Другие подходящие предметы')}
        onElegir={(s) => {
          if (necesitaPermiso(p, atar, s.it)) { const y0 = s.it; upd((x) => pedirPermiso(x, atar, y0)); alert(avisoPeticion(y0, atar)); setAtar(null); return; }
          const ya = atado[atar] ?? [];
          const n = atar === 'antorchas' && /^antorcha/i.test(s.it.nombre) ? Math.min(s.it.cantidad, 5 - ya.reduce((t, y) => t + y.cantidad, 0)) : 1;
          upd((x) => {
            const mm = x.equipo.mochila; if (!mm) return;
            let y = sacarSuelto(x, s.l, n); if (!y) return;
            // Las antorchas se cogen de todas las pilas iguales hasta llegar a 5.
            if (atar === 'antorchas' && /^antorcha/i.test(y.nombre)) {
              const hay = ya.reduce((t, w) => t + w.cantidad, 0);
              for (const arr of [x.mochila, x.cinturon.items]) for (let k = arr.length - 1; k >= 0; k--) {
                const z = arr[k]; const falta = 5 - hay - y.cantidad; if (falta <= 0) break;
                if (firmaObjeto(z) !== firmaObjeto(y)) continue;
                const q = Math.min(falta, z.cantidad); z.cantidad -= q; y = { ...y, cantidad: y.cantidad + q }; if (z.cantidad <= 0) arr.splice(k, 1);
              }
            }
            mm.atado ??= {};
            const lista = mm.atado[atar] ??= [];
            const igual = lista.find((z) => firmaObjeto(z) === firmaObjeto(y));
            if (igual && atar === 'antorchas') igual.cantidad += y.cantidad; else lista.push(y);
          });
          setAtar(null);
        }} onClose={() => setAtar(null)} />}
      {ver && (atado[ver.e] ?? [])[ver.i] && <ModalDevolver donde={ver.e === 'farol' ? 'farol' : 'atado'} it={(atado[ver.e] ?? [])[ver.i]} onClose={() => setVer(null)}
        onSacar={(x, n) => sacarDeLista(x.equipo.mochila?.atado?.[ver.e], (atado[ver.e] ?? [])[ver.i].id, n)} />}
    </Seccion>
  );
}

// ------------------------------------------------------------ Ropa: bolsillos
function SeccionBolsillos() {
  const { p, upd } = useFicha();
  const ropa = p.equipo.ropa!;
  const q = CALIDADES[indiceCalidad(ropa.calidad)];
  const bolsillos = [0, 1].map((i) => ropa.bolsillos?.[i] ?? { item: null });
  const [guardar, setGuardar] = useState<number | null>(null);
  const [ver, setVer] = useState<{ i: number; id: string } | null>(null);
  const [pendiente, setPendiente] = useState<{ s: Suelto; i: number; n: number } | null>(null);
  const [cuantos, setCuantos] = useState<{ s: Suelto; i: number; max: number; n: number } | null>(null);
  const meter = async (s: Suelto, i: number, n: number, cd?: number) => {
    const k = Math.min(n, cabenEnBolsillo(bolsillos[i], { ...s.it, cantidad: 1 }));
    // De un alijo o del suelo de la partida: primero se quita de allí (puede que otro lo haya cogido antes).
    let traido: Item | null = null;
    if (s.l.zona === 'alijo') {
      const l0 = s.l; let estaba = false;
      try { await cambiarItems(l0.a, (l) => { const y = l.find((x) => x.id === l0.id); estaba = !!y && y.cantidad >= k; if (!estaba) return l; return y!.cantidad > k ? l.map((x) => (x.id === l0.id ? { ...x, cantidad: x.cantidad - k } : x)) : l.filter((x) => x.id !== l0.id); }); }
      catch (e) { alert((e as Error).message); return; }
      if (!estaba) { alert(L('Alguien lo ha cogido antes que tú.', 'Кто-то уже забрал это.')); return; }
      traido = { ...structuredClone(s.it), id: uid(), cantidad: k, tiradoPor: undefined };
    }
    upd((x) => {
      const r = x.equipo.ropa; if (!r) return;
      r.bolsillos = [0, 1].map((q) => r.bolsillos?.[q] ?? { item: null });
      const b = r.bolsillos[i];
      const y = traido ?? sacarSuelto(x, s.l, k); if (!y) return;
      if (cd !== undefined && !objetosBolsillo(b).length) b.cd = cd;
      meterEnBolsillo(b, y);
    });
  };
  const elegido = (s: Suelto, i: number, n: number) => { if (bolsillos[i].oculto && !objetosBolsillo(bolsillos[i]).length) setPendiente({ s, i, n }); else meter(s, i, n); };
  return (
    <Seccion titulo="Ropa y bolsillos">
      <p className="nota">{td(ropa.nombre)} · {L(q.es, q.ru)} · {L('clase', 'класс')} {q.ropa.clase}{ropa.acorazada ? L(' · acorazada (−2 al daño contundente, perforante o cortante no mágico; −5 pies)', ' · бронированная (−2 к немагическому дробящему/колющему/рубящему урону; −5 фт)') : ''}</p>
      <p className="nota pequena">{L('2 bolsillos, no cuentan para la carga: en cada uno, un objeto pequeño o hasta 20 diminutos (se pueden mezclar). Bolsillo normal: sacarlo cuesta una acción adicional. Oculto: una acción (adicional si superas Juego de manos contra su CD).', '2 кармана, в груз не считаются: в каждом один маленький предмет или до 20 крошечных (можно смешивать). Обычный карман: достать — бонусное действие. Потайной: действие (бонусное, если пройдёшь Ловкость рук против его СЛ).')}</p>
      <ul className="ranuras">
        {bolsillos.map((b, i) => (
          <li key={i} className="ranura">
            <span className="ranura-icono">{b.oculto ? '🕵️' : '👖'}</span>
            <div className="ranura-cuerpo">
              <small>{L(`Bolsillo ${i + 1}`, `Карман ${i + 1}`)}{b.oculto ? L(` · oculto (CD ${b.cd ?? q.ropa.cd})`, ` · потайной (СЛ ${b.cd ?? q.ropa.cd})`) : ''}</small>
              {objetosBolsillo(b).map((y) => <button key={y.id} className="item-boton" onClick={() => setVer({ i, id: y.id })}>{nombreConLiquido(y)}{y.cantidad > 1 ? ` ×${y.cantidad}` : ''}</button>)}
              {cabenEnBolsillo(b, { nombre: '', tipo: 'otro', tamano: 'diminuto', cantidad: 1 } as Item) > 0 && <button className="btn enlace" onClick={() => setGuardar(i)}>+ {L('Guardar', 'Положить')}{objetosBolsillo(b).length ? <small> ({objetosBolsillo(b).reduce((t, y) => t + y.cantidad, 0)}/{MAX_DIMINUTOS_BOLSILLO})</small> : null}</button>}
            </div>
          </li>
        ))}
      </ul>

      {guardar !== null && <ModalElegirSuelto ampliado titulo={L('Guardar en el bolsillo', 'Положить в карман')}
        motivo={(it) => motivoBolsillo(bolsillos[guardar], it)}
        onElegir={(s) => { const max = Math.min(s.it.cantidad, cabenEnBolsillo(bolsillos[guardar], { ...s.it, cantidad: 1 })); if (max > 1) setCuantos({ s, i: guardar, max, n: max }); else elegido(s, guardar, 1); setGuardar(null); }} onClose={() => setGuardar(null)} />}
      {cuantos && (
        <Modal titulo={L('Guardar en el bolsillo', 'Положить в карман')} onClose={() => setCuantos(null)}>
          <Etiqueta texto={L(`Cuántos (caben ${cuantos.max})`, `Сколько (влезает ${cuantos.max})`)}><Numero valor={cuantos.n} min={1} max={cuantos.max} set={(n) => setCuantos({ ...cuantos, n: Math.max(1, Math.min(cuantos.max, n)) })} /></Etiqueta>
          <div className="lista-opciones"><button className="btn primario" onClick={() => { elegido(cuantos.s, cuantos.i, cuantos.n); setCuantos(null); }}>{L('Guardar', 'Положить')}</button></div>
        </Modal>
      )}
      {pendiente && (
        <Modal titulo={L('Esconder en el bolsillo oculto', 'Спрятать в потайной карман')} onClose={() => setPendiente(null)}>
          <p className="nota">{L(`Puedes tirar Juego de manos: la CD para encontrarlo será la más alta entre ${q.ropa.cd} y tu tirada. Si no tiras, se queda en ${q.ropa.cd}.`, `Можно бросить Ловкость рук: СЛ поиска — большее из ${q.ropa.cd} и броска. Без броска — ${q.ropa.cd}.`)}</p>
          <div className="lista-opciones">
            <button className="btn primario" onClick={() => {
              const d = 1 + Math.floor(Math.random() * 20), bono = valorHabilidad(p, 'juegoManos'), t = d + bono, cd = Math.max(q.ropa.cd, t);
              meter(pendiente.s, pendiente.i, pendiente.n, cd); setPendiente(null);
              alert(L(`Juego de manos: ${d} ${bono >= 0 ? '+' : '−'} ${Math.abs(bono)} = ${t}. CD del bolsillo: ${cd}.`, `Ловкость рук: ${d} ${bono >= 0 ? '+' : '−'} ${Math.abs(bono)} = ${t}. СЛ кармана: ${cd}.`));
            }}>🎲 {L('Tirar Juego de manos', 'Бросить Ловкость рук')}</button>
            <button className="btn" onClick={() => { meter(pendiente.s, pendiente.i, pendiente.n, q.ropa.cd); setPendiente(null); }}>{L(`No tirar (CD ${q.ropa.cd})`, `Не бросать (СЛ ${q.ropa.cd})`)}</button>
          </div>
        </Modal>
      )}
      {ver !== null && (() => { const y = objetosBolsillo(bolsillos[ver.i]).find((z) => z.id === ver.id); return y ? <ModalDevolver donde={bolsillos[ver.i].oculto ? 'bolsilloOculto' : 'bolsillo'} it={y} onClose={() => setVer(null)}
        onSacar={(x, n) => { const b = x.equipo.ropa?.bolsillos?.[ver.i]; return b ? sacarDeBolsillo(b, ver.id, n, uid) : null; }} /> : null; })()}
    </Seccion>
  );
}

/** Combate (Катя 29-dic): lo que llevas en los bolsillos, junto a los objetos del cinturón; tocar → Usar, Mover o Tirar. */
export function BolsillosCombate() {
  const { p } = useFicha();
  const [ver, setVer] = useState<{ i: number; id: string } | null>(null);
  const bols = p.equipo.ropa?.bolsillos ?? [];
  const filas = bols.flatMap((b, i) => objetosBolsillo(b).map((y) => ({ y, i, oculto: !!b.oculto })));
  if (!filas.length) return null;
  const y = ver ? objetosBolsillo(bols[ver.i]).find((z) => z.id === ver.id) : undefined;
  return (
    <>
      <ul className="lista-cinturon-combate">
        {filas.map(({ y, i, oculto }) => (
          <li key={y.id}>
            <span>{oculto ? '🕵️' : '👖'} {nombreConLiquido(y)}{y.cantidad > 1 ? <span className="cant"> ×{y.cantidad}</span> : null} <small>({L(`bolsillo ${i + 1}`, `карман ${i + 1}`)})</small></span>
            <button className="btn pequeno" onClick={() => setVer({ i, id: y.id })}>{L('Sacar', 'Достать')}</button>
          </li>
        ))}
      </ul>
      {ver && y && <ModalDevolver donde={bols[ver.i]?.oculto ? 'bolsilloOculto' : 'bolsillo'} it={y} onClose={() => setVer(null)}
        onSacar={(x, n) => { const b = x.equipo.ropa?.bolsillos?.[ver.i]; return b ? sacarDeBolsillo(b, ver.id, n, uid) : null; }} />}
    </>
  );
}

// ------------------------------------------------------------ Contenedores: lo que llevan dentro y líquidos
function BloqueContenido({ it, monedero }: { it: Item; monedero: boolean }) {
  const { p, upd } = useFicha();
  const [meter, setMeter] = useState(false);
  const aviso = useAviso();
  const [ver, setVer] = useState<Item | null>(null);
  const [pasar, setPasar] = useState(false);
  const [rellenar, setRellenar] = useState(false);
  const dentro = it.contenido ?? [];
  /** Cuántas unidades de y caben (todas las que se pueda). */
  const cuantasCaben = (y: Item) => { let n = 0; while (n < y.cantidad && !motivoNoCabe(it, { ...y, cantidad: n + 1 }, monedero)) n++; return n; };
  const destinos = it.liquido ? recipientesPara(p, it.liquido.item).filter((c) => c.id !== it.id) : [];
  return (
    <div className="municion">
      {esRecipiente(it) && <>
        <span>💧 {it.liquido ? L(`${td(it.liquido.item.nombre)}: ${it.liquido.usos}/${usosCaben(it)} usos${it.cantidad > 1 ? ' (cada uno)' : ''}`, `${td(it.liquido.item.nombre)}: ${it.liquido.usos}/${usosCaben(it)} исп.${it.cantidad > 1 ? ' (в каждом)' : ''}`) : L(`Vacío (caben ${fmtL(it.litros ?? 0)} de un solo líquido)`, `Пусто (${fmtL(it.litros ?? 0)} одной жидкости)`)}</span>
        {usosLibres(it, it.liquido?.item) > 0 || !it.liquido ? <button className="btn" onClick={() => setRellenar(true)}>💧 {L('Rellenar', 'Наполнить')}</button> : null}
        {it.liquido && <>
          <button className="btn" onClick={() => setPasar(true)}>{L('Trasvasar', 'Перелить')}</button>
          <button className="btn" onClick={() => { if (confirm(L(`¿Vaciar ${it.cantidad > 1 ? 'uno de ellos' : 'el recipiente'}? Se pierde el líquido.`, 'Вылить? Жидкость пропадёт.'))) upd((x) => { const c = porId(x, it.id); const l = listaDe(x, it.id); if (!c || !l) return; const u = separarUno(l, c); delete u.liquido; }); }}>{L('Vaciar', 'Вылить')}</button>
        </>}
      </>}
      {admiteObjetos(it) && <>
        {esRecipiente(it) || it.tipo !== 'contenedor' ? <>
          <span>📦 {L('Dentro', 'Внутри')}: {dentro.length ? '' : L('nada.', 'ничего.')}</span>
          {dentro.map((y) => <button key={y.id} className="btn" onClick={() => setVer(y)}>{nombreConLiquido(y)}{y.cantidad > 1 ? ` ×${y.cantidad}` : ''}</button>)}
        </> : <div className="vista-modal">
          <VistaContenedor c={it} />
          {dentro.length > 0 && <ol className="lista-items lista-dentro">
            <BloquesContenedor c={it} linea={(y, j, extra, elegir) => <li key={y.id}><button className="item-boton" onClick={() => setVer(elegir ? dentro[elegir()] : y)}>{nombreConLiquido(y)}{resumenItem(y, !!extra)}</button>{extra}</li>} />
          </ol>}
        </div>}
        <button className="btn" onClick={() => setMeter(true)}>＋ {L('Meter algo', 'Положить внутрь')}</button>
      </>}
      {aviso.nodo}
      {meter && <ModalElegirSuelto titulo={L(`Meter en ${td(it.nombre)}`, `Положить в «${td(it.nombre)}»`)} motivo={(y) => y.id === it.id ? 'x' : motivoNoCabe(it, y, monedero)}
        onElegir={(s) => {
          const n = cuantasCaben(s.it);
          const e0 = efectoGuardar(it, { ...s.it, cantidad: n });
          const e = [n < s.it.cantidad && L(`Solo caben ${n} de ${s.it.cantidad}: el resto se queda donde estaba.`, `Влезает только ${n} из ${s.it.cantidad}.`), e0 && !e0.startsWith('No cabe') && e0].filter(Boolean).join(' ');
          setMeter(false);
          aviso.pedir(e || null, () => upd((x) => { const y = sacarSuelto(x, s.l, n); const c = unoDe(x, it.id); if (c && y) meterDentro(c, y); }));
        }} onClose={() => setMeter(false)} />}
      {ver && <ModalDevolver donde="contenedor" it={ver} onClose={() => setVer(null)} onSacar={(x, n) => sacarDeLista(porId(x, it.id)?.contenido, ver.id, n)} />}
      {rellenar && <ModalRellenarLiquido it={it} onClose={() => setRellenar(false)} />}
      {pasar && (
        <Modal titulo={L('Trasvasar (lleva 1 minuto)', 'Перелить (1 минута)')} onClose={() => setPasar(false)}>
          {destinos.length === 0 ? <p className="nota">{L('No tienes otro recipiente vacío o con este mismo líquido y con sitio.', 'Нет другого пустого сосуда или с той же жидкостью и местом.')}</p>
            : <div className="lista-opciones">{destinos.map((c) => <button key={c.id} className="btn" onClick={() => {
              upd((x) => { const de = porId(x, it.id), a = porId(x, c.id); const l1 = listaDe(x, it.id), l2 = listaDe(x, c.id); if (!de || !a || !l1 || !l2) return; trasvasar(separarUno(l1, de), separarUno(l2, a)); });
              setPasar(false);
            }}>{td(c.nombre)} ({textoLiquido(c)})</button>)}</div>}
        </Modal>
      )}
    </div>
  );
}

/** Rellenar un recipiente (Катя, 28-dic): de qué líquido y cuántos usos; pagarlo es opcional (agua de un río, una fuente…). */
function ModalRellenarLiquido({ it, onClose }: { it: Item; onClose: () => void }) {
  const { p, upd } = useFicha();
  const [base, setBase] = useState<ObjetoBase[]>([]);
  useEffect(() => { cargarObjetos().then(setBase); }, []);
  const liquidos = base.filter((o) => o.liquido && (!it.liquido || it.liquido.item.nombre === o.nombre) && puedeVerter({ ...it, cantidad: 1 }, itemLiquido(o)));
  const [nombre, setNombre] = useState(it.liquido?.item.nombre ?? 'Agua');
  const o = liquidos.find((x) => x.nombre === nombre) ?? liquidos[0] ?? null;
  const max = o ? usosLibres({ ...it, cantidad: 1 }, itemLiquido(o)) : 0;
  const [usos, setUsos] = useState<number | null>(null);
  const n = Math.max(1, Math.min(max, usos ?? max));
  const [pagarlo, setPagarlo] = useState(false);
  const total = o ? precioGranel(o, n, base) : 0;
  const hacer = () => {
    if (!o) return;
    if (pagarlo && total > 0 && !simular(p, (x) => pagar(x, total))) { alert(L(`No te llega: cuesta ${textoPC(total)} y llevas ${textoPC(valorTotalPC(p))}.`, `Не хватает: ${textoPC(total)}.`)); return; }
    upd((x) => { const c = porId(x, it.id); const l = listaDe(x, it.id); if (!c || !l) return; if (pagarlo && total > 0) pagar(x, total); verter(separarUno(l, c), itemLiquido(o), n); });
    if (pagarlo && total > 0) registrarPago(textoPC(total), `${n} usos de ${o.nombre} (rellenar ${it.nombre})`);
    onClose();
  };
  return (
    <Modal titulo={L(`Rellenar: ${td(it.nombre)}`, `Наполнить: ${td(it.nombre)}`)} onClose={onClose}
      pie={<button className="btn primario" disabled={!o || max <= 0} onClick={hacer}>💧 {pagarlo && total > 0 ? L(`Rellenar por ${textoPC(total)}`, `Наполнить за ${textoPC(total)}`) : L('Rellenar', 'Наполнить')}</button>}>
      {!base.length ? <p className="nota">{L('Cargando…', 'Загрузка…')}</p> : !o ? <p className="nota">{L('No cabe ningún líquido más en este recipiente.', 'В этот сосуд больше ничего не влезет.')}</p> : <>
        {it.cantidad > 1 && <p className="nota">{L(`Llevas ${it.cantidad}: se rellena uno.`, `У тебя ${it.cantidad}: наполняется один.`)}</p>}
        <Etiqueta texto={L('Líquido', 'Жидкость')}>
          <select className="campo" value={o.nombre} disabled={!!it.liquido} onChange={(e) => { setNombre(e.target.value); setUsos(null); }}>
            {liquidos.map((x) => <option key={x.nombre} value={x.nombre}>{td(x.nombre)}</option>)}
          </select>
        </Etiqueta>
        <Etiqueta texto={L(`Cuántos usos (caben ${max})`, `Сколько (влезает ${max})`)}><Numero valor={n} min={1} max={max} set={setUsos} /></Etiqueta>
        <p className="nota">{L(`Un uso: ${fmtL(itemLiquido(o).litrosUso ?? 0.1)}. Quedará con ${(it.liquido?.usos ?? 0) + n}/${usosCaben({ ...it, liquido: { item: itemLiquido(o), usos: 0 } })} usos.`, `Будет ${(it.liquido?.usos ?? 0) + n} исп.`)}</p>
        <label className="casilla"><input type="checkbox" checked={pagarlo} onChange={(e) => setPagarlo(e.target.checked)} /> {L(`Pagarlo (${total > 0 ? textoPC(total) : 'gratis'})`, `Заплатить (${textoPC(total)})`)}</label>
      </>}
    </Modal>
  );
}

/** Comprar un líquido: envasado en un recipiente nuevo o a granel en uno tuyo (PDF: «Líquidos en la app»). */
function ModalComprarLiquido({ o, base, destino, onClose }: { o: ObjetoBase; base: ObjetoBase[]; destino: Destino; onClose: () => void }) {
  const { p, upd } = useFicha();
  const habitual = recipienteHabitual(o, base);
  const recs = recipientesBase(base, o);
  const [modo, setModo] = useState<'envasado' | 'granel' | 'servida'>('envasado');
  const { tirar } = useDados();
  const bebida = o.liquido ? bebidaDe(o.nombre) : null;
  const [pagando, setPagando] = useState<{ f: (x: Personaje) => void; despues?: () => void } | null>(null);
  const [rNombre, setRNombre] = useState((habitual ?? recs.find((r) => /cantimplora/i.test(r.nombre)) ?? recs[0])?.nombre ?? '');
  const [n, setN] = useState(1);
  const candidatos = recipientesPara(p, o);
  const [cId, setCId] = useState(candidatos[0]?.id ?? '');
  const c = candidatos.find((x) => x.id === cId) ?? null;
  const [usos, setUsos] = useState(1);
  const [material, setMaterial] = useState('');
  const r0 = recs.find((x) => x.nombre === rNombre) ?? null;
  const r = r0 && r0.calidades ? { ...r0, calidad: material && r0.calidades.some((m) => m.id === material) ? material : r0.calidad } : r0;
  const libres = c ? usosLibres(c, o) : 0;
  const total = modo === 'servida' ? precioGranel(o, 1, base) : modo === 'envasado' ? (r ? precioEnvasado(o, r, base) * n : 0) : precioGranel(o, Math.min(usos, libres), base);
  /** Pagando: se abre la ventana de pago del Monedero (Катя 29-dic); si no, se añade sin pagar. */
  const hacer = (pagarYa: boolean, f: (x: Personaje) => void, despues?: () => void) => {
    if (pagarYa && total > 0) { setPagando({ f, despues }); return; }
    upd(f); despues?.(); onClose();
  };
  const comprar = (pagarYa: boolean) => {
    if (pagarYa && total > 0 && valorParaPagar(p) < total) { alert(textoNoLlega(p, total)); return; }
    if (modo === 'servida') {
      // Bebida servida (v1.5): 1 uso que se bebe al momento, sin recipiente.
      const pg = bebida?.pg ? tirar(`${o.nombre}: ${L('Vigorizado (PG temporales)', 'временные ПЗ')}`, bebida.pg)?.total : undefined;
      const ef = beber(structuredClone(p), o.nombre, p.nombre, 1, pg);
      hacer(pagarYa, (x) => { beber(x, o.nombre, p.nombre, 1, pg); }, () => registrarUso(`ha bebido ${o.nombre} servida (1 uso)${ef.length ? `: ${ef.join(', ')}` : ''}`));
      return;
    }
    if (modo === 'envasado') {
      if (!r) return;
      const item = envasar(o, r, n);
      if (!cabe(p, item, destino)) return;
      hacer(pagarYa, (x) => { poner(x, item, destino); });
    } else {
      if (!c) return;
      const d = Math.min(usos, libres);
      hacer(pagarYa, (x) => { const cc = porId(x, c.id); const l = listaDe(x, c.id); if (!cc || !l) return; verter(separarUno(l, cc), itemLiquido(o), d); });
    }
  };
  if (pagando) return <ModalPagar precio={total} que={td(o.nombre)} alPagar={pagando.f} despues={pagando.despues} onClose={onClose} />;
  const porUso = precioUso(o, base);
  return (
    <Modal titulo={`💧 ${td(o.nombre)}`} onClose={onClose} pie={<div className="fila-botones">
      {total > 0 && <button className="btn primario" disabled={modo === 'granel' && !c} onClick={() => comprar(true)}>🪙 {L(`Comprar (${textoPC(total)})`, `Купить (${textoPC(total)})`)}</button>}
      <button className="btn" disabled={modo === 'granel' && !c} onClick={() => comprar(false)}>🎁 {L('Añadir gratis', 'Добавить бесплатно')}</button>
    </div>}>
      <ListaDatos datos={datosObjeto(o)} />
      {o.descripcion && <TextoLargo texto={o.descripcion} />}
      <p className="nota">{L(`Un líquido va siempre dentro de un recipiente y se gasta en usos (un uso: ${fmtL(itemLiquido(o).litrosUso ?? 0.1)}). A granel: ${porUso ? `${textoPC(Math.ceil(porUso))}${porUso % 1 ? ' aprox.' : ''} por uso` : 'gratis'}.`, `Жидкость всегда в сосуде и тратится использованиями. Вразлив: ${porUso ? `${textoPC(Math.ceil(porUso))} за использование` : 'бесплатно'}.`)}</p>
      <div className="segmentado">
        <button className={modo === 'envasado' ? 'activo' : ''} onClick={() => setModo('envasado')}>{L('Envasado (recipiente nuevo)', 'В новой таре')}</button>
        <button className={modo === 'granel' ? 'activo' : ''} onClick={() => setModo('granel')}>{L('A granel (en uno tuyo)', 'Вразлив (в свой сосуд)')}</button>
        {bebida && <button className={modo === 'servida' ? 'activo' : ''} onClick={() => setModo('servida')}>{L('Servida (beberla ya)', 'Выпить сразу')}</button>}
      </div>
      {modo === 'servida' ? (
        <p className="nota">{L('En la taberna: pagas 1 uso y te lo bebes en el momento, sin recipiente. Cuenta como haberlo usado (estados, alcohol, hidratación e historial).', 'В таверне: платишь за 1 порцию и выпиваешь сразу.')}</p>
      ) : modo === 'envasado' ? (
        <div className="rejilla-campos">
          <Etiqueta texto={L('Recipiente', 'Сосуд')}><select className="campo" value={rNombre} onChange={(e) => setRNombre(e.target.value)}>{recs.map((x) => <option key={x.nombre} value={x.nombre}>{td(x.nombre)} · {usosEnBase(x, o)} {L(usosEnBase(x, o) === 1 ? 'uso' : 'usos', 'исп.')} · {textoPC(precioEnvasado(o, x, base))}{habitual?.nombre === x.nombre ? L(' (el habitual)', ' (обычный)') : ''}</option>)}</select></Etiqueta>
          {r0?.calidades && <Etiqueta texto={L('Material', 'Материал')}><select className="campo" value={r?.calidad ?? ''} onChange={(e) => setMaterial(e.target.value)}>{r0.calidades.map((m) => <option key={m.id} value={m.id}>{m.nombre} · {m.precio}{m.detalles?.['Frágil'] ? L(' (frágil)', ' (хрупкий)') : ''}</option>)}</select></Etiqueta>}
          <Etiqueta texto={L('Cuántos', 'Сколько')}><Numero valor={n} min={1} max={99} set={setN} /></Etiqueta>
        </div>
      ) : candidatos.length === 0 ? (
        <p className="error">{L('No tienes ningún recipiente vacío, o con este mismo líquido, que tenga sitio. Compra uno o elige Envasado. (Las bolsas y los sacos no sirven para líquidos.)', 'Нет пустого сосуда или с этой же жидкостью и местом. Купи сосуд или выбери «В новой таре».')}</p>
      ) : (
        <div className="rejilla-campos">
          <Etiqueta texto={L('Dónde lo viertes', 'Куда наливаешь')}><select className="campo" value={cId} onChange={(e) => setCId(e.target.value)}>{candidatos.map((x) => <option key={x.id} value={x.id}>{td(x.nombre)} · {textoLiquido(x)}</option>)}</select></Etiqueta>
          <Etiqueta texto={L(`Usos (máx. ${libres})`, `Использований (макс. ${libres})`)}><Numero valor={Math.min(usos, libres || 1)} min={1} max={libres || 1} set={setUsos} /></Etiqueta>
        </div>
      )}
    </Modal>
  );
}

// ------------------------------------------------------------ Fabricar (herramientas de artesano)
function ModalFabricar({ toolId, onClose }: { toolId: string; onClose: () => void }) {
  const { p, upd } = useFicha();
  const [base, setBase] = useState<ObjetoBase[]>([]);
  useEffect(() => { cargarObjetos().then(setBase); }, []);
  const [q, setQ] = useState('');
  const [elegido, setElegido] = useState<ObjetoBase | null>(null);
  const tool = porId(p, toolId);
  if (!tool) return null;
  const lista = fabricables(tool, base).filter((o) => normalizarTexto(o.nombre).includes(normalizarTexto(q)));
  const rota = estaRota(tool);
  const titulo = `🔨 ${L('Fabricar con', 'Изготовить:')} ${td(tool.nombre)}`;
  if (!elegido) return (
    <Modal titulo={titulo} onClose={onClose}>
      <p className="nota">{L('Materiales: la mitad del precio del objeto (se pagan con tus monedas). Gasta 1 uso de la herramienta. El tiempo lo decide tu DM.', 'Материалы: половина цены (из твоих монет). Тратит 1 использование инструмента.')}</p>
      {rota && <p className="aviso-rojo">⛔ {L('La herramienta está rota: repárala primero.', 'Инструмент сломан: сначала почини.')}</p>}
      {tool.detalles?.['Fabricar'] && <small className="nota pequena">{tool.detalles['Fabricar']}</small>}
      <input className="campo" placeholder={L('Buscar…', 'Поиск…')} value={q} onChange={(e) => setQ(e.target.value)} />
      {base.length === 0 ? <p className="nota">{L('Cargando…', 'Загрузка…')}</p> : lista.length === 0 ? <p className="nota">{L('Nada que fabricar con este nombre.', 'Ничего не найдено.')}</p> :
        <div className="lista-opciones">{lista.map((o) => <button key={o.nombre} className="btn" disabled={rota} onClick={() => setElegido(o)}>{td(o.nombre)} <small>· {L('materiales', 'материалы')} {textoPC(costeMateriales(o))}</small></button>)}</div>}
    </Modal>
  );
  const o = elegido;
  const liquido = esLiquidoBase(o);
  const habitual = liquido ? recipienteHabitual(o, base) : null;
  const usosHab = habitual ? usosEnBase(habitual, o) : 1;
  // Líquidos: en un recipiente vacío que ya lleves (ahorras el recipiente) o en uno nuevo (el habitual).
  const propios = liquido ? recipientesPara(p, o).filter((c) => !c.liquido && usosLibres(c, o) >= usosHab && (c.cantidad || 1) >= 1) : [];
  const ahorro = habitual ? precioPC(habitual.precio) : 0;
  const hacer = (d: 'mochila' | 'cinturon' | 'suelo' | { recipiente: string }) => {
    const enPropio = typeof d === 'object';
    const coste = costeMateriales(o, enPropio ? ahorro : 0);
    if (valorTotalPC(p) < coste) { alert(L(`No te llega el dinero: los materiales cuestan ${textoPC(coste)}.`, `Не хватает денег: ${textoPC(coste)}.`)); return; }
    const nuevo: Item = liquido && habitual ? envasar(o, habitual) : itemDeBase(o, uid(), o.cantidad);
    if (!enPropio && d !== 'suelo' && !cabe(p, nuevo, { zona: d })) return;
    if (!confirm(L(`Fabricar «${o.nombre}»: materiales ${textoPC(coste)} y 1 uso de ${tool.nombre}. ¿Seguir?`, `Изготовить «${o.nombre}» за ${textoPC(coste)}?`))) return;
    upd((x) => {
      if (!pagar(x, coste)) return;
      aplicarUso(x, toolId, { nombre: 'Fabricar', texto: '', lanzar: false, tiempo: null, gasta: true });
      if (enPropio) {
        const c = porId(x, d.recipiente); const l = listaDe(x, d.recipiente);
        if (c && l) verter(separarUno(l, c), itemLiquido(o), usosHab);
      } else if (d === 'suelo') x.suelo = [...(x.suelo ?? []), nuevo];
      else poner(x, nuevo, { zona: d });
    });
    if (coste > 0) registrarPago(textoPC(coste), `materiales para fabricar ${o.nombre}`);
    onClose();
  };
  return (
    <Modal titulo={titulo} onClose={onClose}>
      <p><strong>{td(o.nombre)}</strong> · {L('materiales', 'материалы')} {textoPC(costeMateriales(o))}</p>
      <p className="nota">{L('¿Dónde guardas lo fabricado?', 'Куда положить?')}</p>
      <div className="lista-opciones">
        {propios.map((c) => <button key={c.id} className="btn" onClick={() => hacer({ recipiente: c.id })}>💧 {L(`En tu ${c.nombre.toLowerCase()} vacío (ahorras el recipiente: ${textoPC(costeMateriales(o, ahorro))})`, `В твой пустой сосуд (${textoPC(costeMateriales(o, ahorro))})`)}</button>)}
        <button className="btn" onClick={() => hacer('mochila')}>🎒 {L('A la mochila', 'В рюкзак')}{habitual ? L(` (en un ${habitual.nombre.toLowerCase()} nuevo)`, '') : ''}</button>
        <button className="btn" onClick={() => hacer('cinturon')}>🎗️ {L('Al cinturón', 'На пояс')}</button>
        <button className="btn" onClick={() => hacer('suelo')}>🪨 {L('Al suelo', 'На землю')}</button>
      </div>
      <button className="btn enlace" onClick={() => setElegido(null)}>← {L('Otro objeto', 'Другой предмет')}</button>
    </Modal>
  );
}
