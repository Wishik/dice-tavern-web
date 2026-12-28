import { useCallback, useEffect, useState } from 'react';
import { L } from '../i18n';
import { td } from '../datosRu';
import { BotonAnadir, Etiqueta, Modal, Numero } from '../ui';
import { nombreBotin, useBotin } from '../botin';
import { borrarAlijo, cambiarAlijo, cambiarItems, cargarAlijos, crearAlijo, juntarSuelo, sueloDe, type Alijo } from '../alijos';
import type { Item } from '../types';
import type { Miembro, Partida } from '../partidas';
import { uid } from '../rules';
import { ModalAnadirSuelo } from './SueloMaster';
import { textoBonos } from './TabInventario';
import { PREFIJO_TABERNA, esTaberna } from '../tabernas';
import { textoPC } from '../monedero';
import { precioPC } from '../contenedores';

/** Los botines (cofres…) son alijos del máster con este prefijo: los jugadores a los que se muestran pueden coger lo de dentro. */
export const PREFIJO_BOTIN = '🎁 ';
export const esBotin = (a: Alijo, master: string) => !a.suelo && a.creador === master && a.nombre.startsWith(PREFIJO_BOTIN);
const nombreSin = (a: Alijo) => a.nombre.replace(PREFIJO_BOTIN, '').replace(PREFIJO_TABERNA, '');

/** Quita n unidades de una lista (o el objeto entero). */
export const sacarDe = (l: Item[], id: string, n: number) => l.flatMap((x) => (x.id !== id ? [x] : x.cantidad > n ? [{ ...x, cantidad: x.cantidad - n }] : []));
export async function alSuelo(partida: string, items: Item[]) {
  const s = await sueloDe(partida);
  await cambiarItems(s.id, (l) => juntarSuelo(l, items.map(({ robadoA: _r, ...x }) => ({ ...x, id: uid(), tiradoPor: undefined }))));
  window.dispatchEvent(new Event('alijos-cambio'));
}

/** Pregunta cuántas unidades (solo si hay más de una). */
export function ModalCantidad({ titulo, it, boton, onOk, onClose }: { titulo: string; it: Item; boton: string; onOk: (n: number) => void; onClose: () => void }) {
  const [n, setN] = useState(it.cantidad);
  return (
    <Modal titulo={titulo} onClose={onClose} pie={<button className="btn primario" onClick={() => onOk(n)}>{boton}</button>}>
      <Etiqueta texto={L(`Cantidad (de ${it.cantidad})`, `Количество (из ${it.cantidad})`)}><Numero valor={n} min={1} max={it.cantidad} set={setN} /></Etiqueta>
    </Modal>
  );
}

const nombreItem = (it: Item) => (it.bolsa ? nombreBotin(it) : <>{td(it.nombre)}{it.cantidad > 1 && <span className="cant"> ×{it.cantidad}</span>}</>);

/** Botín del máster: lo que roba (a los jugadores, a sus personajes o del suelo) o añade a mano. Se da desde «Añadir» en el inventario de un jugador. */
export function PanelBotin({ partida }: { partida: Partida }) {
  const { items, error, recargar, cambiar } = useBotin();
  const [anadir, setAnadir] = useState(false);
  const [mover, setMover] = useState<{ it: Item; a: 'suelo' | 'botin' } | null>(null);
  const [botines, setBotines] = useState<Alijo[]>([]);
  useEffect(() => {
    const cargar = () => { recargar(); cargarAlijos(partida.id).then((l) => setBotines(l.filter((a) => esBotin(a, partida.master)))).catch(() => {}); };
    cargar();
    const t = setInterval(() => { if (document.visibilityState === 'visible') cargar(); }, 8000);
    window.addEventListener('alijos-cambio', cargar);
    return () => { clearInterval(t); window.removeEventListener('alijos-cambio', cargar); };
  }, [recargar, partida.id, partida.master]);

  const eliminar = (it: Item) => { if (confirm(L(`¿Eliminar «${it.nombre}» del botín del máster? Se pierde.`, `Удалить «${it.nombre}» из добычи? Пропадёт.`))) cambiar((l) => l.filter((x) => x.id !== it.id)); };
  const eliminarTodo = () => { if (confirm(L('¿Eliminar TODO el botín del máster? Se pierde todo lo que hay.', 'Удалить ВСЮ добычу мастера? Всё пропадёт.'))) cambiar(() => []); };
  /** Saca n unidades del botín y las lleva al suelo o a un botín (cofre). */
  const llevar = async (it: Item, n: number, destino: 'suelo' | Alijo) => {
    if (!(await cambiar((l) => sacarDe(l, it.id, n)))) return;
    const { robadoA: _r, ...limpio } = it;
    const parte = { ...limpio, id: uid(), cantidad: n };
    try {
      if (destino === 'suelo') await alSuelo(partida.id, [parte]);
      else { await cambiarItems(destino.id, (l) => juntarSuelo(l, [parte])); window.dispatchEvent(new Event('alijos-cambio')); }
    } catch (e) { alert((e as Error).message); await cambiar((l) => [...l, it.cantidad === n ? it : { ...it, id: uid(), cantidad: n }]); }
  };

  return (
    <section className="tarjeta botin-master">
      <h3>👑 {L('Botín del máster', 'Добыча мастера')}</h3>
      {error ? <p className="error">{error}</p> : !items ? <p className="nota">{L('Cargando…', 'Загрузка…')}</p>
        : items.length === 0 ? <p className="nota">{L('Vacío. Roba desde el inventario de un personaje o desde el suelo, o añade un objeto aquí.', 'Пусто. Укради из инвентаря персонажа или с пола, или добавь предмет здесь.')}</p>
        : <ul className="lista-botin">{items.map((it) => {
          const bonos = textoBonos(it);
          return (
            <li key={it.id}>
              <span>{nombreItem(it)}{it.robadoA && <small className="robado-a"> · {L('robado a', 'украдено у')} {it.robadoA}</small>}{bonos && <small className="nota pequena"> · ✨ {bonos}</small>}</span>
              <span className="acciones-fila">
                <button className="btn pequeno" title={L('Dejar en el suelo', 'Положить на пол')} onClick={() => (it.cantidad > 1 ? setMover({ it, a: 'suelo' }) : llevar(it, 1, 'suelo'))}>🪨 {L('Al suelo', 'На пол')}</button>
                {botines.length > 0 && <button className="btn pequeno" title={L('Meter en un botín', 'Положить в сундук')} onClick={() => setMover({ it, a: 'botin' })}>🎁</button>}
                <button className="btn pequeno peligro" title={L('Eliminar', 'Удалить')} onClick={() => eliminar(it)}>🗑</button>
              </span>
            </li>
          );
        })}</ul>}
      <div className="acciones-fila">
        <BotonAnadir onClick={() => setAnadir(true)}>{L('Añadir objeto al botín', 'Добавить предмет в добычу')}</BotonAnadir>
        {!!items?.length && <button className="btn pequeno peligro" onClick={eliminarTodo}>🗑 {L('Eliminar todo el botín', 'Удалить всю добычу')}</button>}
      </div>
      {items && items.length > 0 && <p className="nota pequena">{L('Para dárselo a un jugador: abre su inventario, pulsa «Añadir» y elige el objeto de tu botín.', 'Чтобы отдать игроку: открой его инвентарь, нажми «Добавить» и выбери предмет из добычи.')}</p>}
      {anadir && <ModalAnadirSuelo partida={partida.id} titulo={L('Añadir al botín', 'Добавить в добычу')} boton={L('Guardar en el botín', 'Сохранить в добычу')}
        onClose={() => setAnadir(false)} onAnadir={async (it) => { if (await cambiar((l) => [...l, { ...it, id: uid() }])) setAnadir(false); }} />}
      {mover?.a === 'suelo' && <ModalCantidad titulo={L(`Dejar «${mover.it.nombre}» en el suelo`, `Положить «${mover.it.nombre}» на пол`)} it={mover.it} boton={`🪨 ${L('Dejar en el suelo', 'Положить на пол')}`}
        onClose={() => setMover(null)} onOk={(n) => { llevar(mover.it, n, 'suelo'); setMover(null); }} />}
      {mover?.a === 'botin' && <ModalElegirBotin it={mover.it} botines={botines} onClose={() => setMover(null)} onOk={(b, n) => { llevar(mover.it, n, b); setMover(null); }} />}
    </section>
  );
}

function ModalElegirBotin({ it, botines, onOk, onClose }: { it: Item; botines: Alijo[]; onOk: (b: Alijo, n: number) => void; onClose: () => void }) {
  const [n, setN] = useState(it.cantidad);
  return (
    <Modal titulo={L(`Meter «${it.nombre}» en un botín`, `Положить «${it.nombre}» в сундук`)} onClose={onClose}>
      {it.cantidad > 1 && <Etiqueta texto={L('Cantidad', 'Количество')}><Numero valor={n} min={1} max={it.cantidad} set={setN} /></Etiqueta>}
      <div className="lista-opciones">{botines.map((b) => <button key={b.id} className="btn" onClick={() => onOk(b, n)}>🎁 {nombreSin(b) || L('Botín', 'Сундук')}</button>)}</div>
    </Modal>
  );
}

/**
 * Botines (cofres, tesoros…): el máster los prepara con objetos y los muestra a uno o varios jugadores,
 * que pueden coger lo de dentro desde su inventario («Suelo y alijos»). También se pueden tirar enteros al suelo.
 */
/** Botines (cofres) o, con `taberna`, tabernas: mismo funcionamiento, pero en la taberna los jugadores usan los objetos allí, pagando, sin cogerlos. */
export function PanelBotines({ partida, miembros, taberna }: { partida: Partida; miembros: Miembro[]; taberna?: boolean }) {
  const PREF = taberna ? PREFIJO_TABERNA : PREFIJO_BOTIN;
  const ico = taberna ? '🍺' : '🎁';
  const [botines, setBotines] = useState<Alijo[] | null>(null);
  const [error, setError] = useState('');
  const [anadirEn, setAnadirEn] = useState<Alijo | null>(null);
  const recargar = useCallback(() => {
    cargarAlijos(partida.id).then((l) => { setBotines(l.filter((a) => (taberna ? esTaberna : esBotin)(a, partida.master))); setError(''); }).catch((e) => setError((e as Error).message));
  }, [partida.id, partida.master, taberna]);
  useEffect(() => {
    recargar();
    const t = setInterval(() => { if (document.visibilityState === 'visible') recargar(); }, 6000);
    window.addEventListener('alijos-cambio', recargar);
    return () => { clearInterval(t); window.removeEventListener('alijos-cambio', recargar); };
  }, [recargar]);
  const hacer = async (f: () => Promise<unknown>) => { try { await f(); window.dispatchEvent(new Event('alijos-cambio')); recargar(); } catch (e) { alert((e as Error).message); } };

  // Jugadores (uno por cuenta, sin el máster).
  const jugadores = miembros.filter((m, i) => m.usuario !== partida.master && miembros.findIndex((x) => x.usuario === m.usuario) === i);
  const crear = () => {
    const n = taberna ? prompt(L('Nombre de la taberna (p. ej. «El Poni Pisador»):', 'Название таверны:'), L(`Taberna ${(botines?.length ?? 0) + 1}`, `Таверна ${(botines?.length ?? 0) + 1}`))
      : prompt(L('Nombre del botín (p. ej. «Cofre de la cripta»):', 'Название (напр. «Сундук в склепе»):'), L(`Cofre ${(botines?.length ?? 0) + 1}`, `Сундук ${(botines?.length ?? 0) + 1}`));
    if (n === null || !n.trim()) return;
    hacer(() => crearAlijo(partida.id, PREF + n.trim(), false, []));
  };
  const renombrar = (b: Alijo) => {
    const n = prompt(L('Nuevo nombre:', 'Новое название:'), nombreSin(b));
    if (n === null || !n.trim()) return;
    hacer(() => cambiarAlijo(b.id, { nombre: PREF + n.trim() }));
  };
  const alternarAcceso = (b: Alijo, usuario: string) => hacer(() => cambiarAlijo(b.id, { acceso: b.acceso.includes(usuario) ? b.acceso.filter((x) => x !== usuario) : [...b.acceso, usuario] }));
  const todosAcceso = (b: Alijo, si: boolean) => hacer(() => cambiarAlijo(b.id, { acceso: si ? jugadores.map((m) => m.usuario) : [] }));
  const quitarObjeto = (b: Alijo, it: Item) => { if (confirm(L(`¿Eliminar «${it.nombre}» de «${nombreSin(b)}»? Se pierde.`, `Удалить «${it.nombre}» из «${nombreSin(b)}»? Пропадёт.`))) hacer(() => cambiarItems(b.id, (l) => l.filter((x) => x.id !== it.id))); };
  const cantidad = (b: Alijo, it: Item, n: number) => hacer(() => cambiarItems(b.id, (l) => l.map((x) => (x.id === it.id ? { ...x, cantidad: Math.max(1, n) } : x))));
  const [gratisDe, setGratisDe] = useState<{ b: Alijo; it: Item } | null>(null);
  const fijarGratis = (b: Alijo, it: Item, n: number) => hacer(() => cambiarItems(b.id, (l) => l.map((x) => { if (x.id !== it.id) return x; const y = { ...x }; if (n > 0) y.gratis = n; else delete y.gratis; return y; })));
  const ilimitado = (b: Alijo, it: Item) => hacer(() => cambiarItems(b.id, (l) => l.map((x) => (x.id === it.id ? { ...x, ilimitado: !x.ilimitado } : x))));
  const tirar = (b: Alijo) => {
    if (!b.items.length || !confirm(L(`¿Tirar todo lo de «${nombreSin(b)}» al suelo? El botín queda vacío.`, `Высыпать всё из «${nombreSin(b)}» на пол? Сундук опустеет.`))) return;
    hacer(async () => { const items = b.items; await cambiarItems(b.id, () => []); await alSuelo(partida.id, items); });
  };
  const eliminar = (b: Alijo) => {
    if (!confirm(L(`¿Eliminar ${taberna ? 'la taberna' : 'el botín'} «${nombreSin(b)}»${b.items.length ? ` con sus ${b.items.length} objetos` : ''}? Se pierde todo lo que hay dentro.`, `Удалить «${nombreSin(b)}»${b.items.length ? ` и ${b.items.length} предм. внутри` : ''}? Всё пропадёт.`))) return;
    hacer(() => borrarAlijo(b.id));
  };

  return (
    <section className="tarjeta botines-master">
      <h3>{ico} {taberna ? L('Tabernas', 'Таверны') : L('Botines', 'Сундуки')}</h3>
      <p className="nota pequena">{taberna ? L('Crea una taberna y añade comida, bebida u otros objetos. Los jugadores que elijas la ven en su inventario y usan lo que hay allí mismo, sin cogerlo: pagan el precio del producto (sin el recipiente) y cuenta como si estuvieran en un descanso. Las existencias son ilimitadas (∞) salvo que pongas una cantidad.', 'Создай таверну и добавь еду, напитки и т. п. Выбранные игроки используют их на месте, платя цену продукта; как будто на отдыхе. Запас бесконечен (∞), если не задать количество.') : L('Prepara cofres o tesoros con objetos. Elige a quién se lo enseñas: esos jugadores lo ven en su inventario («Suelo y alijos») y pueden coger lo que haya. Mientras no lo enseñes a nadie, solo lo ves tú.', 'Готовь сундуки с предметами. Выбери, кому показать: эти игроки увидят его в инвентаре («Пол и тайники») и смогут взять предметы. Пока не показан — видишь только ты.')}</p>
      {error && <p className="error">{error}</p>}
      {!botines ? <p className="nota">{L('Cargando…', 'Загрузка…')}</p> : botines.length === 0 ? <p className="vacio">{taberna ? L('Aún no hay tabernas.', 'Таверн пока нет.') : L('Aún no hay botines.', 'Сундуков пока нет.')}</p> : botines.map((b) => {
        const todos = jugadores.length > 0 && jugadores.every((m) => b.acceso.includes(m.usuario));
        return (
          <div key={b.id} className="botin-cofre">
            <div className="cab-alijo">
              <strong>{ico} {nombreSin(b) || (taberna ? L('Taberna', 'Таверна') : L('Botín', 'Сундук'))}</strong>
              <button className="btn enlace pequeno" onClick={() => renombrar(b)}>✎ {L('Nombre', 'Название')}</button>
            </div>
            <div className="ver-botin">
              <span className="etq-filtro">👁 {L('Lo ven:', 'Видят:')}</span>
              {jugadores.length === 0 ? <small className="nota">{L('No hay jugadores.', 'Нет игроков.')}</small> : <>
                <button type="button" className={`chip-filtro ${todos ? 'activo' : ''}`} onClick={() => todosAcceso(b, !todos)}>{L('Todos', 'Все')}</button>
                {jugadores.map((m) => <button key={m.usuario} type="button" className={`chip-filtro ${b.acceso.includes(m.usuario) ? 'activo' : ''}`} onClick={() => alternarAcceso(b, m.usuario)}>{m.pj?.nombre || `@${m.alias}`}</button>)}
              </>}
              {!b.acceso.length && <small className="nota pequena"> · {L('oculto (solo tú)', 'скрыт (только ты)')}</small>}
            </div>
            {b.items.length === 0 ? <p className="vacio">{L('Vacío.', 'Пусто.')}</p> : (
              <ul className="lista-suelo-master">{b.items.map((it) => (
                <li key={it.id}>
                  <div className="sm-nombre"><strong>{it.bolsa || it.liquido ? nombreBotin(it).replace(/ ×\d+$/, '') : td(it.nombre)}</strong>{taberna && it.precio && <small className="nota pequena">{textoPC(precioPC(it.precio))}</small>}{textoBonos(it) && <small className="nota pequena">✨ {textoBonos(it)}</small>}</div>
                  <span className="acciones-fila">
                    {taberna && <button type="button" className={`chip-filtro ${it.gratis ? 'activo' : ''}`} title={L('Consumiciones gratis', 'Бесплатные порции')} onClick={() => setGratisDe({ b, it })}>🎁{it.gratis ? ` ${it.gratis}` : ''}</button>}
                    {taberna && <button type="button" className={`chip-filtro ${it.ilimitado ? 'activo' : ''}`} title={L('Ilimitado', 'Бесконечно')} onClick={() => ilimitado(b, it)}>∞</button>}
                    {!it.bolsa && !(taberna && it.ilimitado) && <Numero valor={it.cantidad} min={1} max={9999} set={(n) => cantidad(b, it, n)} />}
                    <button className="btn pequeno peligro" title={L('Eliminar', 'Удалить')} onClick={() => quitarObjeto(b, it)}>🗑</button>
                  </span>
                </li>
              ))}</ul>
            )}
            <div className="acciones-fila">
              <BotonAnadir onClick={() => setAnadirEn(b)}>{L('Añadir objeto', 'Добавить предмет')}</BotonAnadir>
              {!taberna && b.items.length > 0 && <button className="btn pequeno" onClick={() => tirar(b)}>🪨 {L('Tirar todo al suelo', 'Всё на пол')}</button>}
              <button className="btn pequeno peligro" onClick={() => eliminar(b)}>🗑 {taberna ? L('Eliminar taberna', 'Удалить таверну') : L('Eliminar botín', 'Удалить сундук')}</button>
            </div>
          </div>
        );
      })}
      <BotonAnadir onClick={crear}>{taberna ? L('Crear taberna', 'Создать таверну') : L('Crear botín', 'Создать сундук')}</BotonAnadir>
      {gratisDe && <ModalGratis it={gratisDe.it} onOk={(n) => { fijarGratis(gratisDe.b, gratisDe.it, n); setGratisDe(null); }} onClose={() => setGratisDe(null)} />}
      {anadirEn && <ModalAnadirSuelo partida={partida.id} liquidoSuelto={taberna} titulo={L(`Añadir a «${nombreSin(anadirEn)}»`, `Добавить в «${nombreSin(anadirEn)}»`)} boton={taberna ? L('Añadir a la taberna', 'Добавить в таверну') : L('Meter en el botín', 'Положить в сундук')}
        onClose={() => setAnadirEn(null)} onAnadir={(it) => { const b = anadirEn; setAnadirEn(null); hacer(() => cambiarItems(b.id, (l) => juntarSuelo(l, [{ ...it, id: uid(), ...(taberna ? { ilimitado: true } : {}) }]))); }} />}
    </section>
  );
}

/** Consumiciones gratis de un objeto de la taberna (p. ej. un jugador invita a una ronda de 4). 0 = se cobra como siempre. */
function ModalGratis({ it, onOk, onClose }: { it: Item; onOk: (n: number) => void; onClose: () => void }) {
  const [n, setN] = useState(it.gratis || 1);
  return (
    <Modal titulo={`🎁 ${L('Gratis', 'Бесплатно')}: ${td(it.nombre)}`} onClose={onClose}
      pie={<>{!!it.gratis && <button className="btn" onClick={() => onOk(0)}>{L('Quitar', 'Убрать')}</button>}<button className="btn primario" onClick={() => onOk(n)}>{L('Guardar', 'Сохранить')}</button></>}>
      <p className="nota">{L('Cuántas consumiciones no se cobran. Cada vez que un jugador lo usa gasta una; cuando se acaban, se vuelve a cobrar.', 'Сколько порций бесплатно. Каждое использование тратит одну.')}</p>
      <Etiqueta texto={L('Consumiciones gratis', 'Бесплатные порции')}><Numero valor={n} min={1} max={9999} set={setN} /></Etiqueta>
    </Modal>
  );
}
