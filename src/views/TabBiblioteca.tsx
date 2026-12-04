import { useCallback, useMemo, useRef } from 'react';
import { L } from '../i18n';
import { td } from '../datosRu';
import { ListaDatos, TextoLargo } from '../ui';
import { useDatos, type Dote } from '../data';
import { firmaObjeto, objetosPropios } from '../bibliotecaObjetos';
import { mismoNombre, type ConjuroBib, type EntradaBib } from '../bibliotecaCampana';
import { cabeEnMochila, meterEnMochila, uid } from '../rules';
import { normalizarMontura } from '../personaje';
import { CATEGORIAS_ITEM, type Item, type Personaje } from '../types';
import type { ElementoPaquete, Paquete } from '../paquete';
import { useFicha } from './Ficha';
import { Conocimientos, type Apartado, type Entrada } from './Conocimientos';
import { BarraBiblioteca, BotonExportarUno } from './ExportarBiblioteca';
import { VerElemento, velocidadMontura } from './BibliotecaCampana';
import { textoBonos } from './TabInventario';

const APARTADOS: Apartado[] = [
  { id: 'objetos', es: 'Objetos', ru: 'Предметы', icono: '🎒' },
  { id: 'conjuros', es: 'Conjuros', ru: 'Заклинания', icono: '✨' },
  { id: 'dotes', es: 'Dotes', ru: 'Черты', icono: '⭐' },
  { id: 'rasgos', es: 'Rasgos', ru: 'Особенности', icono: '🧬' },
  { id: 'recursos', es: 'Recursos', ru: 'Ресурсы', icono: '🔋' },
  { id: 'monturas', es: 'Monturas', ru: 'Скакуны', icono: '🐎' },
];
const nombreCat = (t: Item['tipo']) => { const c = CATEGORIAS_ITEM.find((x) => x.id === (t === 'pocion' ? 'consumible' : t)); return c ? L(c.nombre, c.ru) : L('Otro', 'Другое'); };

/** Lo creado que lleva ahora el personaje (si lo quita o lo tira, deja de salir). */
function elementosDe(p: Personaje, dotesBase: Dote[]): ElementoPaquete[] {
  const vistos = new Set<string>();
  const objetos = objetosPropios(p).filter((it) => { const f = firmaObjeto(it); if (vistos.has(f)) return false; vistos.add(f); return true; });
  return [
    ...objetos.map((it) => ({ tipo: 'objetos' as const, nombre: it.nombre, datos: it })),
    ...p.conjuros.filter((c) => c.descripcion !== undefined && !c.origen).map((c) => ({ tipo: 'conjuros' as const, nombre: c.nombre, datos: { id: '', nombre: c.nombre, nivel: c.nivel, descripcion: c.descripcion ?? '', ...(c.base ? { base: c.base } : {}) } satisfies ConjuroBib })),
    ...p.dotes.filter((d) => d.nombre.trim() && !dotesBase.some((b) => mismoNombre(b.nombre, d.nombre))).map((d) => ({ tipo: 'dotes' as const, nombre: d.nombre, datos: { id: '', nombre: d.nombre, texto: d.texto } satisfies EntradaBib })),
    ...p.rasgos.filter((r) => r.nombre.trim()).map((r) => ({ tipo: 'rasgos' as const, nombre: r.nombre, datos: { id: '', nombre: r.nombre, texto: r.texto } satisfies EntradaBib })),
    ...(p.recursosExtra ?? []).filter((r) => r.id.startsWith('propio-')).map((r) => ({ tipo: 'recursos' as const, nombre: r.es, datos: r })),
    ...p.monturas.map((m) => ({ tipo: 'monturas' as const, nombre: m.nombre || L('Sin nombre', 'Без имени'), datos: { ...m, foto: '', equipo: [], carga: [] } })),
  ];
}

/** Pestaña «Biblioteca»: lo que ha creado este personaje y lleva encima. Se exporta e importa con un código. */
export function TabBiblioteca() {
  const { p, upd } = useFicha();
  const dotesBase = useDatos<Dote[]>('dotes');
  const elementos = useMemo(() => elementosDe(p, dotesBase ?? []), [p, dotesBase]);
  const ref = useRef(elementos);
  ref.current = elementos;
  // Cambia cuando cambia lo que hay: la lista se vuelve a cargar.
  const firma = JSON.stringify(elementos.map((e) => [e.tipo, e.nombre, e.datos]));
  const version = useMemo(() => { let h = 0; for (let i = 0; i < firma.length; i++) h = (h * 31 + firma.charCodeAt(i)) | 0; return h; }, [firma]);

  const cargarEntradas = useCallback(async (cat: string): Promise<Entrada[]> => ref.current.filter((e) => e.tipo === cat).map((e, i) => {
    const exp = <div className="fila-botones bib-acciones"><BotonExportarUno e={e} /></div>;
    if (e.tipo === 'objetos') {
      const it = e.datos as Item;
      return { id: `${i}:${it.id}`, nombre: `✨ ${td(it.nombre)}`, sub: [nombreCat(it.tipo), it.bonos?.length ? textoBonos(it) : ''].filter(Boolean).join(' · '), buscar: it.descripcion,
        filtros: { [L('Categoría', 'Категория')]: [nombreCat(it.tipo)] },
        ver: () => <><ListaDatos datos={{ 'Categoría': nombreCat(it.tipo), 'Precio': it.precio, ...(it.detalles ?? {}) }} />
          {it.bonos?.length ? <p className="mejoras-item">✨ {textoBonos(it)}</p> : null}{it.descripcion && <TextoLargo texto={it.descripcion} />}{exp}</> };
    }
    const tipo = e.tipo as 'conjuros' | 'dotes' | 'rasgos' | 'recursos' | 'monturas';
    const d = e.datos as Parameters<typeof VerElemento>[0]['x'];
    const sub = tipo === 'conjuros' ? ((d as ConjuroBib).nivel ? L(`Nivel ${(d as ConjuroBib).nivel}`, `${(d as ConjuroBib).nivel} уровень`) : L('Truco', 'Заговор'))
      : tipo === 'monturas' ? velocidadMontura(normalizarMontura(d as never)) : undefined;
    return { id: `${i}:${e.nombre}`, nombre: e.nombre, sub, ver: () => <><VerElemento tipo={tipo} x={d} />{exp}</> };
  }), []);

  const importar = (paq: Paquete) => {
    const sin: string[] = [];
    let n = 0;
    upd((x) => {
      for (const it of paq.objetos ?? []) {
        const nuevo: Item = { ...it, id: uid(), cantidad: 1, propio: true, descripcion: it.descripcion ?? '', precio: it.precio ?? '', tipo: it.tipo ?? 'otro' };
        if (cabeEnMochila(x, nuevo)) { meterEnMochila(x, nuevo); n++; } else sin.push(it.nombre);
      }
      for (const c of paq.conjuros ?? []) if (!x.conjuros.some((y) => mismoNombre(y.nombre, c.nombre))) { x.conjuros.push({ nombre: c.nombre, nivel: c.nivel, descripcion: c.descripcion, ...(c.base ? { base: c.base } : {}) }); n++; }
      for (const d of paq.dotes ?? []) if (!x.dotes.some((y) => mismoNombre(y.nombre, d.nombre))) { x.dotes.push({ nombre: d.nombre, texto: d.texto, fuente: 'Importada' }); n++; }
      for (const r of paq.rasgos ?? []) if (!x.rasgos.some((y) => mismoNombre(y.nombre, r.nombre))) { x.rasgos.push({ nombre: r.nombre, texto: r.texto }); n++; }
      for (const r of paq.recursos ?? []) if (!(x.recursosExtra ?? []).some((y) => mismoNombre(y.es, r.es))) { x.recursosExtra = [...(x.recursosExtra ?? []), { ...r, id: `propio-${uid()}` }]; n++; }
      for (const m of paq.monturas ?? []) { const nm = { ...normalizarMontura(m), id: uid(), equipo: [], carga: [] }; nm.pg = { max: nm.pg.max, actual: nm.pg.max }; x.monturas.push(nm); n++; }
    });
    const partes = [L(`Añadidos ${n} elementos a tu personaje (lo que ya tenías con el mismo nombre no se repite).`, `Добавлено: ${n} (с тем же именем не повторяется).`)];
    if (sin.length) partes.push(L(`No cabían en la mochila: ${sin.join(', ')}.`, `Не поместились в рюкзак: ${sin.join(', ')}.`));
    if (paq.criaturas?.length) partes.push(L('Las criaturas solo se pueden importar en la biblioteca de una campaña (máster).', 'Существ можно импортировать только в библиотеку кампании (мастер).'));
    return partes.join('\n');
  };

  return (
    <div className="tab">
      <p className="nota pequena">{L('Lo que ha creado este personaje y lleva ahora: objetos, conjuros, dotes, rasgos, recursos y monturas. Si lo quitas o lo tiras, deja de salir aquí. Puedes exportarlo con un código e importarlo en otro personaje o en una campaña.', 'Созданное этим персонажем, что у него есть сейчас. Если убрать — исчезнет отсюда. Можно экспортировать кодом и импортировать в другого персонажа или кампанию.')}</p>
      <BarraBiblioteca elementos={elementos} onImportar={importar} textoImportar={L('Añadir a este personaje', 'Добавить этому персонажу')} />
      <Conocimientos apartados={APARTADOS} cargarEntradas={cargarEntradas} clave="dicetavern.bibliotecaPersonal" version={version}
        titulo={L('Tu biblioteca personal', 'Твоя личная библиотека')} />
    </div>
  );
}
