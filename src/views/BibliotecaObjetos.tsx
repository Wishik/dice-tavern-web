import { useEffect, useState } from 'react';
import { Modal, Seccion, TextoLargo, ListaDatos } from '../ui';
import { L } from '../i18n';
import { td } from '../datosRu';
import { codificar, decodificar } from '../codigo';
import { firmaObjeto, guardarEnBiblioteca, objetosPropios, quitarDeBiblioteca, visiblesBiblioteca } from '../bibliotecaObjetos';
import { useFicha } from './Ficha';
import { cabeEnMochila, meterEnMochila, uid } from '../rules';
import { CATEGORIAS_ITEM, type Item } from '../types';
import { useAlijos } from './Alijos';
import { textoBonos } from './TabInventario';

const PREFIJO = 'DO';
const nombreCat = (t: Item['tipo']) => { const c = CATEGORIAS_ITEM.find((x) => x.id === (t === 'pocion' ? 'consumible' : t)); return c ? L(c.nombre, c.ru) : ''; };

/** Biblioteca de objetos de la partida: lo que crea cualquiera se guarda aquí; se exporta e importa con un código. */
export function SeccionBiblioteca() {
  const { partida, biblioteca, error } = useAlijos();
  const [viendo, setViendo] = useState<Item | null>(null);
  const [exportar, setExportar] = useState(false);
  const [importar, setImportar] = useState(false);
  const items = visiblesBiblioteca(biblioteca?.items);
  const quitar = async (it: Item) => {
    if (!partida || !confirm(L(`¿Eliminar «${it.nombre}» de la biblioteca? (No se lo quita a quien ya lo tenga.)`, `Удалить «${it.nombre}» из библиотеки? (У тех, у кого он уже есть, он останется.)`))) return;
    try { await quitarDeBiblioteca(partida, it.id); setViendo(null); } catch (e) { alert((e as Error).message); }
  };
  return (
    <Seccion titulo={L('Biblioteca de objetos', 'Библиотека предметов')}>
      {!partida ? <p className="nota pequena">{L('La biblioteca es de la partida: entra con este personaje en una partida y los objetos que creéis se guardarán aquí.', 'Библиотека общая для партии: войди этим персонажем в партию, и созданные предметы будут сохраняться здесь.')}</p> : <>
        <p className="nota pequena">{L('Los objetos creados en esta partida se guardan aquí solos. Si un personaje entra con objetos creados fuera, el máster decide si se añaden. Salen primero (con 📚) al añadir un objeto. Con «Exportar» te llevas toda la biblioteca a otra partida.', 'Предметы, созданные в этой партии, сохраняются сюда сами. Если персонаж входит с предметами, созданными вне партии, мастер решает, добавлять ли их. Они идут первыми (с 📚) при добавлении предмета. «Экспорт» переносит всю библиотеку в другую партию.')}</p>
        {error && <p className="error">{error}</p>}
        {items.length === 0 ? <p className="vacio">{L('Aún no hay objetos creados.', 'Созданных предметов пока нет.')}</p> : (
          <ul className="lista-alijo">
            {items.map((it) => (
              <li key={it.id} className="fila-biblioteca"><button className="item-boton" onClick={() => setViendo(it)}>📚 {td(it.nombre)} <small className="nota pequena">· {nombreCat(it.tipo)}{it.bonos?.length ? ` · ✨ ${textoBonos(it)}` : ''}</small></button>
                <button className="btn pequeno peligro" title={L('Eliminar de la biblioteca', 'Удалить из библиотеки')} onClick={() => quitar(it)}>🗑</button></li>
            ))}
          </ul>
        )}
        <div className="fila-botones">
          <button className="btn" onClick={() => setImportar(true)}>📥 {L('Importar', 'Импорт')}</button>
          <button className="btn" disabled={!items.length} onClick={() => setExportar(true)}>📤 {L('Exportar todo', 'Экспорт всего')}</button>
        </div>
      </>}
      {viendo && partida && (
        <Modal titulo={td(viendo.nombre)} onClose={() => setViendo(null)}
          pie={<button className="btn peligro" onClick={() => quitar(viendo)}>🗑 {L('Eliminar de la biblioteca', 'Удалить из библиотеки')}</button>}>
          <p className="nota">{nombreCat(viendo.tipo)}{viendo.precio ? ` · ${viendo.precio}` : ''}{viendo.maxPorEspacio ? ` · ${L('máx.', 'макс.')} ${viendo.maxPorEspacio} ${L('por espacio', 'на ячейку')}` : ''}</p>
          {viendo.bonos?.length ? <p className="mejoras-item">✨ {textoBonos(viendo)}</p> : null}
          {viendo.detalles && <ListaDatos datos={viendo.detalles} />}
          {viendo.descripcion && <TextoLargo texto={viendo.descripcion} />}
        </Modal>
      )}
      {exportar && <ModalExportar items={items} onClose={() => setExportar(false)} />}
      {importar && partida && <ModalImportar partida={partida} onClose={() => setImportar(false)} />}
    </Seccion>
  );
}

function ModalExportar({ items, onClose, paraPersonaje }: { items: Item[]; onClose: () => void; paraPersonaje?: boolean }) {
  const [codigo, setCodigo] = useState('');
  const [copiado, setCopiado] = useState(false);
  useEffect(() => { codificar(items.map(({ id: _id, cantidad: _c, robadoA: _r, tiradoPor: _t, ...r }) => r), PREFIJO).then(setCodigo); }, [items]);
  const copiar = async () => { try { await navigator.clipboard.writeText(codigo); setCopiado(true); } catch { /* sin permiso */ } };
  return (
    <Modal titulo={L(`Exportar ${items.length} objetos`, `Экспорт: ${items.length} предм.`)} onClose={onClose}
      pie={<button className="btn primario" disabled={!codigo} onClick={copiar}>{copiado ? '✓ ' + L('Copiado', 'Скопировано') : '📋 ' + L('Copiar código', 'Скопировать код')}</button>}>
      <p className="nota">{paraPersonaje ? L('En otro personaje ve a Inventario → «Objetos creados» → «Importar» (o en una biblioteca de campaña) y pega este código.', 'В другом персонаже: Инвентарь → «Созданные предметы» → «Импорт» (или в библиотеке кампании), вставь этот код.') : L('En la otra partida ve a Inventario → «Biblioteca de objetos» → «Importar» y pega este código.', 'В другой партии: Инвентарь → «Библиотека предметов» → «Импорт», вставь этот код.')}</p>
      <textarea className="campo codigo-criatura" readOnly value={codigo} rows={5} onFocus={(e) => e.target.select()} />
    </Modal>
  );
}

function ModalImportar({ partida, onClose }: { partida: string; onClose: () => void }) {
  const [texto, setTexto] = useState('');
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const leer = (t: string) => {
    setTexto(t); setItems(null); setError('');
    if (!t.trim()) return;
    decodificar<Item[]>(t, PREFIJO).then((l) => {
      if (!Array.isArray(l) || !l.every((x) => x && typeof x.nombre === 'string' && x.nombre)) throw new Error(L('Ese código no es válido.', 'Этот код неверный.'));
      setItems(l.map((x) => ({ ...x, descripcion: x.descripcion ?? '', precio: x.precio ?? '', tipo: x.tipo ?? 'otro', id: '', cantidad: 1 })));
    }).catch((e) => setError(e.message));
  };
  const anadir = async () => {
    if (!items) return;
    setOcupado(true);
    try {
      const n = await guardarEnBiblioteca(partida, items);
      alert(L(`Importados: ${n} nuevos${items.length - n ? `, ${items.length - n} actualizados (ya había uno con ese nombre)` : ''}.`, `Импортировано: новых ${n}${items.length - n ? `, обновлено ${items.length - n}` : ''}.`));
      onClose();
    } catch (e) { alert((e as Error).message); } finally { setOcupado(false); }
  };
  return (
    <Modal titulo={L('Importar objetos', 'Импорт предметов')} onClose={onClose}
      pie={<button className="btn primario" disabled={!items || ocupado} onClick={anadir}>{L('Añadir a la biblioteca de esta partida', 'Добавить в библиотеку этой партии')}</button>}>
      <p className="nota">{L('Pega el código que te dio «Exportar todo» en la otra partida.', 'Вставь код из «Экспорт всего» другой партии.')}</p>
      <textarea className="campo codigo-criatura" rows={5} autoFocus value={texto} onChange={(e) => leer(e.target.value)} placeholder="DO1…" />
      {error && <p className="error">{error}</p>}
      {items && <p>✓ {L(`${items.length} objetos`, `${items.length} предм.`)}: {items.slice(0, 8).map((x) => x.nombre).join(', ')}{items.length > 8 ? '…' : ''}</p>}
    </Modal>
  );
}

/** Objetos creados por este personaje: son suyos (no van solos a ninguna biblioteca). Se exportan e importan con un código. */
export function SeccionObjetosPropios() {
  const { p, upd } = useFicha();
  const [exportar, setExportar] = useState<Item[] | null>(null);
  const [importar, setImportar] = useState(false);
  // Uno por objeto (aunque lleves varios iguales).
  const vistos = new Set<string>();
  const propios = objetosPropios(p).filter((it) => { const f = firmaObjeto(it); if (vistos.has(f)) return false; vistos.add(f); return true; });
  return (
    <Seccion titulo={L('Objetos creados', 'Созданные предметы')}>
      <p className="nota pequena">{L('Los objetos que has creado o modificado. Son de tu personaje: al entrar en una campaña, el máster decide si los añade a su biblioteca. Puedes exportarlos con un código e importarlos en otro personaje.', 'Предметы, которые ты создал или изменил. Они принадлежат персонажу: при входе в кампанию мастер решает, добавить ли их в библиотеку. Их можно экспортировать кодом и импортировать в другого персонажа.')}</p>
      {propios.length === 0 ? <p className="vacio">{L('Ninguno.', 'Нет.')}</p> : (
        <ul className="lista-alijo">
          {propios.map((it) => (
            <li key={it.id} className="fila-biblioteca"><span>✨ {td(it.nombre)} <small className="nota pequena">· {nombreCat(it.tipo)}{it.bonos?.length ? ` · ${textoBonos(it)}` : ''}</small></span>
              <button className="btn pequeno" title={L('Exportar', 'Экспорт')} onClick={() => setExportar([it])}>📤</button></li>
          ))}
        </ul>
      )}
      <div className="fila-botones">
        <button className="btn" onClick={() => setImportar(true)}>📥 {L('Importar', 'Импорт')}</button>
        <button className="btn" disabled={!propios.length} onClick={() => setExportar(propios)}>📤 {L('Exportar todos', 'Экспорт всех')}</button>
      </div>
      {exportar && <ModalExportar items={exportar} paraPersonaje onClose={() => setExportar(null)} />}
      {importar && <ModalImportarPropios onClose={() => setImportar(false)} meter={(items) => {
        const fuera = items.filter((it) => !cabeEnMochila(p, it));
        if (fuera.length === items.length) { alert(L('No caben en la mochila.', 'В рюкзак не помещаются.')); return false; }
        upd((x) => { for (const it of items) if (cabeEnMochila(x, it)) meterEnMochila(x, { ...it, id: uid(), cantidad: 1, propio: true }); });
        if (fuera.length) alert(L(`No cabían en la mochila: ${fuera.map((x) => x.nombre).join(', ')}.`, `Не поместились в рюкзак: ${fuera.map((x) => x.nombre).join(', ')}.`));
        return true;
      }} />}
    </Seccion>
  );
}

function ModalImportarPropios({ onClose, meter }: { onClose: () => void; meter: (items: Item[]) => boolean }) {
  const [texto, setTexto] = useState('');
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState('');
  const leer = (t: string) => {
    setTexto(t); setItems(null); setError('');
    if (!t.trim()) return;
    decodificar<Item[]>(t, PREFIJO).then((l) => {
      if (!Array.isArray(l) || !l.every((x) => x && typeof x.nombre === 'string' && x.nombre)) throw new Error(L('Ese código no es válido.', 'Этот код неверный.'));
      setItems(l.map((x) => ({ ...x, descripcion: x.descripcion ?? '', precio: x.precio ?? '', tipo: x.tipo ?? 'otro', id: '', cantidad: 1 })));
    }).catch((e) => setError(e.message));
  };
  return (
    <Modal titulo={L('Importar objetos', 'Импорт предметов')} onClose={onClose}
      pie={<button className="btn primario" disabled={!items} onClick={() => { if (items && meter(items)) onClose(); }}>🎒 {L('Añadir a la mochila', 'Добавить в рюкзак')}</button>}>
      <p className="nota">{L('Pega el código de «Exportar» (de otro personaje o de una biblioteca).', 'Вставь код из «Экспорт» (другого персонажа или библиотеки).')}</p>
      <textarea className="campo codigo-criatura" rows={5} autoFocus value={texto} onChange={(e) => leer(e.target.value)} placeholder="DO1…" />
      {error && <p className="error">{error}</p>}
      {items && <p>✓ {L(`${items.length} objetos`, `${items.length} предм.`)}: {items.slice(0, 8).map((x) => x.nombre).join(', ')}{items.length > 8 ? '…' : ''}</p>}
    </Modal>
  );
}
