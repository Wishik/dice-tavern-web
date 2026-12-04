import { useCallback, useEffect, useRef, useState } from 'react';
import { L, idioma } from '../i18n';
import { td } from '../datosRu';
import { Etiqueta, ListaDatos, Modal, Numero, Texto, TextoLargo } from '../ui';
import { cargar, useDatos, type Dote } from '../data';
import { cambiarItems } from '../alijos';
import { bibliotecaDe, clave, guardarEnBiblioteca, paraBiblioteca, quitarDeBiblioteca, visiblesBiblioteca } from '../bibliotecaObjetos';
import { mismoNombre, type BibliotecaExtra, type ConjuroBib, type EntradaBib, type TipoBib } from '../bibliotecaCampana';
import { uid } from '../rules';
import { ATRIBUTOS, CATEGORIAS_ITEM, type Atributo, type EntradaTexto, type Item, type Montura, type RecursoExtra } from '../types';
import { normalizarMontura } from '../personaje';
import type { ElementoPaquete, Paquete } from '../paquete';
import { BarraBiblioteca, BotonExportarUno } from './ExportarBiblioteca';
import type { Miembro, Partida } from '../partidas';
import { Conocimientos, type Apartado, type Entrada } from './Conocimientos';
import { BloqueMonstruo, cambiarCombate, cambiarCriaturas, combateDePartida, criaturasDe, type Monstruo } from './Combate';
import { EditorCriatura, nueva, vdTexto } from './CriaturasPropias';
import { ModalAnadirSuelo } from './SueloMaster';
import { textoBonos } from './TabInventario';

const APARTADOS: Apartado[] = [
  { id: 'objetos', es: 'Objetos', ru: 'Предметы', icono: '🎒' },
  { id: 'criaturas', es: 'Criaturas', ru: 'Существа', icono: '🐉' },
  { id: 'conjuros', es: 'Conjuros', ru: 'Заклинания', icono: '✨' },
  { id: 'dotes', es: 'Dotes', ru: 'Черты', icono: '⭐' },
  { id: 'rasgos', es: 'Rasgos', ru: 'Особенности', icono: '🧬' },
  { id: 'recursos', es: 'Recursos', ru: 'Ресурсы', icono: '🔋' },
  { id: 'monturas', es: 'Monturas', ru: 'Скакуны', icono: '🐎' },
];
const NOMBRE_TIPO: Record<TipoBib, [string, string]> = { conjuros: ['conjuro', 'заклинание'], dotes: ['dote', 'черту'], rasgos: ['rasgo', 'особенность'], recursos: ['recurso', 'ресурс'], monturas: ['montura', 'скакуна'] };
const nombreCat = (t: Item['tipo']) => { const c = CATEGORIAS_ITEM.find((x) => x.id === (t === 'pocion' ? 'consumible' : t)); return c ? L(c.nombre, c.ru) : L('Otro', 'Другое'); };
const textoNivel = (n: number) => (n ? L(`Nivel ${n}`, `${n} уровень`) : L('Truco', 'Заговор'));
const RECUPERA: Record<string, [string, string]> = { corto: ['Descanso corto', 'Короткий отдых'], largo: ['Descanso largo', 'Долгий отдых'], ambos: ['Descanso corto y largo', 'Короткий и долгий отдых'] };
const ORIGEN = () => L('Origen', 'Источник');
const DE_BIB = () => L('📚 Biblioteca', '📚 Библиотека');
const DE_JUG = () => L('👤 De los jugadores', '👤 От игроков');

export type Elemento = ConjuroBib | EntradaBib | RecursoExtra | Montura;
export const nombreDe = (x: Elemento) => ('es' in x ? x.es : x.nombre);

/**
 * «Biblioteca» del máster: como Conocimientos, pero solo con lo propio de esta campaña: objetos, criaturas, conjuros,
 * dotes, rasgos y recursos que no están en la base de datos. Se crean, editan y eliminan aquí; lo que han creado
 * los jugadores sale aparte (👤) para añadirlo con un toque.
 */
export function BibliotecaCampana({ partida, miembros }: { partida: Partida; miembros: Miembro[] }) {
  const ref = useRef({ partida, miembros });
  ref.current = { partida, miembros };
  const monstruos = useDatos<Monstruo[]>('monstruos');
  const [version, setVersion] = useState(0);
  const recargar = () => setVersion((v) => v + 1);
  const [objeto, setObjeto] = useState<Item | 'nuevo' | null>(null);
  const [criatura, setCriatura] = useState<Monstruo | null>(null);
  const [editar, setEditar] = useState<{ tipo: TipoBib; x: Elemento | null } | null>(null);
  // Si un jugador añade algo a la biblioteca de objetos, se ve aquí.
  useEffect(() => { const f = () => setVersion((v) => v + 1); window.addEventListener('alijos-cambio', f); return () => window.removeEventListener('alijos-cambio', f); }, []);
  // Lo nuevo de los jugadores (cada 4 s se recarga la partida): se vuelve a mirar si cambia.
  const firmaJugadores = JSON.stringify(miembros.map((m) => [m.pj?.propios.map((x) => x.nombre), m.pj?.creados]));
  useEffect(() => { recargar(); }, [firmaJugadores]);

  const intentar = async (f: () => Promise<unknown>) => { try { await f(); recargar(); return true; } catch (e) { alert((e as Error).message); return false; } };
  const bib = (): BibliotecaExtra => combateDePartida(ref.current.partida)?.biblioteca ?? {};
  const cambiarBib = (tipo: TipoBib, f: (l: Elemento[]) => Elemento[]) => cambiarCombate(ref.current.partida, (c) => ({ ...c, biblioteca: { ...(c.biblioteca ?? {}), [tipo]: f(((c.biblioteca ?? {})[tipo] ?? []) as Elemento[]) } }));
  const guardarElemento = (tipo: TipoBib, x: Elemento) => {
    const otro = ((bib()[tipo] ?? []) as Elemento[]).find((y) => y.id !== x.id && mismoNombre(nombreDe(y), nombreDe(x)));
    if (otro && !confirm(L(`Ya hay «${nombreDe(x)}» en la biblioteca. ¿Lo reemplazas?`, `«${nombreDe(x)}» уже есть в библиотеке. Заменить?`))) return Promise.resolve(false);
    return intentar(() => cambiarBib(tipo, (l) => [...l.filter((y) => y.id !== x.id && y !== otro), x].sort((a, b) => nombreDe(a).localeCompare(nombreDe(b), 'es'))));
  };
  const quitarElemento = (tipo: TipoBib, x: Elemento) => {
    if (!confirm(L(`¿Eliminar «${nombreDe(x)}» de la biblioteca de la campaña? (No se lo quita a quien ya lo tenga.)`, `Удалить «${nombreDe(x)}» из библиотеки кампании? (У тех, у кого есть, останется.)`))) return;
    intentar(() => cambiarBib(tipo, (l) => l.filter((y) => y.id !== x.id)));
  };

  const quitarObjeto = (it: Item) => {
    if (!confirm(L(`¿Eliminar «${it.nombre}» de la biblioteca de la campaña? (No se lo quita a quien ya lo tenga.)`, `Удалить «${it.nombre}» из библиотеки кампании? (У тех, у кого он есть, он останется.)`))) return;
    intentar(() => quitarDeBiblioteca(ref.current.partida.id, it.id));
  };
  const quitarCriatura = (m: Monstruo) => {
    if (!confirm(L(`¿Eliminar «${m.es}» de la biblioteca de la campaña?`, `Удалить «${m.es}» из библиотеки кампании?`))) return;
    intentar(() => cambiarCriaturas(ref.current.partida, (l) => l.filter((x) => x.id !== m.id)));
  };
  const guardarObjeto = async (it: Item, antes: Item | null) => {
    const p = ref.current.partida.id;
    const b = await bibliotecaDe(p).catch(() => null);
    if (!antes && b && visiblesBiblioteca(b.items).some((x) => clave(x.nombre) === clave(it.nombre))
      && !confirm(L(`Ya hay un objeto «${it.nombre}» en la biblioteca. ¿Lo reemplazas?`, `В библиотеке уже есть «${it.nombre}». Заменить?`))) return;
    const ok = await intentar(async () => {
      if (antes && b) {
        await cambiarItems(b.id, (l) => l.map((x) => (x.id === antes.id ? { ...paraBiblioteca({ ...it, propio: true }), id: antes.id } : x)));
        window.dispatchEvent(new Event('alijos-cambio'));
      } else await guardarEnBiblioteca(p, [{ ...it, propio: true }]);
    });
    if (ok) setObjeto(null);
  };
  const guardarCriatura = async (m: Monstruo) => {
    if (await intentar(() => cambiarCriaturas(ref.current.partida, (l) => (l.some((x) => x.id === m.id) ? l.map((x) => (x.id === m.id ? m : x)) : [...l, m])))) setCriatura(null);
  };

  const botones = (editarF: () => void, quitar: () => void, exp: ElementoPaquete) => (
    <div className="fila-botones bib-acciones">
      <button type="button" className="btn pequeno" onClick={editarF}>✎ {L('Editar', 'Изменить')}</button>
      <BotonExportarUno e={exp} />
      <button type="button" className="btn pequeno peligro" onClick={quitar}>🗑 {L('Eliminar', 'Удалить')}</button>
    </div>
  );
  const botonAnadir = (f: () => void) => (
    <div className="fila-botones bib-acciones"><button type="button" className="btn pequeno primario" onClick={f}>📚 {L('Añadir a la biblioteca', 'Добавить в библиотеку')}</button></div>
  );
  /** Quién lo ha creado (para lo de los jugadores). */
  const autor = (m: Miembro) => `${m.pj?.nombre ?? '?'} (@${m.alias})`;
  /** Lo creado por los jugadores que aún no está en la biblioteca, sin repetir. */
  function deJugadores<T>(lista: (m: Miembro) => T[], nombre: (x: T) => string, ya: string[]): { x: T; quien: string[] }[] {
    const out: { x: T; quien: string[] }[] = [];
    for (const m of ref.current.miembros) for (const x of m.pj ? lista(m) : []) {
      const n = nombre(x);
      if (!n.trim() || ya.some((y) => mismoNombre(y, n))) continue;
      const hay = out.find((o) => mismoNombre(nombre(o.x), n));
      if (hay) { if (!hay.quien.includes(autor(m))) hay.quien.push(autor(m)); } else out.push({ x, quien: [autor(m)] });
    }
    return out;
  }
  const lineaAutor = (quien: string[]) => <p className="nota pequena">👤 {L('Creado por', 'Создал(а)')} {quien.join(', ')}</p>;

  const cargarEntradas = useCallback(async (cat: string): Promise<Entrada[]> => {
    const origen = (de: boolean, extra: Record<string, string[]> = {}) => ({ [ORIGEN()]: [de ? DE_BIB() : DE_JUG()], ...extra });
    if (cat === 'objetos') {
      const b = await bibliotecaDe(ref.current.partida.id);
      const enBib = visiblesBiblioteca(b.items);
      const verObjeto = (it: Item) => <>
        <ListaDatos datos={{ 'Categoría': nombreCat(it.tipo), 'Precio': it.precio, ...(it.detalles ?? {}) }} />
        {it.bonos?.length ? <p className="mejoras-item">✨ {textoBonos(it)}</p> : null}
        {it.descripcion && <TextoLargo texto={it.descripcion} />}
      </>;
      const sub = (it: Item) => [nombreCat(it.tipo), it.precio, it.bonos?.length ? `✨ ${textoBonos(it)}` : ''].filter(Boolean).join(' · ');
      return [
        ...enBib.map((it) => ({ id: it.id, nombre: `📚 ${td(it.nombre)}`, sub: sub(it), filtros: origen(true, { [L('Categoría', 'Категория')]: [nombreCat(it.tipo)] }), buscar: it.descripcion,
          ver: () => <>{verObjeto(it)}{botones(() => setObjeto(it), () => quitarObjeto(it), { tipo: 'objetos', nombre: it.nombre, datos: it })}</> })),
        ...deJugadores((m) => m.pj!.propios, (x) => x.nombre, enBib.map((x) => x.nombre)).map(({ x: it, quien }, i) => ({
          id: `j${i}:${it.nombre}`, nombre: `👤 ${td(it.nombre)}`, sub: sub(it), filtros: origen(false, { [L('Categoría', 'Категория')]: [nombreCat(it.tipo)] }), buscar: it.descripcion,
          ver: () => <>{lineaAutor(quien)}{verObjeto(it)}{botonAnadir(() => intentar(() => guardarEnBiblioteca(ref.current.partida.id, [it])))}</> })),
      ];
    }
    if (cat === 'criaturas') {
      const ru = idioma() === 'ru';
      return criaturasDe(ref.current.partida).map((m) => ({
        id: m.id, nombre: `⭐ ${(ru ? m.ru : m.es) || m.es}`, sub: `${ru ? m.tipo[1] : m.tipo[0]} · ${L('VD', 'ПО')} ${vdTexto(m.vd)} · 🛡 ${m.ca} · ❤️ ${m.pg}`,
        ver: () => <><BloqueMonstruo m={m} />{botones(() => setCriatura(m), () => quitarCriatura(m), { tipo: 'criaturas', nombre: m.es, datos: m })}</>,
      }));
    }
    const tipo = cat as TipoBib;
    const enBib = (bib()[tipo] ?? []) as Elemento[];
    const ya = enBib.map(nombreDe);
    const ver = (x: Elemento) => <VerElemento tipo={tipo} x={x} />;
    const desdeBib = enBib.map((x) => ({ id: x.id, nombre: `📚 ${nombreDe(x)}`, sub: subElemento(tipo, x), buscar: textoElemento(x),
      filtros: origen(true, tipo === 'conjuros' ? { [L('Nivel', 'Уровень')]: [textoNivel((x as ConjuroBib).nivel)] } : {}),
      ver: () => <>{ver(x)}{botones(() => setEditar({ tipo, x }), () => quitarElemento(tipo, x), { tipo, nombre: nombreDe(x), datos: x })}</> }));
    let jugadores: { x: Elemento; quien: string[] }[] = [];
    if (tipo === 'conjuros') jugadores = deJugadores((m) => m.pj!.creados?.conjuros ?? [], (x) => x.nombre, ya);
    if (tipo === 'rasgos') jugadores = deJugadores((m) => m.pj!.creados?.rasgos ?? [], (x) => x.nombre, ya).map((o) => ({ ...o, x: { ...o.x, id: '' } }));
    if (tipo === 'recursos') jugadores = deJugadores((m) => m.pj!.creados?.recursos ?? [], (x) => x.es, ya);
    if (tipo === 'monturas') jugadores = deJugadores((m) => m.pj!.creados?.monturas ?? [], (x) => x.nombre, ya);
    if (tipo === 'dotes') {
      // Las dotes del manual no cuentan: solo las que el jugador se ha inventado.
      const base = await cargar<Dote[]>('dotes').catch(() => [] as Dote[]);
      jugadores = deJugadores((m) => (m.pj!.creados?.dotes ?? []).filter((d: EntradaTexto) => !base.some((b) => mismoNombre(b.nombre, d.nombre))), (x) => x.nombre, ya).map((o) => ({ ...o, x: { ...o.x, id: '' } }));
    }
    return [...desdeBib, ...jugadores.map(({ x, quien }, i) => ({ id: `j${i}:${nombreDe(x)}`, nombre: `👤 ${nombreDe(x)}`, sub: subElemento(tipo, x), buscar: textoElemento(x),
      filtros: origen(false, tipo === 'conjuros' ? { [L('Nivel', 'Уровень')]: [textoNivel((x as ConjuroBib).nivel)] } : {}),
      ver: () => <>{lineaAutor(quien)}{ver(x)}{botonAnadir(() => guardarElemento(tipo, limpiar(tipo, x)))}</> }))];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const AYUDA: Record<string, [string, string]> = {
    objetos: ['Objetos propios de esta campaña. Los de los jugadores (👤) se añaden con un toque. Salen primero (con 📚) al añadir objetos.', 'Предметы этой кампании. Предметы игроков (👤) добавляются одним касанием.'],
    criaturas: ['Criaturas creadas para esta campaña. Salen primero (con ⭐) al añadir criaturas en «Encuentro».', 'Существа этой кампании. Идут первыми (со ⭐) во «Встрече».'],
    conjuros: ['Conjuros inventados para esta campaña. Los jugadores los ven primero (con 📚) al añadir un conjuro.', 'Заклинания этой кампании. Игроки видят их первыми (с 📚) при добавлении заклинания.'],
    dotes: ['Dotes inventadas para esta campaña. Los jugadores las ven primero (con 📚) al añadir una dote.', 'Черты этой кампании. Игроки видят их первыми (с 📚).'],
    rasgos: ['Rasgos inventados para esta campaña. Los jugadores los pueden elegir al añadir un rasgo.', 'Особенности этой кампании. Игроки могут выбрать их при добавлении.'],
    recursos: ['Recursos con usos inventados para esta campaña. Los jugadores los ven al añadir un recurso.', 'Ресурсы этой кампании. Игроки видят их при добавлении ресурса.'],
    monturas: ['Monturas de esta campaña. Los jugadores las ven primero (con 📚) al añadir una montura.', 'Скакуны этой кампании. Игроки видят их первыми (с 📚).'],
  };
  const arriba = (cat: string) => {
    const crear = () => {
      if (cat === 'objetos') setObjeto('nuevo');
      else if (cat === 'criaturas') setCriatura(nueva());
      else setEditar({ tipo: cat as TipoBib, x: null });
    };
    const que = cat === 'objetos' ? L('objeto', 'предмет') : cat === 'criaturas' ? L('criatura', 'существо') : L(...NOMBRE_TIPO[cat as TipoBib]);
    return (
      <div className="bib-crear">
        {AYUDA[cat] && <p className="nota pequena">{L(...AYUDA[cat])}</p>}
        <button type="button" className="btn primario" onClick={crear}>＋ {L(`Crear ${que}`, `Создать: ${que}`)}</button>
      </div>
    );
  };

  // Todo lo de la biblioteca, para «Exportar todo» y «Exportar elementos».
  const [elementos, setElementos] = useState<ElementoPaquete[]>([]);
  useEffect(() => {
    let vivo = true;
    bibliotecaDe(partida.id).then((b) => visiblesBiblioteca(b.items)).catch(() => [] as Item[]).then((objs) => {
      if (!vivo) return;
      const extra = bib();
      setElementos([
        ...objs.map((it) => ({ tipo: 'objetos' as const, nombre: it.nombre, datos: it })),
        ...criaturasDe(partida).map((m) => ({ tipo: 'criaturas' as const, nombre: m.es, datos: m })),
        ...(['conjuros', 'dotes', 'rasgos', 'recursos', 'monturas'] as TipoBib[]).flatMap((t) => ((extra[t] ?? []) as Elemento[]).map((x) => ({ tipo: t, nombre: nombreDe(x), datos: x }))),
      ]);
    });
    return () => { vivo = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, partida.id]);
  const importar = async (paq: Paquete) => {
    const pt = ref.current.partida;
    let n = 0;
    if (paq.objetos?.length) { await guardarEnBiblioteca(pt.id, paq.objetos.map((it) => ({ ...it, id: uid(), cantidad: 1, propio: true }))); n += paq.objetos.length; }
    if (paq.criaturas?.length) { const nuevas = paq.criaturas.map((m) => ({ ...m, id: 'p-' + uid(), propia: true })); await cambiarCriaturas(pt, (l) => [...l.filter((x) => !nuevas.some((y) => mismoNombre(y.es, x.es))), ...nuevas]); n += nuevas.length; }
    const tipos = (['conjuros', 'dotes', 'rasgos', 'recursos', 'monturas'] as TipoBib[]).filter((t) => paq[t]?.length);
    if (tipos.length) await cambiarCombate(pt, (c) => {
      const b = { ...(c.biblioteca ?? {}) } as Record<TipoBib, Elemento[] | undefined>;
      for (const t of tipos) {
        const nuevos = (paq[t] as Elemento[]).map((x) => limpiar(t, x));
        n += nuevos.length;
        b[t] = [...(b[t] ?? []).filter((x) => !nuevos.some((y) => mismoNombre(nombreDe(y), nombreDe(x)))), ...nuevos].sort((a, c2) => nombreDe(a).localeCompare(nombreDe(c2), 'es'));
      }
      return { ...c, biblioteca: b as BibliotecaExtra };
    });
    recargar();
    return L(`Importados ${n} elementos a la biblioteca de la campaña (si ya había uno con el mismo nombre, se ha reemplazado).`, `Импортировано: ${n} (с тем же именем — заменено).`);
  };

  return <>
    <BarraBiblioteca elementos={elementos} onImportar={importar} textoImportar={L('Añadir a la biblioteca de la campaña', 'Добавить в библиотеку кампании')} />
    <Conocimientos apartados={APARTADOS} cargarEntradas={cargarEntradas} clave={`dicetavern.biblioteca.${partida.id}`} version={version} arriba={arriba}
      titulo={L('Biblioteca de la campaña: lo creado solo para esta partida', 'Библиотека кампании: созданное только для этой партии')} />
    {objeto && <ModalAnadirSuelo partida={partida.id} sinCantidad inicial={objeto === 'nuevo' ? undefined : objeto}
      titulo={objeto === 'nuevo' ? L('Crear objeto', 'Создать предмет') : L('Editar objeto', 'Изменить предмет')} boton={L('Guardar en la biblioteca', 'Сохранить в библиотеку')}
      onClose={() => setObjeto(null)} onAnadir={(it) => guardarObjeto({ ...it, cantidad: 1 }, objeto === 'nuevo' ? null : objeto)} />}
    {criatura && <EditorCriatura inicial={criatura} monstruos={monstruos ?? []} onCancelar={() => setCriatura(null)} onGuardar={guardarCriatura} />}
    {editar && <EditorElemento tipo={editar.tipo} inicial={editar.x} onClose={() => setEditar(null)}
      onGuardar={async (x) => { if (await guardarElemento(editar.tipo, x)) setEditar(null); }} />}
  </>;
}

const textoElemento = (x: Elemento) => ('texto' in x ? x.texto : 'descripcion' in x ? x.descripcion : x.notas ?? '');
const esMontura = (x: Elemento): x is Montura => 'caracteristicas' in x;
export const velocidadMontura = (m: Montura) => [m.velocidad.andando ? `${m.velocidad.andando} ${L('pies', 'фт')}` : '', m.velocidad.volando ? L(`vuela ${m.velocidad.volando}`, `полёт ${m.velocidad.volando}`) : '', m.velocidad.nadando ? L(`nada ${m.velocidad.nadando}`, `плавание ${m.velocidad.nadando}`) : '', m.velocidad.trepando ? L(`trepa ${m.velocidad.trepando}`, `лазание ${m.velocidad.trepando}`) : ''].filter(Boolean).join(', ');
function subElemento(tipo: TipoBib, x: Elemento): string {
  if (esMontura(x)) return [x.tipo && td(x.tipo), x.ca && `🛡 ${x.ca}`, x.pg.max && `❤️ ${x.pg.max}`, velocidadMontura(x)].filter(Boolean).join(' · ');
  if (tipo === 'conjuros') { const c = x as ConjuroBib; return [textoNivel(c.nivel), c.base ? L(`basado en ${td(c.base)}`, `на основе «${td(c.base)}»`) : ''].filter(Boolean).join(' · '); }
  if (tipo === 'recursos') { const r = x as RecursoExtra; return `${r.max} ${L('usos', 'исп.')} · ${L(...RECUPERA[r.recupera ?? 'largo'])}`; }
  const t = textoElemento(x);
  return t.length > 70 ? t.slice(0, 70) + '…' : t;
}
/** Copia limpia (con id nuevo) para guardarla en la biblioteca. */
export function limpiar(tipo: TipoBib, x: Elemento): Elemento {
  if (tipo === 'monturas') { const m = normalizarMontura(structuredClone(x as Montura)); return { ...m, id: uid(), foto: '', equipo: [], carga: [], pg: { max: m.pg.max, actual: m.pg.max } }; }
  if (tipo === 'recursos') { const r = x as RecursoExtra; return { id: `propio-${uid()}`, es: r.es, ru: r.ru || r.es, max: r.max, recupera: r.recupera ?? 'largo', notas: r.notas }; }
  if (tipo === 'conjuros') { const c = x as ConjuroBib; return { id: uid(), nombre: c.nombre, nivel: c.nivel, descripcion: c.descripcion, ...(c.base ? { base: c.base } : {}) }; }
  const e = x as EntradaBib;
  return { id: uid(), nombre: e.nombre, texto: e.texto };
}

export function VerElemento({ tipo, x }: { tipo: TipoBib; x: Elemento }) {
  if (esMontura(x)) return <VerMontura m={x} />;
  if (tipo === 'recursos') {
    const r = x as RecursoExtra;
    return <><ListaDatos datos={{ [L('Usos', 'Использований')]: String(r.max), [L('Se recupera con', 'Восстанавливается')]: L(...RECUPERA[r.recupera ?? 'largo']) }} />{r.notas && <TextoLargo texto={r.notas} />}</>;
  }
  const t = textoElemento(x);
  return t ? <TextoLargo texto={t} /> : <p className="nota">{L('Sin descripción.', 'Нет описания.')}</p>;
}

function EditorElemento(props: { tipo: TipoBib; inicial: Elemento | null; onGuardar: (x: Elemento) => void; onClose: () => void }) {
  if (props.tipo === 'monturas') return <EditorMontura inicial={props.inicial as Montura | null} onGuardar={props.onGuardar} onClose={props.onClose} />;
  return <EditorTexto {...props} />;
}
function EditorTexto({ tipo, inicial, onGuardar, onClose }: { tipo: TipoBib; inicial: Elemento | null; onGuardar: (x: Elemento) => void; onClose: () => void }) {
  const [x, setX] = useState<Elemento>(() => inicial ? structuredClone(inicial)
    : tipo === 'recursos' ? { id: `propio-${uid()}`, es: '', ru: '', max: 1, recupera: 'largo', notas: '' }
    : tipo === 'conjuros' ? { id: uid(), nombre: '', nivel: 1, descripcion: '' }
    : { id: uid(), nombre: '', texto: '' });
  const nombre = nombreDe(x);
  const que = L(...NOMBRE_TIPO[tipo]);
  const setNombre = (v: string) => setX((y) => ('es' in y ? { ...y, es: v, ru: v } : { ...y, nombre: v }));
  return (
    <Modal titulo={inicial ? L(`Editar ${que}`, `Изменить: ${que}`) : L(`Crear ${que}`, `Создать: ${que}`)} onClose={onClose}
      pie={<button className="btn primario" disabled={!nombre.trim()} onClick={() => onGuardar('es' in x ? { ...x, es: x.es.trim(), ru: x.es.trim() } : { ...x, nombre: x.nombre.trim() })}>{L('Guardar en la biblioteca', 'Сохранить в библиотеку')}</button>}>
      <Etiqueta texto={L('Nombre', 'Название')}><input className="campo" autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} /></Etiqueta>
      {tipo === 'conjuros' && <Etiqueta texto={L('Nivel', 'Уровень')}>
        <select className="campo" value={(x as ConjuroBib).nivel} onChange={(e) => setX({ ...(x as ConjuroBib), nivel: +e.target.value })}>
          {Array.from({ length: 10 }, (_, i) => <option key={i} value={i}>{textoNivel(i)}</option>)}
        </select>
      </Etiqueta>}
      {tipo === 'recursos' && <>
        <Etiqueta texto={L('Usos', 'Использований')}><Numero valor={(x as RecursoExtra).max} min={1} set={(n) => setX({ ...(x as RecursoExtra), max: n })} /></Etiqueta>
        <Etiqueta texto={L('Se recupera con', 'Восстанавливается')}>
          <select className="campo" value={(x as RecursoExtra).recupera ?? 'largo'} onChange={(e) => setX({ ...(x as RecursoExtra), recupera: e.target.value as RecursoExtra['recupera'] })}>
            {Object.entries(RECUPERA).map(([k, v]) => <option key={k} value={k}>{L(...v)}</option>)}
          </select>
        </Etiqueta>
      </>}
      <Etiqueta texto={tipo === 'recursos' ? L('Notas (se ven al descansar)', 'Заметки (видны при отдыхе)') : L('Descripción', 'Описание')}>
        <Texto multilinea filas={8} valor={textoElemento(x)} placeholder={tipo === 'conjuros' ? L('Tiempo, alcance, componentes, duración y qué hace…', 'Время, дистанция, компоненты, длительность и эффект…') : ''}
          set={(v) => setX((y) => ('texto' in y ? { ...y, texto: v } : 'descripcion' in y ? { ...y, descripcion: v } : { ...y, notas: v }))} />
      </Etiqueta>
    </Modal>
  );
}

export function VerMontura({ m }: { m: Montura }) {
  return <>
    <ListaDatos datos={{ [L('Tipo', 'Тип')]: m.tipo ? td(m.tipo) : '', 'CA': m.ca, 'PG': m.pg.max ? String(m.pg.max) : '', [L('Velocidad', 'Скорость')]: velocidadMontura(m),
      [L('Características', 'Характеристики')]: ATRIBUTOS.map((a) => `${a} ${m.caracteristicas[a]}`).join(' · ') }} />
    {m.rasgos.filter((r) => r.nombre || r.texto).map((r, i) => <div key={i}><h4 className="con-sub">{td(r.nombre)}</h4><TextoLargo texto={r.texto} /></div>)}
    {m.notas && <TextoLargo texto={m.notas} />}
  </>;
}

function EditorMontura({ inicial, onGuardar, onClose }: { inicial: Montura | null; onGuardar: (m: Montura) => void; onClose: () => void }) {
  const [m, setM] = useState<Montura>(() => (inicial ? normalizarMontura(structuredClone(inicial)) : { ...normalizarMontura({}), id: uid() }));
  const vel = (k: keyof Montura['velocidad'], v: string) => setM((x) => ({ ...x, velocidad: { ...x.velocidad, [k]: k === 'andando' ? (parseInt(v, 10) || 0) : v } }));
  const rasgo = (i: number, r: Partial<EntradaTexto> | null) => setM((x) => ({ ...x, rasgos: r ? x.rasgos.map((y, k) => (k === i ? { ...y, ...r } : y)) : x.rasgos.filter((_, k) => k !== i) }));
  return (
    <Modal titulo={inicial ? L('Editar montura', 'Изменить скакуна') : L('Crear montura', 'Создать скакуна')} onClose={onClose}
      pie={<button className="btn primario" disabled={!m.nombre.trim()} onClick={() => onGuardar({ ...m, nombre: m.nombre.trim(), pg: { max: m.pg.max, actual: m.pg.max }, rasgos: m.rasgos.filter((r) => r.nombre.trim() || r.texto.trim()) })}>{L('Guardar en la biblioteca', 'Сохранить в библиотеку')}</button>}>
      <div className="rejilla-campos">
        <Etiqueta texto={L('Nombre', 'Название')}><input className="campo" autoFocus value={m.nombre} onChange={(e) => setM({ ...m, nombre: e.target.value })} /></Etiqueta>
        <Etiqueta texto={L('Tipo (caballo, grifo…)', 'Тип (конь, грифон…)')}><input className="campo" value={m.tipo} onChange={(e) => setM({ ...m, tipo: e.target.value })} /></Etiqueta>
        <Etiqueta texto="CA"><input className="campo" value={m.ca} onChange={(e) => setM({ ...m, ca: e.target.value })} /></Etiqueta>
        <Etiqueta texto={L('PG máximos', 'Макс. хиты')}><Numero valor={m.pg.max} min={0} max={999} set={(n) => setM({ ...m, pg: { max: n, actual: n } })} /></Etiqueta>
        <Etiqueta texto={L('Andando (pies)', 'Ходьба (фт)')}><input className="campo" inputMode="numeric" value={m.velocidad.andando || ''} onChange={(e) => vel('andando', e.target.value)} /></Etiqueta>
        <Etiqueta texto={L('Volando', 'Полёт')}><input className="campo" value={m.velocidad.volando} onChange={(e) => vel('volando', e.target.value)} /></Etiqueta>
        <Etiqueta texto={L('Nadando', 'Плавание')}><input className="campo" value={m.velocidad.nadando} onChange={(e) => vel('nadando', e.target.value)} /></Etiqueta>
        <Etiqueta texto={L('Trepando', 'Лазание')}><input className="campo" value={m.velocidad.trepando} onChange={(e) => vel('trepando', e.target.value)} /></Etiqueta>
      </div>
      <h4 className="con-sub">{L('Características', 'Характеристики')}</h4>
      <div className="rejilla-car-montura">
        {ATRIBUTOS.map((a: Atributo) => <Etiqueta key={a} texto={a}><Numero valor={m.caracteristicas[a]} min={1} max={30} set={(n) => setM({ ...m, caracteristicas: { ...m.caracteristicas, [a]: n } })} /></Etiqueta>)}
      </div>
      <h4 className="con-sub">{L('Rasgos y habilidades', 'Черты и способности')}</h4>
      {m.rasgos.map((r, i) => (
        <div key={i} className="rasgo-montura-editor">
          <div className="fila"><input className="campo" placeholder={L('Nombre', 'Название')} value={r.nombre} onChange={(e) => rasgo(i, { nombre: e.target.value })} />
            <button type="button" className="quitar-enemigo" aria-label={L('Quitar', 'Убрать')} onClick={() => rasgo(i, null)}>✕</button></div>
          <Texto multilinea filas={3} valor={r.texto} set={(v) => rasgo(i, { texto: v })} />
        </div>
      ))}
      <button type="button" className="btn pequeno" onClick={() => setM({ ...m, rasgos: [...m.rasgos, { nombre: '', texto: '' }] })}>＋ {L('Rasgo', 'Черта')}</button>
      <Etiqueta texto={L('Notas', 'Заметки')}><Texto multilinea filas={3} valor={m.notas} set={(v) => setM({ ...m, notas: v })} /></Etiqueta>
    </Modal>
  );
}
