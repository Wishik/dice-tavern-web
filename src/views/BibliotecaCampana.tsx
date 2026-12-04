import { useCallback, useEffect, useRef, useState } from 'react';
import { L, idioma } from '../i18n';
import { td } from '../datosRu';
import { ListaDatos, TextoLargo } from '../ui';
import { useDatos } from '../data';
import { cambiarItems } from '../alijos';
import { bibliotecaDe, clave, guardarEnBiblioteca, paraBiblioteca, quitarDeBiblioteca, visiblesBiblioteca } from '../bibliotecaObjetos';
import { CATEGORIAS_ITEM, type Item } from '../types';
import type { Partida } from '../partidas';
import { Conocimientos, type Apartado, type Entrada } from './Conocimientos';
import { BloqueMonstruo, cambiarCriaturas, criaturasDe, type Monstruo } from './Combate';
import { EditorCriatura, nueva, vdTexto } from './CriaturasPropias';
import { ModalAnadirSuelo } from './SueloMaster';
import { textoBonos } from './TabInventario';

const APARTADOS: Apartado[] = [
  { id: 'objetos', es: 'Objetos', ru: 'Предметы', icono: '🎒' },
  { id: 'criaturas', es: 'Criaturas', ru: 'Существа', icono: '🐉' },
];
const nombreCat = (t: Item['tipo']) => { const c = CATEGORIAS_ITEM.find((x) => x.id === (t === 'pocion' ? 'consumible' : t)); return c ? L(c.nombre, c.ru) : L('Otro', 'Другое'); };

/**
 * «Biblioteca» del máster: como Conocimientos, pero solo con lo que es propio de esta campaña
 * (objetos creados por los jugadores o el máster, criaturas propias). Desde aquí se crean, se editan y se eliminan.
 */
export function BibliotecaCampana({ partida }: { partida: Partida }) {
  const ref = useRef(partida);
  ref.current = partida;
  const monstruos = useDatos<Monstruo[]>('monstruos');
  const [version, setVersion] = useState(0);
  const recargar = () => setVersion((v) => v + 1);
  const [objeto, setObjeto] = useState<Item | 'nuevo' | null>(null);
  const [criatura, setCriatura] = useState<Monstruo | null>(null);
  // Si un jugador añade algo a la biblioteca, se ve aquí.
  useEffect(() => { const f = () => setVersion((v) => v + 1); window.addEventListener('alijos-cambio', f); return () => window.removeEventListener('alijos-cambio', f); }, []);

  const quitarObjeto = async (it: Item) => {
    if (!confirm(L(`¿Eliminar «${it.nombre}» de la biblioteca de la campaña? (No se lo quita a quien ya lo tenga.)`, `Удалить «${it.nombre}» из библиотеки кампании? (У тех, у кого он есть, он останется.)`))) return;
    try { await quitarDeBiblioteca(ref.current.id, it.id); recargar(); } catch (e) { alert((e as Error).message); }
  };
  const quitarCriatura = async (m: Monstruo) => {
    if (!confirm(L(`¿Eliminar «${m.es}» de la biblioteca de la campaña?`, `Удалить «${m.es}» из библиотеки кампании?`))) return;
    try { await cambiarCriaturas(ref.current, (l) => l.filter((x) => x.id !== m.id)); recargar(); } catch (e) { alert((e as Error).message); }
  };
  const guardarObjeto = async (it: Item, antes: Item | null) => {
    const p = ref.current.id;
    try {
      if (antes) {
        const b = await bibliotecaDe(p);
        await cambiarItems(b.id, (l) => l.map((x) => (x.id === antes.id ? { ...paraBiblioteca({ ...it, propio: true }), id: antes.id } : x)));
        window.dispatchEvent(new Event('alijos-cambio'));
      } else {
        const b = await bibliotecaDe(p);
        if (visiblesBiblioteca(b.items).some((x) => clave(x.nombre) === clave(it.nombre))
          && !confirm(L(`Ya hay un objeto «${it.nombre}» en la biblioteca. ¿Lo reemplazas?`, `В библиотеке уже есть «${it.nombre}». Заменить?`))) return;
        await guardarEnBiblioteca(p, [{ ...it, propio: true }]);
      }
      setObjeto(null); recargar();
    } catch (e) { alert((e as Error).message); }
  };
  const guardarCriatura = async (m: Monstruo) => {
    try { await cambiarCriaturas(ref.current, (l) => (l.some((x) => x.id === m.id) ? l.map((x) => (x.id === m.id ? m : x)) : [...l, m])); setCriatura(null); recargar(); }
    catch (e) { alert((e as Error).message); }
  };

  const botones = (editar: () => void, quitar: () => void) => (
    <div className="fila-botones bib-acciones">
      <button type="button" className="btn pequeno" onClick={editar}>✎ {L('Editar', 'Изменить')}</button>
      <button type="button" className="btn pequeno peligro" onClick={quitar}>🗑 {L('Eliminar', 'Удалить')}</button>
    </div>
  );

  const cargarEntradas = useCallback(async (cat: string): Promise<Entrada[]> => {
    if (cat === 'objetos') {
      const b = await bibliotecaDe(ref.current.id);
      return visiblesBiblioteca(b.items).map((it) => ({
        id: it.id, nombre: `📚 ${td(it.nombre)}`, sub: [nombreCat(it.tipo), it.precio, it.bonos?.length ? `✨ ${textoBonos(it)}` : ''].filter(Boolean).join(' · '),
        filtros: { [L('Categoría', 'Категория')]: [nombreCat(it.tipo)] }, buscar: it.descripcion,
        ver: () => <>
          <ListaDatos datos={{ 'Categoría': nombreCat(it.tipo), 'Precio': it.precio, ...(it.detalles ?? {}) }} />
          {it.bonos?.length ? <p className="mejoras-item">✨ {textoBonos(it)}</p> : null}
          {it.descripcion && <TextoLargo texto={it.descripcion} />}
          {botones(() => setObjeto(it), () => quitarObjeto(it))}
        </>,
      }));
    }
    if (cat === 'criaturas') {
      const ru = idioma() === 'ru';
      return criaturasDe(ref.current).map((m) => ({
        id: m.id, nombre: `⭐ ${(ru ? m.ru : m.es) || m.es}`, sub: `${ru ? m.tipo[1] : m.tipo[0]} · ${L('VD', 'ПО')} ${vdTexto(m.vd)} · 🛡 ${m.ca} · ❤️ ${m.pg}`,
        ver: () => <><BloqueMonstruo m={m} />{botones(() => setCriatura(m), () => quitarCriatura(m))}</>,
      }));
    }
    return [];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const arriba = (cat: string) => (
    <div className="bib-crear">
      <p className="nota pequena">{cat === 'objetos'
        ? L('Los objetos propios de esta campaña: los que crea el máster aquí y los de los jugadores que añades a la biblioteca. Salen primero (con 📚) al añadir objetos.', 'Предметы этой кампании: созданные мастером здесь и предметы игроков, добавленные в библиотеку. Идут первыми (с 📚) при добавлении предметов.')
        : L('Las criaturas creadas para esta campaña. Salen primero (con ⭐) al añadir criaturas en «Encuentro».', 'Существа, созданные для этой кампании. Идут первыми (со ⭐) во «Встрече».')}</p>
      <button type="button" className="btn primario" onClick={() => (cat === 'objetos' ? setObjeto('nuevo') : setCriatura(nueva()))}>
        ＋ {cat === 'objetos' ? L('Crear objeto', 'Создать предмет') : L('Crear criatura', 'Создать существо')}
      </button>
    </div>
  );

  return <>
    <Conocimientos apartados={APARTADOS} cargarEntradas={cargarEntradas} clave={`dicetavern.biblioteca.${partida.id}`} version={version} arriba={arriba}
      titulo={L('Biblioteca de la campaña: lo creado solo para esta partida', 'Библиотека кампании: созданное только для этой партии')} />
    {objeto && <ModalAnadirSuelo partida={partida.id} sinCantidad inicial={objeto === 'nuevo' ? undefined : objeto}
      titulo={objeto === 'nuevo' ? L('Crear objeto', 'Создать предмет') : L('Editar objeto', 'Изменить предмет')} boton={L('Guardar en la biblioteca', 'Сохранить в библиотеку')}
      onClose={() => setObjeto(null)} onAnadir={(it) => guardarObjeto({ ...it, cantidad: 1 }, objeto === 'nuevo' ? null : objeto)} />}
    {criatura && <EditorCriatura inicial={criatura} monstruos={monstruos ?? []} onCancelar={() => setCriatura(null)} onGuardar={guardarCriatura} />}
  </>;
}
