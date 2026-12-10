import { useEffect, useState } from 'react';
import { useFicha } from './Ficha';
import { BotonAnadir, Buscador, Etiqueta, ListaDatos, Modal, Numero, Seccion, Texto, TextoLargo } from '../ui';
import { cargarObjetos, itemDeBase, type ObjetoBase } from '../data';
import { datosCarga, datosObjeto, nombreTamano } from '../carga';
import {
  HABILIDADES, capacidadCinturon, MAX_MONEDAS, MAX_MUNICION, NOMBRE_MONEDA, VALOR_PC, espaciosCinturon, ponerEnRanura, type EstadoCarga,
  bolsaMonedas, cabeEnMochila, espaciosNuevosMochila, maxEn, maxPila, meterEnMochila, car, convertir, embolsarExceso, espaciosItem, espaciosLibresMochila, estadoCarga, leerPrecio, uid, usaMunicion,
  bonoArma,
} from '../rules';
import { NIVELES_CARGA, cabeTamanoCinturon, huecosCinturon, indiceCalidad, tamanoDe } from '../huecos';
import { CALIDADES, CATEGORIAS_ITEM, TAMANOS, type Tamano, MONEDAS, RANURAS_EQUIPO, TIPO_RANURA, cabeEnRanura, ATRIBUTOS, type Atributo, type Item, type Moneda, type Personaje, type RanuraEquipo } from '../types';
import { L, T, idioma, RU_MONEDAS, RU_ATRIBUTOS } from '../i18n';
import { tr } from '../ru';
import { td } from '../datosRu';
import { nombreBotin, useBotin } from '../botin';
import { CATS_ARMA, CATS_ARMADURA, EditorBonos, EditorObjeto, SelectorRecuperable, ponerSubcategoria, valorCategoria } from './EditorObjeto';
import { fijoBono, opcionesBono, porcBono } from '../bonosObjetos';
import { ModalDejar, SeccionAlijos, useAlijos } from './Alijos';
import { SeccionBiblioteca } from './BibliotecaObjetos';
import { useSoyMaster } from '../useSoyMaster';
import { visiblesBiblioteca } from '../bibliotecaObjetos';
import { CAP_CONTENEDOR, PILA_MUNICION_CINTURON, esContenedor, huecoEnContenedores, meterMunicionCinturon, municionDentro, nombreMunicion, recogerSueltas } from '../municion';
import { ModalVaciar } from './Rellenar';
import { ModalRellenar } from './Rellenar';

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
  const libres = espaciosLibresMochila(p) + (desde?.zona === 'mochila' ? espaciosItem(it) : 0);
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

  return (
    <div className="tab">
      <Seccion titulo="Equipo">
        <ul className="ranuras">
          {RANURAS_EQUIPO.map((r) => {
            const it = p.equipo[r.id];
            return (
              <li key={r.id} className="ranura">
                <span className="ranura-icono">{r.icono}</span>
                <div className="ranura-cuerpo">
                  <small>{tr(r.nombre)}</small>
                  {it ? <button className="item-boton" onClick={() => setAbierto({ zona: 'equipo', r: r.id })}>{td(it.nombre)}{resumenItem(it)}</button>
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
          <BarraCarga carga={carga} />
          <p className={carga.nivel > 0 ? 'aviso-carga' : 'nota'}><strong>{L(NIVELES_CARGA[carga.nivel].es, NIVELES_CARGA[carga.nivel].ru)}</strong>
            {carga.nivelEfectos !== carga.nivel || carga.nivelVelocidad !== carga.nivel ? L(' (tu mochila te lo rebaja)', ' (рюкзак снижает уровень)') : ''}
            {carga.penalizacion < 0 ? ` · ${L('Velocidad', 'Скорость')} ${carga.penalizacion} ${L('pies', 'фт')}` : ''}{carga.efecto ? ` · ${carga.efecto}` : ''}</p>
          {fijasMochila(carga) && <p className="nota pequena">{fijasMochila(carga)}</p>}
          {carga.sobreMaximo && <p className="error">{L(`Llevas ${carga.usados} huecos y tu mochila da ${carga.capacidad}. Saca o deja algo.`, `Занято ${carga.usados} ячеек, а рюкзак даёт ${carga.capacidad}. Вынь или оставь что-нибудь.`)}</p>}
          <ListaItems items={p.mochila} limites={carga.limites} capacidad={carga.capacidad} onAbrir={(i) => setAbierto({ zona: 'mochila', i })} mostrarTramos onMover={(de, a) => upd((x) => { const [y] = x.mochila.splice(de, 1); x.mochila.splice(a, 0, y); })} />
          <BotonAnadir onClick={() => carga.usados >= carga.capacidad ? alert(mochilaLlena(p)) : setAnadir({ zona: 'mochila' })}>Añadir a la mochila</BotonAnadir>
        </>}
      </Seccion>

      <Seccion titulo="Cinturón (acceso rápido)" extra={<span className={`contador-limite ${usadosCint > capCint ? 'malo' : ''}`}>{usadosCint}/{capCint}</span>}>
        {p.equipo.cinto
          ? <p className="nota">{L(`${td(p.equipo.cinto.nombre)} · ${nombreCalidad(p.equipo.cinto)}: ${capCint} huecos. Sacar algo cuesta una acción adicional. Nada se apila suelto (un objeto por hueco; los grandes ocupan 2) y no cuenta para la carga.`, `«${td(p.equipo.cinto.nombre)}» · ${nombreCalidad(p.equipo.cinto)}: ${capCint} ячеек. Достать — бонусное действие. Ничего не складывается в стопку (один предмет на ячейку; большие — 2), в груз не считается.`)}</p>
          : <p className="nota">{sinCinturon()}</p>}
        {usadosCint > capCint && <p className="error">{L('El cinturón está lleno: pasa algo a la mochila.', 'Пояс полон: переложи что-нибудь в рюкзак.')}</p>}
        {(capCint > 0 || p.cinturon.items.length > 0) && <ListaItems items={p.cinturon.items} limites={[capCint]} capacidad={capCint} huecos={huecosCinturon} onAbrir={(i) => setAbierto({ zona: 'cinturon', i })} onMover={(de, a) => upd((x) => { const [y] = x.cinturon.items.splice(de, 1); x.cinturon.items.splice(a, 0, y); })} />}
        {capCint > 0 && <BotonAnadir onClick={() => usadosCint >= capCint ? alert(L('El cinturón está lleno.', 'Пояс полон.')) : setAnadir({ zona: 'cinturon' })}>Añadir al cinturón</BotonAnadir>}
      </Seccion>

      <EquipoViaje />
      <Monedas />
      <SeccionAlijos />
      <SeccionBiblioteca />

      {abierto && leer(p, abierto) && <ModalItem lugar={abierto} onClose={() => setAbierto(null)} />}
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
const resumenItem = (it: Item) => <>
  {it.cantidad > 1 && <span className="cant"> ×{it.cantidad}</span>}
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

/** Lista de objetos con sus huecos. `limites`: hasta qué hueco llega cada nivel (en el cinturón, solo su capacidad). */
function ListaItems({ items, limites, capacidad, huecos = espaciosItem, onAbrir, mostrarTramos, onMover }: { items: Item[]; limites: number[]; capacidad?: number; huecos?: (it: Item) => number; onAbrir: (i: number) => void; mostrarTramos?: boolean; onMover?: (de: number, a: number) => void }) {
  // Arrastrar para ordenar: se coge del asa ⠿ (funciona con el dedo y con el ratón).
  const [arrastre, setArrastre] = useState<{ de: number; a: number } | null>(null);
  const sobre = (x: number, y: number) => { const li = document.elementFromPoint(x, y)?.closest('li[data-i]'); return li ? Number(li.getAttribute('data-i')) : null; };
  const asa = (i: number) => onMover && items.length > 1 && (
    <span className="asa-arrastre" title={L('Arrastra para ordenar', 'Перетащи, чтобы упорядочить')}
      onPointerDown={(e) => { e.preventDefault(); (e.target as Element).setPointerCapture(e.pointerId); setArrastre({ de: i, a: i }); }}
      onPointerMove={(e) => { if (!arrastre) return; const a = sobre(e.clientX, e.clientY); if (a !== null && a !== arrastre.a) setArrastre({ ...arrastre, a }); }}
      onPointerUp={() => { if (arrastre && arrastre.a !== arrastre.de) onMover(arrastre.de, arrastre.a); setArrastre(null); }}
      onPointerCancel={() => setArrastre(null)}>⠿</span>
  );
  let pos = 0;
  const cap = capacidad ?? limites[limites.length - 1];
  if (items.length === 0) return <p className="vacio">{L('Vacío.', 'Пусто.')}</p>;
  return (
    <ol className="lista-items">
      {items.map((it, i) => {
        const n = huecos(it);
        const desde = pos + 1; pos += n;
        const nivel = mostrarTramos ? limites.findIndex((h) => pos <= h) : -1;
        const fuera = pos > cap;
        return (
          <li key={it.id} data-i={i} className={`${fuera ? 'sobre t3' : nivel > 0 ? `sobre t${nivel - 1}` : ''}${arrastre?.de === i ? ' arrastrando' : ''}${arrastre && arrastre.a === i && arrastre.de !== i ? (arrastre.de < i ? ' destino-abajo' : ' destino-arriba') : ''}`}>
            {asa(i)}
            <span className="num">{n > 1 ? `${desde}-${pos}` : desde}</span>
            <button className="item-boton" onClick={() => onAbrir(i)}>{td(it.nombre)}{resumenItem(it)}</button>
            {fuera ? <span className="etq-penal">{L('no cabe', 'не влезает')}</span> : nivel > 0 && <span className="etq-penal">{NIVELES_CARGA[nivel].velocidad}p</span>}
          </li>
        );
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

export function ModalItem({ lugar, onClose, equiparYa, soloEquipar }: { lugar: Lugar; onClose: () => void; /** Abrir directamente en «Equipar» (desde Combate). */ equiparYa?: boolean; /** Solo preguntar dónde se equipa (sin abrir el objeto). */ soloEquipar?: boolean }) {
  const { p, upd, ajeno: ajenoF, bloqueado } = useFicha();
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
  const it = leer(p, lugar)!;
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
      if (!confirmarDosManos(p, d, lugar, it)) return;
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
    // A la mochila: si no cabe, pregunta si lo dejas en el suelo.
    if (!cabeEnMochila(p, pieza)) {
      if (!confirm(L(`${mochilaLlena(p)}\n\n¿Dejar «${it.nombre}» en el suelo?`, `${mochilaLlena(p)}\n\nОставить «${it.nombre}» на земле?`))) return;
      upd((x) => { const y = sacarDe(lugar)(x, n); if (y) x.suelo = [...(x.suelo ?? []), y]; });
      onClose(); return;
    }
    upd((x) => { const y = sacarDe(lugar)(x, n); if (y) meterEnMochila(x, y); });
    onClose();
  };
  const usable = it.tipo === 'pocion' || it.tipo === 'consumible';
  const [vender, setVender] = useState(false);
  const [dejar, setDejar] = useState(false);
  if (it.bolsa) return <ModalBolsa lugar={lugar} onClose={onClose} />;
  if (soloEquipar) return (
    <Modal titulo={L(`¿Dónde equipas «${td(it.nombre)}»?`, `Куда надеть «${td(it.nombre)}»?`)} onClose={onClose}>
      <div className="lista-opciones">
        {RANURAS_EQUIPO.filter((r) => cabeEnRanura(r.id, it.tipo)).map((r) => <button key={r.id} className="btn" onClick={() => mover({ zona: 'equipo', r: r.id })}>{r.icono} {tr(r.nombre)}{p.equipo[r.id] ? L(` (cambia ${p.equipo[r.id]!.nombre})`, ` (заменит «${p.equipo[r.id]!.nombre}»)`) : ''}</button>)}
      </div>
    </Modal>
  );
  return (
    <Modal titulo={td(it.nombre)} onClose={onClose}
      pie={<div className="acciones-item">
        {usable && <button className="btn primario" onClick={() => {
          if (it.cantidad <= 1) { upd((x) => { quitar(x, lugar); }); onClose(); } else set((y) => { y.cantidad -= 1; });
        }}>{L('Usar', 'Использовать')}{it.cantidad > 1 ? L(` (quedan ${it.cantidad - 1})`, ` (останется ${it.cantidad - 1})`) : ''}</button>}
        {lugar.zona !== 'equipo' && <button className="btn" onClick={() => setEquipar(true)}>{L('Equipar', 'Надеть')}</button>}
        {lugar.zona === 'equipo' && (lugar.r === 'manoHabil' || lugar.r === 'manoTorpe') && <button className="btn" onClick={() => mover({ zona: 'equipo', r: lugar.r === 'manoHabil' ? 'manoTorpe' : 'manoHabil' })}>{lugar.r === 'manoHabil' ? L('✋ A la mano torpe', '✋ В другую руку') : L('✋ A la mano hábil', '✋ В ведущую руку')}{(() => { const o = p.equipo[lugar.r === 'manoHabil' ? 'manoTorpe' : 'manoHabil']; return o ? L(` (cambia ${o.nombre})`, ` (заменит «${o.nombre}»)`) : ''; })()}</button>}
        {lugar.zona !== 'cinturon' && !(lugar.zona === 'equipo' && lugar.r === 'cinto') && <button className="btn" onClick={() => mover({ zona: 'cinturon' })}>{L('Al cinturón', 'На пояс')}</button>}
        {lugar.zona !== 'mochila' && <button className="btn" onClick={() => mover({ zona: 'mochila' })}>{lugar.zona === 'equipo' ? L('Quitar del equipo (a la mochila)', 'Снять (в рюкзак)') : L('A la mochila', 'В рюкзак')}</button>}
        <button className="btn" onClick={() => setDejar(true)}>🪨 {L('Tirar o dejar en alijo', 'Бросить или в тайник')}</button>
        {puedeRobar && <button className="btn robar" onClick={robar}>🫳 {L('Robar', 'Украсть')}</button>}
        <button className="btn vender" onClick={() => setVender(true)}>{L('Vender', 'Продать')}</button>
        <button className="btn peligro" onClick={() => { if (confirm(L(`¿Tirar ${it.nombre}?${it.tipo === 'mochila' && (lugar.zona === 'equipo' ? p.mochila.length : it.contenido?.length) ? ' Se pierde también todo lo que lleva dentro.' : ''}`, `Выбросить «${it.nombre}»?${it.tipo === 'mochila' && (lugar.zona === 'equipo' ? p.mochila.length : it.contenido?.length) ? ' Всё содержимое тоже пропадёт.' : ''}`))) { upd((x) => { quitar(x, lugar); }); onClose(); } }}>{L('Tirar', 'Выбросить')}</button>
      </div>}>
      <ListaDatos datos={datosObjeto(it)} />
      {it.descripcion && <TextoLargo texto={it.descripcion} />}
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
      {(() => { const h = lugar.zona === 'cinturon' ? huecosCinturon(it) : espaciosItem(it); return lugar.zona === 'equipo' ? <p className="nota">{L('Puesto: no cuenta para la carga.', 'Надето: в груз не считается.')}{it.tipo === 'mochila' ? L(` Lleva dentro ${p.mochila.length} objeto${p.mochila.length === 1 ? '' : 's'}: si te la quitas, van con ella.`, ` Внутри предметов: ${p.mochila.length}; если снять, они останутся в нём.`) : ''}</p>
        : <p className="nota">{L(`Ocupa ${h} hueco${h > 1 ? 's' : ''}${esContenedor(it) ? ', con su munición dentro' : ''}.`, `Занимает ячеек: ${h}${esContenedor(it) ? ', вместе с боеприпасами' : ''}.`)}{it.contenido?.length ? L(` Lleva dentro ${it.contenido.length} objeto${it.contenido.length === 1 ? '' : 's'}.`, ` Внутри предметов: ${it.contenido.length}.`) : ''}</p>; })()}
      <Etiqueta texto="Descripción"><Texto multilinea filas={4} valor={it.descripcion} set={(v) => set((y) => { y.descripcion = v; })} /></Etiqueta>
      {vender && <ModalVender lugar={lugar} onClose={() => setVender(false)} onVendido={onClose} />}
      {equipar && (
        <Modal titulo="¿Dónde lo equipas?" onClose={() => setEquipar(false)}>
          <div className="lista-opciones">
            {RANURAS_EQUIPO.filter((r) => cabeEnRanura(r.id, it.tipo)).map((r) => <button key={r.id} className="btn" onClick={() => mover({ zona: 'equipo', r: r.id })}>{r.icono} {tr(r.nombre)}{p.equipo[r.id] ? L(` (cambia ${p.equipo[r.id]!.nombre})`, ` (заменит «${p.equipo[r.id]!.nombre}»)`) : ''}</button>)}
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
    </Modal>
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
    upd((x) => {
      const y = leer(x, lugar); if (!y) return;
      if (cant >= y.cantidad) quitar(x, lugar); else y.cantidad -= cant;
      x.monedas[moneda] += total;
      embolsarExceso(x);
    });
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
      {ok && <p className="formula-grande">{p.monedas[moneda]} + {total} = <strong>{p.monedas[moneda] + total} {moneda}</strong></p>}
      {ok && p.monedas[moneda] + total > MAX_MONEDAS && <p className="nota">{L(`Lo que pase de ${MAX_MONEDAS} irá a la mochila en una bolsa de monedas.`, `Всё сверх ${MAX_MONEDAS} уйдёт в рюкзак отдельным кошелём.`)}</p>}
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
  /** Objeto creado ahora (no sale de la base): al añadirlo se guarda en la biblioteca de la partida. */
  const [nuevo, setNuevo] = useState(false);
  const { biblioteca } = useAlijos();
  const deBiblioteca: ObjetoBase[] = visiblesBiblioteca(biblioteca?.items).map((it) => ({ nombre: it.nombre, descripcion: it.descripcion, precio: it.precio, tipo: it.tipo, categoria: L('📚 Biblioteca de la partida', '📚 Библиотека партии'), detalles: it.detalles, maxPorEspacio: it.maxPorEspacio, item: it }));
  useEffect(() => { cargarObjetos().then(setBase); }, []);
  const sueltos = destino.zona === 'equipo' ? [...p.mochila.map((it, i) => ({ it, l: { zona: 'mochila' as const, i } })), ...p.cinturon.items.map((it, i) => ({ it, l: { zona: 'cinturon' as const, i } }))].filter(({ it }) => !it.bolsa && cabeEnRanura(destino.r, it.tipo)) : [];
  /** Hueco que solo acepta una categoría (yelmo, anillo…): el objeto nuevo será de esa categoría. */
  const tipoFijo = destino.zona === 'equipo' ? TIPO_RANURA[destino.r] : undefined;
  const nombreDestino = destino.zona === 'equipo' ? tr(RANURAS_EQUIPO.find((r) => r.id === destino.r)!.nombre) : destino.zona === 'mochila' ? L('la mochila', 'рюкзак') : L('el cinturón', 'пояс');

  if (borrador) return (
    <Modal titulo={L(`Añadir a ${nombreDestino}`, `Добавить: ${nombreDestino}`)} onClose={onClose}
      pie={<button className="btn primario" disabled={!borrador.nombre.trim()} onClick={() => {
        const b = { ...borrador, cantidad: destino.zona === 'mochila' ? borrador.cantidad : 1 };
        if (!cabe(p, b, destino)) return;
        // Los objetos creados (o editados) se marcan «propio» y van solos a la biblioteca de la partida.
        upd((x) => poner(x, nuevo || b.bonos?.length ? { ...b, propio: true } : b, destino));
        onClose();
      }}>{L('Añadir', 'Добавить')}</button>}>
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
            {sueltos.map(({ it, l }) => <button key={it.id} className="btn" onClick={() => { if (moverParte(p, upd, it, l, destino)) onClose(); }}>{td(it.nombre)} <small>({l.zona === 'mochila' ? L('mochila', 'рюкзак') : L('cinturón', 'пояс')})</small></button>)}
          </div>
          <h4>{L('Nuevo objeto', 'Новый предмет')}</h4>
        </>
      )}
      {!base ? <p>{L('Cargando base de objetos…', 'Загружаю базу предметов…')}</p> : (
        <Buscador<ObjetoBase>
          items={[...deBiblioteca, ...base]} texto={(o) => [o.nombre, o.subtipo].filter(Boolean).join(' · ')} placeholder="Busca el objeto…" crear={L('objeto', 'предмет')}
          filtro={(o) => !tipoFijo || o.tipo === tipoFijo}
          render={(o) => <span className="res-conjuro"><strong>{o.item ? '📚 ' : ''}{td(o.nombre)}</strong><small>{td(o.categoria)}{nombreTamano(o) ? ` · ${nombreTamano(o)}` : ''}{o.precio ? ` · ${o.precio}` : ''}{o.detalles?.['Daño'] ? ` · ${o.detalles['Daño']}` : ''}{o.detalles?.['Clase de armadura'] ? ` · ${L('CA', 'КД')} ${o.detalles['Clase de armadura']}` : ''}</small></span>}
          onElegir={(o) => { setNuevo(typeof o === 'string'); setElegido(typeof o === 'string' || o.item ? null : o); setBorrador(typeof o === 'string'
            ? conTipo({ id: uid(), nombre: o, descripcion: '', precio: '', cantidad: 1, tipo: 'otro', tamano: 'mediano' }, tipoFijo ?? 'otro')
            : o.item ? { ...structuredClone(o.item), id: uid(), cantidad: 1 }
            : itemDeBase(o, uid())); }}
        />
      )}
    </Modal>
  );
}

// ------------------------------------------------------------ Equipo de viaje
const CUERDAS = [
  { id: 'cañamo', nombre: 'Cáñamo', precio: '1 po', info: 'Romper CD 10 · CA 5 · 1 PG' },
  { id: 'seda', nombre: 'Seda', precio: '10 po', info: 'Romper CD 17 · CA 10 · 10 PG' },
  { id: 'araña', nombre: 'Seda de araña', precio: '100 po', info: 'Romper CD 25 · CA 15 · 30 PG' },
] as const;
const ROPAS = [
  { id: 'templado', nombre: 'Clima templado', precio: '155 pc' },
  { id: 'frio', nombre: 'Clima frío', precio: '80 pp' },
  { id: 'calido', nombre: 'Clima cálido', precio: '5 po' },
] as const;
const TIENDAS = [
  ['P. clima templado', '6 po'], ['P. clima frío', '30 po'], ['P. clima cálido', '18 po'],
  ['M. clima templado', '9 po'], ['M. clima frío', '45 po'], ['M. clima cálido', '27 po'],
  ['G. clima templado', '14 po'], ['G. clima frío', '70 po'], ['G. clima cálido', '42 po'],
];

const nombreTienda = (n: string) => idioma() !== 'ru' ? n : n.replace(/^P\./, 'Мал.').replace(/^M\./, 'Ср.').replace(/^G\./, 'Бол.').replace('clima templado', 'умеренный').replace('clima frío', 'холодный').replace('clima cálido', 'жаркий');

function Rombos({ n, max, set }: { n: number; max: number; set: (n: number) => void }) {
  return <span className="rombos">{Array.from({ length: max }, (_, i) => <button key={i} className={i < n ? 'on' : ''} onClick={() => set(i < n && i === n - 1 ? i : i + 1)} aria-label={`${i + 1}`}>◆</button>)}</span>;
}

type CampoViaje = 'cuerda' | 'ropa' | 'tienda';
/** El objeto de inventario que corresponde a una opción marcada del equipo de viaje. */
function itemViaje(campo: CampoViaje, id: string): Item {
  const base = { id: uid(), cantidad: 1, tipo: 'otro' as const };
  if (campo === 'cuerda') { const c = CUERDAS.find((x) => x.id === id)!; return { ...base, nombre: `Cuerda de ${c.nombre.toLowerCase()} (50 pies)`, precio: c.precio, descripcion: c.info }; }
  if (campo === 'ropa') { const c = ROPAS.find((x) => x.id === id)!; return { ...base, nombre: `Ropa de viaje (${c.nombre.toLowerCase()})`, precio: c.precio, descripcion: '' }; }
  const t = TIENDAS.find(([n]) => n === id)!;
  return { ...base, nombre: `Tienda de campaña (${t[0]})`, precio: t[1], descripcion: 'P. = pequeña, M. = mediana, G. = grande.' };
}
/** ¿Dónde tienes ya ese objeto (mochila, cinturón o equipado)? */
function buscarObjeto(p: Personaje, nombre: string): Lugar | null {
  const igual = (it: Item | null | undefined) => !!it && it.nombre.trim().toLowerCase() === nombre.toLowerCase();
  const m = p.mochila.findIndex(igual); if (m >= 0) return { zona: 'mochila', i: m };
  const c = p.cinturon.items.findIndex(igual); if (c >= 0) return { zona: 'cinturon', i: c };
  const r = RANURAS_EQUIPO.find((x) => igual(p.equipo[x.id])); return r ? { zona: 'equipo', r: r.id } : null;
}
const textoLugar = (l: Lugar) => l.zona !== 'equipo' ? (l.zona === 'mochila' ? L('en la mochila', 'в рюкзаке') : L('en el cinturón', 'на поясе')) : L(`equipado (${nombreRanura(l.r)})`, `надет (${nombreRanura(l.r)})`);

function EquipoViaje() {
  const { p, upd } = useFicha();
  const v = p.viaje;
  const s = (f: (v: Personaje['viaje']) => void) => upd((x) => f(x.viaje));
  const [nota, setNota] = useState('');
  // Solo uno marcado. Otro distinto: si ya lo tienes en el inventario se intercambian; si no, se crea y el antiguo va a la mochila (o donde digas).
  const [pregunta, setPregunta] = useState<{ campo: CampoViaje; id: string; nuevo: Item; antiguo: Item; existe: Lugar | null; dondeAntiguo?: boolean } | null>(null);
  const elegir = (campo: CampoViaje, id: string) => {
    setNota('');
    if (v[campo] === id) { s((x) => { x[campo] = '' as never; }); return; } // Volver a pulsar = quitarlo (como tirarlo).
    if (!v[campo]) { s((x) => { x[campo] = id as never; }); return; }
    const nuevo = itemViaje(campo, id);
    setPregunta({ campo, id, nuevo, antiguo: itemViaje(campo, v[campo]), existe: buscarObjeto(p, nuevo.nombre) });
  };
  const marcar = (x: Personaje, q: NonNullable<typeof pregunta>) => { x.viaje[q.campo] = q.id as never; };
  const intercambiar = () => {
    const q = pregunta!; const l = q.existe!;
    upd((x) => {
      marcar(x, q);
      const y = leer(x, l);
      if (y && y.cantidad > 1) {
        // Montón de varias: se marca solo una; las demás se quedan y el antiguo se guarda en el mismo sitio (o se apila con otro igual).
        y.cantidad -= 1;
        if (l.zona === 'mochila') meterEnMochila(x, q.antiguo); else guardarOSuelo(x, q.antiguo);
      } else if (l.zona === 'equipo') x.equipo[l.r] = q.antiguo;
      else (l.zona === 'mochila' ? x.mochila : x.cinturon.items).splice(l.i, 1, q.antiguo);
    });
    setNota(L(`«${q.nuevo.nombre}» marcado; «${q.antiguo.nombre}» queda ${textoLugar(l)}.`, `Отмечено «${q.nuevo.nombre}»; «${q.antiguo.nombre}» — ${textoLugar(l)}.`));
    setPregunta(null);
  };
  const crear = () => {
    const q = pregunta!;
    if (!cabeEnMochila(p, q.antiguo)) { setPregunta({ ...q, dondeAntiguo: true }); return; }
    upd((x) => { marcar(x, q); meterEnMochila(x, q.antiguo); });
    setNota(L(`«${q.nuevo.nombre}» marcado; «${q.antiguo.nombre}» va a la mochila.`, `Отмечено «${q.nuevo.nombre}»; «${q.antiguo.nombre}» — в рюкзак.`));
    setPregunta(null);
  };
  const dejarAntiguo = (d: 'cinturon' | 'suelo' | 'tirar' | RanuraEquipo) => {
    const q = pregunta!;
    upd((x) => {
      marcar(x, q);
      if (d === 'cinturon') alCinturon(x, q.antiguo);
      else if (d === 'suelo') x.suelo = [...(x.suelo ?? []), q.antiguo];
      else if (d !== 'tirar') x.equipo[d] = q.antiguo;
    });
    setPregunta(null);
  };
  const huecosLibres = RANURAS_EQUIPO.filter((r) => !p.equipo[r.id] && cabeEnRanura(r.id, 'otro'));
  const modal = pregunta && (
    <Modal titulo={pregunta.nuevo.nombre} onClose={() => setPregunta(null)}>
      {pregunta.dondeAntiguo ? <>
        <p>{L(`La mochila está llena. ¿Dónde quieres dejar «${pregunta.antiguo.nombre}»?`, `Рюкзак полон. Куда деть «${pregunta.antiguo.nombre}»?`)}</p>
        <div className="lista-opciones">
          {cabeCinturon(p, pregunta.antiguo) && <button className="btn" onClick={() => dejarAntiguo('cinturon')}>{L('Al cinturón', 'На пояс')}</button>}
          {huecosLibres.map((r) => <button key={r.id} className="btn" onClick={() => dejarAntiguo(r.id)}>{r.icono} {tr(r.nombre)}</button>)}
          <button className="btn" onClick={() => dejarAntiguo('suelo')}>🪨 {L('Dejarlo en el suelo', 'Оставить на земле')}</button>
          <button className="btn peligro-suave" onClick={() => dejarAntiguo('tirar')}>🗑 {L('Tirarlo', 'Выбросить')}</button>
        </div>
      </> : pregunta.existe ? <>
        <p>{L(`Ya posees «${pregunta.nuevo.nombre}» ${textoLugar(pregunta.existe)}. ¿Intercambiar? Se marcará el nuevo y «${pregunta.antiguo.nombre}» ocupará su sitio.`, `У тебя уже есть «${pregunta.nuevo.nombre}» ${textoLugar(pregunta.existe)}. Поменять? Новое будет отмечено, а «${pregunta.antiguo.nombre}» займёт его место.`)}</p>
        <div className="lista-opciones">
          <button className="btn primario" onClick={intercambiar}>{L('Sí, intercambiar', 'Да, поменять')}</button>
          <button className="btn" onClick={() => setPregunta(null)}>{L('No', 'Нет')}</button>
        </div>
      </> : <>
        <p>{L(`¿Crear y equipar «${pregunta.nuevo.nombre}»? «${pregunta.antiguo.nombre}» irá a la mochila.`, `Создать и отметить «${pregunta.nuevo.nombre}»? «${pregunta.antiguo.nombre}» пойдёт в рюкзак.`)}</p>
        <div className="lista-opciones">
          <button className="btn primario" onClick={crear}>{L('Sí, crear y equipar', 'Да, создать')}</button>
          <button className="btn" onClick={() => setPregunta(null)}>{L('No', 'Нет')}</button>
        </div>
      </>}
    </Modal>
  );
  return (
    <Seccion titulo="Equipo de viaje">
      <ul className="viaje">
        <li><span className="v-nombre">{L('Raciones', 'Пайки')} <small>(5 pp/u)</small></span><Rombos n={v.raciones} max={7} set={(n) => s((x) => { x.raciones = n; })} /></li>
        <li><span className="v-nombre">{L('Odre 2L', 'Бурдюк 2 л')} <small>(1 po)</small></span><Rombos n={v.odre} max={2} set={(n) => s((x) => { x.odre = n; })} /></li>
        <li><span className="v-nombre">{L('Pedernal', 'Огниво')} <small>(1 po · {L('10 usos', '10 раз')})</small></span><Rombos n={v.pedernal} max={10} set={(n) => s((x) => { x.pedernal = n; })} /></li>
        <li><span className="v-nombre">{L('Antorchas', 'Факелы')} <small>(1 pc/u)</small></span><Rombos n={v.antorchas} max={10} set={(n) => s((x) => { x.antorchas = n; })} /></li>
        <li className="bloque"><span className="v-nombre">{L('Cuerda de 50 pies', 'Верёвка 50 фт')} <small>({L('máx.', 'макс.')} 1)</small></span>
          <div className="opciones-viaje">{CUERDAS.map((c) => <button key={c.id} className={`opc ${v.cuerda === c.id ? 'sel' : ''}`} onClick={() => elegir('cuerda', c.id)}><strong>{tr(c.nombre)}</strong> <small>({c.precio})</small><em>{idioma() === 'ru' ? c.info.replace('Romper CD', 'Разорвать Сл').replace('CA', 'КД').replace('PG', 'хитов') : c.info}</em></button>)}</div></li>
        <li className="bloque"><span className="v-nombre">{L('Ropa de viaje', 'Дорожная одежда')} <small>({L('máx.', 'макс.')} 1)</small></span>
          <div className="opciones-viaje">{ROPAS.map((c) => <button key={c.id} className={`opc ${v.ropa === c.id ? 'sel' : ''}`} onClick={() => elegir('ropa', c.id)}><strong>{tr(c.nombre)}</strong> <small>({c.precio})</small></button>)}</div></li>
        <li><label className="v-nombre"><input type="checkbox" checked={v.sacoDormir} onChange={(e) => s((x) => { x.sacoDormir = e.target.checked; })} /> {L('Saco de dormir', 'Спальник')} <small>(1 pp)</small></label></li>
        <li><label className="v-nombre"><input type="checkbox" checked={v.manta} onChange={(e) => s((x) => { x.manta = e.target.checked; })} /> {L('Manta invernal', 'Зимнее одеяло')} <small>(5 pp)</small></label></li>
        <li className="bloque"><span className="v-nombre">{L('Tienda de campaña', 'Палатка')} <small>({L('máx.', 'макс.')} 1)</small></span>
          <div className="opciones-viaje tiendas">{TIENDAS.map(([n, pr]) => <button key={n} className={`opc ${v.tienda === n ? 'sel' : ''}`} onClick={() => elegir('tienda', n)}>{nombreTienda(n)} <small>({pr})</small></button>)}</div></li>
      </ul>
      {nota && <p className="exito">🎒 {nota}</p>}
      {modal}
      <p className="nota pequena">{L('Cuerda, ropa y tienda: solo se marca una. Si eliges otra, te pregunta si intercambiarla o crearla; volver a pulsar la marcada la quita.', 'Верёвка, одежда и палатка: отмечается одна. При выборе другой спросит, поменять или создать; повторное нажатие снимает отметку.')}</p>
    </Seccion>
  );
}

// ------------------------------------------------------------ Monedas
function Monedas() {
  const { p, upd, ajeno } = useFicha();
  const puedeRobar = useSoyMaster(p.id) || ajeno;
  const [robar, setRobar] = useState(false);
  const [sumar, setSumar] = useState<{ m: Moneda; signo: 1 | -1 } | null>(null);
  const [conv, setConv] = useState(false);
  const bolsas = [...p.mochila, ...p.cinturon.items].filter((it) => it.bolsa);
  const totalPO = (MONEDAS.reduce((s, m) => s + p.monedas[m] * VALOR_PC[m], 0) + bolsas.reduce((s, it) => s + it.bolsa!.cantidad * VALOR_PC[it.bolsa!.moneda], 0)) / 100;
  const [aviso, setAviso] = useState('');
  // Si ya había más de 500 (personajes antiguos), lo pasamos a bolsas en la mochila.
  useEffect(() => {
    if (MONEDAS.some((m) => p.monedas[m] > MAX_MONEDAS) && espaciosLibresMochila(p) > 0) { upd((x) => { embolsarExceso(x); }); setAviso(L('Lo que pasaba de 500 se ha guardado en bolsas en la mochila.', 'Всё сверх 500 сложено в кошели в рюкзаке.')); }
  }, [p.monedas, p.mochila, upd]);
  return (
    <Seccion titulo="Bolsas de monedas" extra={<button className="btn enlace pequeno" onClick={() => setConv(true)}>⇄ {L('Convertir', 'Обменять')}</button>}>
      <ul className="monedas">
        {MONEDAS.map((m) => {
          const lleno = p.monedas[m] > MAX_MONEDAS;
          return (
            <li key={m} className={`moneda m-${m} ${lleno ? 'llena' : ''}`}>
              <span className="ficha-moneda">{m}</span>
              <span className="m-nombre">{T(RU_MONEDAS, NOMBRE_MONEDA[m])}<small>{m === 'PO' ? '' : m === 'PC' ? '1 PO = 100 PC' : m === 'PP' ? '1 PO = 10 PP' : m === 'PE' ? '1 PO = 5 PE' : m === 'PL' ? '1 PL = 7 PO' : '1 PM = 100 PO'}</small></span>
              <button className="btn redondo" onClick={() => setSumar({ m, signo: -1 })} aria-label={L('Restar', 'Отнять')}>−</button>
              <span className="m-valor">{p.monedas[m]}<small>/{MAX_MONEDAS}</small></span>
              <button className="btn redondo primario" onClick={() => setSumar({ m, signo: 1 })} aria-label={L('Añadir', 'Добавить')}>+</button>
            </li>
          );
        })}
      </ul>
      {aviso && <p className="exito">💰 {aviso}</p>}
      {bolsas.length > 0 && <p className="nota">{L(`Además llevas ${bolsas.length} bolsa${bolsas.length > 1 ? 's' : ''} llena${bolsas.length > 1 ? 's' : ''}:`, `Ещё полных кошелей: ${bolsas.length} —`)} {bolsas.map((it) => `${it.bolsa!.cantidad} ${it.bolsa!.moneda}`).join(', ')}. {L('Tócala en la mochila para sacar monedas.', 'Нажми на кошель в рюкзаке, чтобы достать монеты.')}</p>}
      <p className="nota">{L('Valor total', 'Всего')}{bolsas.length ? L(' (con bolsas)', ' (с кошелями)') : ''}: {totalPO.toLocaleString(idioma(), { maximumFractionDigits: 2 })} po.</p>
      {puedeRobar && <button className="btn robar" onClick={() => setRobar(true)}>🫳 {L('Robar monedas', 'Украсть монеты')}</button>}
      {robar && <ModalRobarMonedas onClose={() => setRobar(false)} />}
      {sumar && <ModalSumar m={sumar.m} signo={sumar.signo} onClose={() => setSumar(null)} />}
      {conv && <ModalConvertir onClose={() => setConv(false)} />}
    </Seccion>
  );
}

/** El máster roba monedas: salen de la bolsa del jugador y van a su botín como una bolsita. */
function ModalRobarMonedas({ onClose }: { onClose: () => void }) {
  const { p, upd } = useFicha();
  const botin = useBotin(false);
  const [m, setM] = useState<Moneda>(MONEDAS.find((x) => p.monedas[x] > 0) ?? 'PO');
  const [txt, setTxt] = useState('');
  const n = parseInt(txt, 10);
  const ok = !isNaN(n) && n > 0 && n <= p.monedas[m];
  const robar = async () => {
    if (!ok) return;
    if (!(await botin.cambiar((l) => [...l, { ...bolsaMonedas(m, n), robadoA: p.nombre || undefined }]))) return;
    upd((x) => { x.monedas[m] = Math.max(0, x.monedas[m] - n); });
    onClose();
  };
  return (
    <Modal titulo={L('Robar monedas', 'Украсть монеты')} onClose={onClose}
      pie={<button className="btn primario" disabled={!ok} onClick={robar}>🫳 {L('Robar', 'Украсть')}{ok ? ` ${n} ${m}` : ''}</button>}>
      <div className="segmentado">
        {MONEDAS.map((x) => <button key={x} className={m === x ? 'activo' : ''} onClick={() => setM(x)}>{x} ({p.monedas[x]})</button>)}
      </div>
      <Etiqueta texto={L(`Cuántas (máx. ${p.monedas[m]})`, `Сколько (макс. ${p.monedas[m]})`)}><input className="campo" inputMode="numeric" value={txt} onChange={(e) => setTxt(e.target.value.replace(/\D/g, ''))} /></Etiqueta>
      <p className="nota">{L('Irán a tu botín como una bolsita de monedas. Al dársela a un jugador, la abre desde su mochila.', 'Они попадут в твою добычу как мешочек с монетами. Игрок, которому его отдашь, откроет его из рюкзака.')}</p>
    </Modal>
  );
}

function ModalSumar({ m, signo, onClose }: { m: Moneda; signo: 1 | -1; onClose: () => void }) {
  const { p, upd } = useFicha();
  const [n, setN] = useState('');
  const v = parseInt(n, 10);
  const nuevo = isNaN(v) ? p.monedas[m] : p.monedas[m] + signo * v;
  const bolsasNecesarias = nuevo > MAX_MONEDAS ? Math.ceil((nuevo - MAX_MONEDAS) / MAX_MONEDAS) : 0;
  const huecos = espaciosLibresMochila(p);
  const noCabe = bolsasNecesarias > huecos;
  const ok = !isNaN(v) && v > 0 && nuevo >= 0 && !noCabe;
  const aplicar = () => { if (!ok) return; upd((x) => { x.monedas[m] = nuevo; embolsarExceso(x); }); onClose(); };
  return (
    <Modal titulo={`${signo > 0 ? L('Añadir', 'Добавить') : L('Gastar', 'Потратить')} ${T(RU_MONEDAS, NOMBRE_MONEDA[m]).toLowerCase()} (${m})`} onClose={onClose}
      pie={<button className="btn primario" disabled={!ok} onClick={aplicar}>{signo > 0 ? L('Añadir', 'Добавить') : L('Gastar', 'Потратить')}</button>}>
      <form onSubmit={(e) => { e.preventDefault(); aplicar(); }}>
        <input className="campo grande" autoFocus inputMode="numeric" value={n} onChange={(e) => setN(e.target.value.replace(/\D/g, ''))} placeholder="0" />
      </form>
      <p className="formula-grande">{p.monedas[m]} {signo > 0 ? '+' : '−'} {isNaN(v) ? 0 : v} = <strong>{nuevo}</strong></p>
      {nuevo < 0 && <p className="error">{L('No tienes tantas.', 'Столько нет.')}</p>}
      {noCabe && <p className="error">{L(`Harían falta ${bolsasNecesarias} bolsas de ${MAX_MONEDAS} y en la mochila solo quedan ${huecos} hueco${huecos === 1 ? '' : 's'}.`, `Нужно кошелей по ${MAX_MONEDAS}: ${bolsasNecesarias}, а в рюкзаке свободно ячеек: ${huecos}.`)}</p>}
      {nuevo > MAX_MONEDAS && !noCabe && (idioma() === 'ru'
        ? <p className="nota">Больше {MAX_MONEDAS}: кошелей по {MAX_MONEDAS} {m} уйдёт в рюкзак — {Math.floor((nuevo - 1) / MAX_MONEDAS)}, в основном останется {nuevo - Math.floor((nuevo - 1) / MAX_MONEDAS) * MAX_MONEDAS}.</p>
        : <p className="nota">Pasas de {MAX_MONEDAS}: {Math.floor((nuevo - 1) / MAX_MONEDAS)} bolsa{nuevo > 2 * MAX_MONEDAS + 1 ? 's' : ''} de {MAX_MONEDAS} {m} irá{nuevo > 2 * MAX_MONEDAS + 1 ? 'n' : ''} a la mochila y te quedarán {nuevo - Math.floor((nuevo - 1) / MAX_MONEDAS) * MAX_MONEDAS} en la bolsa.</p>)}
    </Modal>
  );
}

function ModalConvertir({ onClose }: { onClose: () => void }) {
  const { p, upd } = useFicha();
  const [desde, setDesde] = useState<Moneda>('PC');
  const [hacia, setHacia] = useState<Moneda>('PO');
  const [n, setN] = useState('');
  const r = convertir(p.monedas, desde, hacia, parseInt(n, 10));
  return (
    <Modal titulo="Convertir monedas" onClose={onClose}
      pie={<button className="btn primario" disabled={!r.ok} onClick={() => { if (r.monedas) upd((x) => { x.monedas = r.monedas!; embolsarExceso(x); }); onClose(); }}>{L('Convertir', 'Обменять')}</button>}>
      <div className="conversion">
        <Etiqueta texto="De"><select className="campo" value={desde} onChange={(e) => setDesde(e.target.value as Moneda)}>{MONEDAS.map((m) => <option key={m} value={m}>{m} · {T(RU_MONEDAS, NOMBRE_MONEDA[m])} ({p.monedas[m]})</option>)}</select></Etiqueta>
        <Etiqueta texto="Cantidad"><input className="campo" inputMode="numeric" value={n} onChange={(e) => setN(e.target.value.replace(/\D/g, ''))} placeholder="0" /></Etiqueta>
        <button className="btn" onClick={() => setN(String(p.monedas[desde]))}>{L('Todas', 'Все')}</button>
        <Etiqueta texto={L('A', 'В')}><select className="campo" value={hacia} onChange={(e) => setHacia(e.target.value as Moneda)}>{MONEDAS.map((m) => <option key={m} value={m}>{m} · {T(RU_MONEDAS, NOMBRE_MONEDA[m])}</option>)}</select></Etiqueta>
      </div>
      {n && (r.ok ? (
        <p className="exito">{L('Recibes', 'Получишь')} <strong>{r.monedas![hacia] - p.monedas[hacia]} {hacia}</strong>{r.resto ? L(`; ${r.resto} ${desde} sobran y se quedan en la bolsa`, `; остаток ${r.resto} ${desde} останется в кошеле`) : ''}.</p>
      ) : <p className="error">{r.error}</p>)}
      {r.ok && r.monedas![hacia] > MAX_MONEDAS && <p className="nota">{L(`Lo que pase de ${MAX_MONEDAS} ${hacia} irá a la mochila en una bolsa de monedas.`, `Всё сверх ${MAX_MONEDAS} ${hacia} уйдёт в рюкзак отдельным кошелём.`)}</p>}
    </Modal>
  );
}
