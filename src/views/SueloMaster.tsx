import { useCallback, useEffect, useState } from 'react';
import { L } from '../i18n';
import { td } from '../datosRu';
import { BotonAnadir, Buscador, Etiqueta, Modal, Numero, Texto } from '../ui';
import { cambiarItems, juntarSuelo, sueloDe, type Alijo } from '../alijos';
import { bibliotecaDe, visiblesBiblioteca } from '../bibliotecaObjetos';
import { darAJugador, type Miembro, type Partida } from '../partidas';
import { cargarObjetos, itemDeBase, type ObjetoBase } from '../data';
import { maxPila, uid } from '../rules';
import { nombreBotin } from '../botin';
import type { Item } from '../types';
import { envasar, fmtL, recipienteHabitual, recipientesBase, usosEnBase } from '../contenedores';
import { EditorBonos, EditorObjeto, SelectorRecuperable } from './EditorObjeto';
import { conTipo, SelectorTipo, textoBonos } from './TabInventario';
import { cambiarBotin } from '../botin';
import { ModalCantidad, sacarDe } from './BotinMaster';

/**
 * Panel del máster: el suelo de la campaña entero, sin entrar en cada personaje.
 * Solo desde aquí se pueden añadir objetos nuevos al suelo; también cambiar cantidades, dárselos a un jugador o eliminarlos.
 */
export function PanelSuelo({ partida, miembros }: { partida: Partida; miembros: Miembro[] }) {
  const [suelo, setSuelo] = useState<Alijo | null>(null);
  const [error, setError] = useState('');
  const [anadir, setAnadir] = useState(false);
  const [dar, setDar] = useState<Item | null>(null);
  const [robar, setRobar] = useState<Item | null>(null);
  /** El máster se lleva n unidades del suelo a su botín. */
  const aBotin = async (it: Item, n: number) => {
    let estaba = false;
    if (!(await cambiar((l) => { const y = l.find((x) => x.id === it.id); estaba = !!y && y.cantidad >= n; return estaba ? sacarDe(l, it.id, n) : l; }))) return;
    if (!estaba) { alert(L('Ya no está en el suelo (alguien lo ha cogido).', 'Этого уже нет на полу (кто-то подобрал).')); return; }
    const { tiradoPor, ...limpio } = it;
    try { await cambiarBotin((l) => [...l, { ...limpio, id: uid(), cantidad: n, robadoA: tiradoPor ? L(`suelo (${tiradoPor})`, `пол (${tiradoPor})`) : L('suelo', 'пол') }]); window.dispatchEvent(new Event('botin-cambio')); }
    catch (e) { alert((e as Error).message); await cambiar((l) => juntarSuelo(l, [{ ...it, cantidad: n }])); }
  };
  const recargar = useCallback(() => { sueloDe(partida.id).then((s) => { setSuelo(s); setError(''); }).catch((e) => setError(e.message)); }, [partida.id]);
  useEffect(() => {
    recargar();
    const t = setInterval(() => { if (document.visibilityState === 'visible') recargar(); }, 6000);
    window.addEventListener('alijos-cambio', recargar);
    return () => { clearInterval(t); window.removeEventListener('alijos-cambio', recargar); };
  }, [recargar]);

  const cambiar = async (f: (l: Item[]) => Item[]) => {
    if (!suelo) return false;
    try { const items = await cambiarItems(suelo.id, f); setSuelo({ ...suelo, items }); return true; }
    catch (e) { alert((e as Error).message); return false; }
  };
  const ponerCantidad = (it: Item, n: number) => cambiar((l) => l.map((x) => x.id === it.id ? { ...x, cantidad: Math.max(1, n) } : x));
  const eliminar = (it: Item) => { if (confirm(L(`¿Eliminar «${it.nombre}» del suelo? Se pierde.`, `Удалить «${it.nombre}» с пола? Пропадёт.`))) cambiar((l) => l.filter((x) => x.id !== it.id)); };
  const eliminarTodo = () => { if (confirm(L('¿Eliminar todo lo que hay en el suelo? Se pierde.', 'Удалить всё с пола? Пропадёт.'))) cambiar(() => []); };

  const items = suelo?.items ?? [];
  const tiradores = [...new Set(items.map((it) => it.tiradoPor).filter(Boolean))];
  return (
    <section className="tarjeta suelo-master">
      <h3>🪨 {L('Suelo de la campaña', 'Пол кампании')}</h3>
      <p className="nota pequena">{L('Todo lo que han tirado los jugadores. Lo que añadas aquí lo pueden recoger desde su inventario («Suelo y alijos»).', 'Всё, что бросили игроки. То, что добавишь здесь, они смогут подобрать в инвентаре («Пол и тайники»).')}</p>
      {error ? <p className="error">{error}</p> : !suelo ? <p className="nota">{L('Cargando…', 'Загрузка…')}</p>
        : items.length === 0 ? <p className="vacio">{L('No hay nada en el suelo.', 'На полу ничего нет.')}</p>
        : <ul className="lista-suelo-master">{items.map((it) => {
          const bonos = textoBonos(it);
          return (
            <li key={it.id}>
              <div className="sm-nombre">
                <strong>{it.bolsa || it.liquido ? nombreBotin(it).replace(/ ×\d+$/, '') : td(it.nombre)}</strong>
                <small className="nota pequena">{it.tiradoPor ? `${L('Tirado por', 'Бросил')} ${it.tiradoPor}` : L('Puesto por el máster', 'Положил мастер')}{bonos ? ` · ✨ ${bonos}` : ''}</small>
              </div>
              <span className="acciones-fila">
                {!it.bolsa && <Numero valor={it.cantidad} min={1} max={9999} set={(n) => ponerCantidad(it, n)} />}
                <button className="btn pequeno" onClick={() => setDar(it)}>{L('Dar a…', 'Отдать…')}</button>
                <button className="btn pequeno" title={L('Llevar a tu botín de máster', 'Забрать в добычу мастера')} onClick={() => (it.cantidad > 1 && !it.bolsa ? setRobar(it) : aBotin(it, it.cantidad))}>👑 {L('Al botín', 'В добычу')}</button>
                <button className="btn pequeno peligro" title={L('Eliminar', 'Удалить')} onClick={() => eliminar(it)}>🗑</button>
              </span>
            </li>
          );
        })}</ul>}
      {tiradores.length > 1 && <p className="nota pequena">{L(`Hay cosas de varios jugadores: ${tiradores.join(', ')}.`, `Здесь вещи нескольких игроков: ${tiradores.join(', ')}.`)}</p>}
      <div className="acciones-fila">
        {suelo && <BotonAnadir onClick={() => setAnadir(true)}>{L('Añadir objeto al suelo', 'Положить предмет на пол')}</BotonAnadir>}
        {items.length > 1 && <button className="btn pequeno peligro" onClick={eliminarTodo}>🗑 {L('Eliminar todo el suelo', 'Очистить пол')}</button>}
      </div>
      {anadir && <ModalAnadirSuelo partida={partida.id} onClose={() => setAnadir(false)} onAnadir={async (it) => { if (await cambiar((l) => juntarSuelo(l, [it]))) setAnadir(false); }} />}
      {robar && <ModalCantidad titulo={L(`Llevar «${robar.nombre}» a tu botín`, `Забрать «${robar.nombre}» в добычу`)} it={robar} boton={`👑 ${L('Al botín', 'В добычу')}`}
        onClose={() => setRobar(null)} onOk={(n) => { aBotin(robar, n); setRobar(null); }} />}
      {dar && <ModalDar it={dar} miembros={miembros} onClose={() => setDar(null)} onDar={async (m, n) => {
        let estaba = false;
        if (!(await cambiar((l) => { const y = l.find((x) => x.id === dar.id); estaba = !!y && y.cantidad >= n; if (!estaba) return l; return y!.cantidad > n ? l.map((x) => x.id === dar.id ? { ...x, cantidad: x.cantidad - n } : x) : l.filter((x) => x.id !== dar.id); }))) return;
        if (!estaba) { alert(L('Ya no está en el suelo (alguien lo ha cogido).', 'Этого уже нет на полу (кто-то подобрал).')); setDar(null); return; }
        const { tiradoPor: _t, ...limpio } = dar;
        try { await darAJugador(m.personaje!, { ...limpio, id: uid(), cantidad: n }); setDar(null); }
        catch (e) { alert((e as Error).message); await cambiar((l) => juntarSuelo(l, [{ ...dar, cantidad: n }])); }
      }} />}
    </section>
  );
}

function ModalDar({ it, miembros, onClose, onDar }: { it: Item; miembros: Miembro[]; onClose: () => void; onDar: (m: Miembro, n: number) => void }) {
  const [n, setN] = useState(it.cantidad);
  const con = miembros.filter((m) => m.personaje && m.pj);
  return (
    <Modal titulo={L(`Dar «${it.nombre}»`, `Отдать «${it.nombre}»`)} onClose={onClose}>
      {it.cantidad > 1 && <Etiqueta texto={L('Cantidad', 'Количество')}><Numero valor={n} min={1} max={it.cantidad} set={setN} /></Etiqueta>}
      <p className="nota">{L('Va a la mochila del personaje.', 'Попадёт в рюкзак персонажа.')}</p>
      {con.length === 0 ? <p className="nota">{L('Ningún jugador tiene personaje todavía.', 'Ни у одного игрока ещё нет персонажа.')}</p>
        : <div className="lista-opciones">{con.map((m) => <button key={`${m.usuario}:${m.personaje}`} className="btn" onClick={() => onDar(m, n)}>{m.pj!.nombre || L('Sin nombre', 'Без имени')} <small>@{m.alias}</small></button>)}</div>}
    </Modal>
  );
}

/** Elegir un objeto (biblioteca de la campaña, base del manual o uno nuevo) y ajustarlo antes de dejarlo en el suelo. */
export function ModalAnadirSuelo({ partida, onClose, onAnadir, titulo = L('Añadir al suelo', 'Положить на пол'), boton = L('Dejar en el suelo', 'Положить на пол'), inicial, sinCantidad, liquidoSuelto }: {
  partida: string; onClose: () => void; onAnadir: (it: Item) => void;
  /** Taberna y biblioteca: los líquidos se añaden sueltos (por uso). En el suelo y los botines van en un recipiente. */
  liquidoSuelto?: boolean;
  /** Para usarlo también en la biblioteca de la campaña (crear o editar un objeto). */
  titulo?: string; boton?: string; inicial?: Item; sinCantidad?: boolean;
}) {
  const [base, setBase] = useState<ObjetoBase[] | null>(null);
  const [bib, setBib] = useState<Item[]>([]);
  const [b, setB] = useState<Item | null>(() => (inicial ? structuredClone(inicial) : null));
  const [liq, setLiq] = useState<ObjetoBase | null>(null);
  useEffect(() => { cargarObjetos().then(setBase); bibliotecaDe(partida).then((x) => setBib(visiblesBiblioteca(x.items))).catch(() => {}); }, [partida]);
  const deBiblioteca: ObjetoBase[] = bib.map((it) => ({ nombre: it.nombre, descripcion: it.descripcion, precio: it.precio, tipo: it.tipo, categoria: L('📚 Biblioteca de la partida', '📚 Библиотека партии'), detalles: it.detalles, maxPorEspacio: it.maxPorEspacio, item: it }));
  const editar = (f: (y: Item) => void) => setB((x) => { if (!x) return x; const y = structuredClone(x); f(y); return y; });

  if (liq && base) return <EnvasarLiquido o={liq} base={base} titulo={titulo} boton={boton} onClose={onClose} onVolver={() => setLiq(null)} onAnadir={onAnadir} />;
  if (b) return (
    <Modal titulo={titulo} onClose={onClose}
      pie={<button className="btn primario" disabled={!b.nombre.trim()} onClick={() => onAnadir({ ...b, nombre: b.nombre.trim() })}>{boton}</button>}>
      <div className="rejilla-campos">
        <Etiqueta texto="Nombre"><input className="campo" value={b.nombre} onChange={(e) => setB({ ...b, nombre: e.target.value })} /></Etiqueta>
        {!sinCantidad && <Etiqueta texto="Cantidad"><Numero valor={b.cantidad} min={1} max={9999} set={(n) => setB({ ...b, cantidad: n })} /></Etiqueta>}
        <Etiqueta texto="Precio (si lo sabes)"><input className="campo" value={b.precio} placeholder="p. ej. 25po" onChange={(e) => setB({ ...b, precio: e.target.value })} /></Etiqueta>
        <Etiqueta texto={L('Cantidad máxima (por pila)', 'Максимум в стопке')}><Numero valor={maxPila(b)} min={1} max={999} set={(n) => setB({ ...b, maxPorEspacio: n })} /></Etiqueta>
        <SelectorTipo it={b} set={setB} />
      </div>
      {b.tipo === 'municion' && <SelectorRecuperable it={b} set={editar} />}
      <EditorObjeto it={b} set={editar} />
      <EditorBonos it={b} set={editar} />
      <Etiqueta texto="Descripción"><Texto multilinea filas={5} valor={b.descripcion} set={(v) => setB((x) => x && { ...x, descripcion: v })} placeholder="Qué hace, cuánto cura, cuánto daño…" /></Etiqueta>
    </Modal>
  );

  return (
    <Modal titulo={titulo} onClose={onClose}>
      {!base ? <p>{L('Cargando base de objetos…', 'Загружаю базу предметов…')}</p> : (
        <Buscador<ObjetoBase>
          items={[...deBiblioteca, ...base]} texto={(o) => [o.nombre, o.subtipo].filter(Boolean).join(' · ')} placeholder="Busca el objeto…" crear={L('objeto', 'предмет')}
          render={(o) => <span className="res-conjuro"><strong>{o.item ? '📚 ' : ''}{td(o.nombre)}</strong><small>{td(o.categoria)}{o.precio ? ` · ${o.precio}` : ''}{o.detalles?.['Daño'] ? ` · ${o.detalles['Daño']}` : ''}</small></span>}
          onElegir={(o) => (typeof o !== 'string' && !o.item && o.liquido && !liquidoSuelto) ? setLiq(o) : setB(typeof o === 'string'
            ? conTipo({ id: uid(), nombre: o, descripcion: '', precio: '', cantidad: 1, tipo: 'otro' }, 'otro')
            : o.item ? { ...structuredClone(o.item), id: uid(), cantidad: 1, tiradoPor: undefined }
            : itemDeBase(o, uid()))}
        />
      )}
    </Modal>
  );
}

/** Un líquido en el suelo o en un botín va dentro de un recipiente (botella llena, medio vacía…), como en la mochila. */
function EnvasarLiquido({ o, base, titulo, boton, onClose, onVolver, onAnadir }: { o: ObjetoBase; base: ObjetoBase[]; titulo: string; boton: string; onClose: () => void; onVolver: () => void; onAnadir: (it: Item) => void }) {
  const recs = recipientesBase(base, o);
  const habitual = recipienteHabitual(o, base);
  // Por defecto: su recipiente habitual, el que dice «Un uso: 0,5 L (jarra)», o una botella.
  const deUso = (o.detalles?.['Un uso'] ?? '').match(/\(([^)]+)\)/)?.[1]?.toLowerCase();
  const porDefecto = habitual ?? (deUso ? recs.find((x) => x.nombre.toLowerCase().startsWith(deUso)) : undefined) ?? recs.find((x) => /^botella/i.test(x.nombre)) ?? recs[0];
  const [rNombre, setRNombre] = useState(porDefecto?.nombre ?? '');
  const [material, setMaterial] = useState('');
  const r0 = recs.find((x) => x.nombre === rNombre) ?? null;
  const r = r0 && r0.calidades ? { ...r0, calidad: material && r0.calidades.some((m) => m.id === material) ? material : r0.calidad } : r0;
  const max = r ? usosEnBase(r, o) : 0;
  const [usos, setUsos] = useState<number | null>(null);
  const u = Math.max(1, Math.min(max, usos ?? max));
  const [n, setN] = useState(1);
  const hacer = () => { if (!r) return; const it = envasar(o, r, n); if (it.liquido) it.liquido.usos = u; onAnadir(it); };
  return (
    <Modal titulo={titulo} onClose={onClose} pie={<><button className="btn" onClick={onVolver}>‹ {L('Otro objeto', 'Другой предмет')}</button><button className="btn primario" disabled={!r || max < 1} onClick={hacer}>{boton}</button></>}>
      <p className="nota">{L(`${td(o.nombre)} es un líquido: va dentro de un recipiente.`, `${td(o.nombre)} — жидкость: она в сосуде.`)}</p>
      {!recs.length ? <p className="aviso-rojo">⛔ {L('No hay ningún recipiente para este líquido.', 'Нет сосуда для этой жидкости.')}</p> : <div className="rejilla-campos">
        <Etiqueta texto={L('Recipiente', 'Сосуд')}><select className="campo" value={rNombre} onChange={(e) => { setRNombre(e.target.value); setMaterial(''); setUsos(null); }}>
          {recs.map((x) => <option key={x.nombre} value={x.nombre}>{td(x.nombre)} · {fmtL(x.litros ?? 0)}</option>)}
        </select></Etiqueta>
        {r0?.calidades && <Etiqueta texto={L('Material', 'Материал')}><select className="campo" value={r?.calidad ?? ''} onChange={(e) => setMaterial(e.target.value)}>{r0.calidades.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select></Etiqueta>}
        <Etiqueta texto={L(`Usos dentro (lleno: ${max})`, `Порций внутри (полный: ${max})`)}><Numero valor={u} min={1} max={max} set={setUsos} /></Etiqueta>
        <Etiqueta texto={L('Cuántos recipientes iguales', 'Сколько одинаковых')}><Numero valor={n} min={1} max={999} set={setN} /></Etiqueta>
      </div>}
    </Modal>
  );
}
