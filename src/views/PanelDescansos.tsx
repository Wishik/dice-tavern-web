import { useEffect, useState } from 'react';
import { backend } from '../store';
import { useDatos, type Clase } from '../data';
import { buscarClase } from '../avisos';
import { L } from '../i18n';
import { Modal } from '../ui';
import { uid } from '../rules';
import type { Miembro, Partida } from '../partidas';
import type { ClaseComida, Personaje } from '../types';
import { cambiarCampana, type Campana } from '../campanaDatos';
import { amanecer as amanecerPj } from '../amanecer';
import { CLAVE_DESCANSO, finCorto, finLargo, type ModoLargo } from '../descansosDM';

/** Máximo de descansos cortos al día (fijo, también para el DM). */
export const CORTOS_DIA = 2;

/** Jugadores activos de la partida (con personaje y sin marcar como inactivos). */
export const activosDe = (miembros: Miembro[], c: Campana) => miembros.filter((m) => m.personaje && m.pj && !(c.inactivos ?? []).includes(m.personaje));

/** Carga la hoja entera de un jugador, la cambia y guarda lo que el máster puede tocar. */
async function cambiarHoja(id: string, f: (x: Personaje) => void) {
  const x = await backend.cargar(id);
  if (!x) return;
  f(x);
  x.actualizado = new Date().toISOString();
  await backend.guardarMaster(x);
}

type Ventana = null | 'inicioCorto' | 'inicioLargo' | 'amanecer' | 'finCorto' | 'finLargo';

/**
 * Panel de descansos del DM (Sistema de carga v1.5): corto (máx. 2 al día) con pausa y PG previstos;
 * largo con Iniciar → Amanecer → Finalizar. El estado va en partidas.combate.campana.
 */
export function PanelDescansos({ partida, miembros, onCambio }: { partida: Partida; miembros: Miembro[]; onCambio: () => void }) {
  const clases = useDatos<Clase[]>('clases');
  const [local, setLocal] = useState<Campana | null>(null);
  useEffect(() => setLocal(null), [partida]);
  const c: Campana = local ?? partida.combate?.campana ?? {};
  const d = c.descanso ?? null;
  const [ventana, setVentana] = useState<Ventana>(null);
  const [efectivo, setEfectivo] = useState<Record<string, boolean>>({});
  const [modos, setModos] = useState<Record<string, ModoLargo>>({});
  const [ocupado, setOcupado] = useState(false);
  const activos = activosDe(miembros, c);
  const cortosHoy = c.cortosHoy ?? 0;

  const cambiar = async (f: (c: Campana) => Campana) => { const n = await cambiarCampana(partida.id, f); setLocal(n); onCambio(); return n; };
  const hacer = async (f: () => Promise<unknown>) => {
    if (ocupado) return;
    setOcupado(true);
    try { await f(); } catch (e) { alert((e as Error).message); } finally { setOcupado(false); }
  };
  /** Estado de comida de cada jugador al empezar (en un descanso corto vale ese). */
  const comidas = () => Object.fromEntries(activos.map((m) => [m.personaje!, m.pj!.estados?.includes('comida') ? (m.pj!.estadosDetalle?.comida?.clase ?? null) : null])) as Record<string, ClaseComida | null>;

  const iniciar = (tipo: 'corto' | 'largo') => hacer(async () => {
    await cambiar((x) => ({ ...x, descanso: { id: uid(), tipo, comida: comidas() }, cortosHoy: tipo === 'corto' ? (x.cortosHoy ?? 0) + 1 : x.cortosHoy }));
    setVentana(tipo === 'corto' ? 'inicioCorto' : 'inicioLargo');
  });
  const pausar = (pausa: boolean) => hacer(() => cambiar((x) => (x.descanso ? { ...x, descanso: { ...x.descanso, pausa } } : x)));
  const [resumen, setResumen] = useState<{ nombre: string; lineas: string[] }[]>([]);
  const amanecer = () => hacer(async () => {
    // Cierra el día de cada jugador activo (media de comida → Desnutrido y dados; bebida → Deshidratado; Conserva +1 día).
    // Los descansos cortos vuelven a 2.
    const ajustes: Record<string, number> = {}, res: { nombre: string; lineas: string[] }[] = [];
    for (const m of activos) await cambiarHoja(m.personaje!, (x) => { const r = amanecerPj(x, c.clima); ajustes[m.personaje!] = r.ajusteDg; res.push({ nombre: nombre(m), lineas: r.lineas }); });
    await cambiar((x) => (x.descanso ? { ...x, descanso: { ...x.descanso, amanecer: true, ajustes }, cortosHoy: 0 } : x));
    setResumen(res);
    setVentana('amanecer');
  });
  const finalizarCorto = () => hacer(async () => {
    if (!d) return;
    for (const m of activos) await cambiarHoja(m.personaje!, (x) => finCorto(x, d.id, buscarClase(clases, x.clase), efectivo[m.personaje!] ?? true));
    await cambiar((x) => ({ ...x, descanso: null }));
    setVentana(null);
  });
  const finalizarLargo = () => hacer(async () => {
    if (!d) return;
    for (const m of activos) await cambiarHoja(m.personaje!, (x) => finLargo(x, buscarClase(clases, x.clase), modos[m.personaje!] ?? 'efectivo', d.ajustes?.[m.personaje!] ?? 0));
    await cambiar((x) => ({ ...x, descanso: null }));
    setVentana(null);
  });
  const abrirFin = () => { setEfectivo({}); setModos({}); setVentana(d?.tipo === 'corto' ? 'finCorto' : 'finLargo'); };

  const nombre = (m: Miembro) => m.pj?.nombre || `@${m.alias}`;
  const previstosDe = (m: Miembro) => { const x = m.pj?.estadosDetalle?.[CLAVE_DESCANSO]; return d && x?.nota === d.id ? { pg: x.pg ?? 0, dados: x.contador ?? 0 } : null; };

  return (
    <section className="tarjeta panel-descansos">
      <h3>{L('Descansos', 'Отдых')}</h3>
      {!d && (
        <div className="fila-botones">
          <button className="btn" disabled={ocupado || cortosHoy >= CORTOS_DIA || !activos.length} title={cortosHoy >= CORTOS_DIA ? L('Ya no quedan descansos cortos hoy: llegan 2 nuevos al Amanecer.', 'Короткие отдыхи на сегодня закончились: 2 новых — на рассвете.') : undefined}
            onClick={() => iniciar('corto')}>☀️ {L('Iniciar descanso corto', 'Начать короткий отдых')} ({CORTOS_DIA - cortosHoy}/{CORTOS_DIA})</button>
          <button className="btn" disabled={ocupado || !activos.length} onClick={() => iniciar('largo')}>🌙 {L('Iniciar descanso largo', 'Начать долгий отдых')}</button>
        </div>
      )}
      {d && (
        <>
          <p className="nota">
            {d.tipo === 'corto' ? L('☀️ Descanso corto en marcha.', '☀️ Идёт короткий отдых.') : d.amanecer ? L('🌅 Descanso largo: ya es de día.', '🌅 Долгий отдых: уже день.') : L('🌙 Descanso largo: es de noche.', '🌙 Долгий отдых: ночь.')}
            {d.pausa && <b> ⏸ {L('En pausa', 'На паузе')}</b>}
          </p>
          <div className="fila-botones">
            {d.pausa
              ? <button className="btn primario" disabled={ocupado} onClick={() => pausar(false)}>▶ {L('Reanudar', 'Продолжить')}</button>
              : <>
                {d.tipo === 'corto' && <button className="btn primario" disabled={ocupado} onClick={abrirFin}>☀️ {L('Finalizar descanso corto', 'Закончить короткий отдых')}</button>}
                {d.tipo === 'largo' && !d.amanecer && <button className="btn primario" disabled={ocupado} onClick={amanecer}>🌅 {L('Amanecer', 'Рассвет')}</button>}
                {d.tipo === 'largo' && d.amanecer && <button className="btn primario" disabled={ocupado} onClick={abrirFin}>🌙 {L('Finalizar descanso largo', 'Закончить долгий отдых')}</button>}
                <button className="btn" disabled={ocupado} onClick={() => pausar(true)}>⏸ {L('Pausar', 'Пауза')}</button>
              </>}
          </div>
          {d.tipo === 'corto' && (
            <ul className="lista-descanso">
              {activos.map((m) => { const pv = previstosDe(m); return <li key={m.personaje}>{nombre(m)}: {pv ? L(`${pv.dados} DG · +${pv.pg} PG previstos`, `${pv.dados} КХ · +${pv.pg} хитов`) : L('sin dados gastados', 'кости не потрачены')}</li>; })}
            </ul>
          )}
        </>
      )}

      {ventana === 'inicioCorto' && <Modal titulo={L('Descanso corto', 'Короткий отдых')} onClose={() => setVentana(null)} pie={<button className="btn primario" onClick={() => setVentana(null)}>{L('Vale', 'Ок')}</button>}>
        <p>{L('Empieza el descanso corto: preparar el campamento, comer y descansar.', 'Начинается короткий отдых: разбить лагерь, поесть и отдохнуть.')}</p>
        <p className="nota">{L('Los jugadores gastan dados de golpe y comen. Los PG se muestran como previstos y se aplican al finalizar.', 'Игроки тратят кости хитов и едят. Хиты видны как ожидаемые и прибавятся в конце.')}</p>
      </Modal>}
      {ventana === 'inicioLargo' && <Modal titulo={L('Descanso largo', 'Долгий отдых')} onClose={() => setVentana(null)} pie={<button className="btn primario" onClick={() => setVentana(null)}>{L('Vale', 'Ок')}</button>}>
        <p>{L('Empieza el descanso largo: la parte de la noche. Montar campamento, cena, descanso y guardias.', 'Начинается долгий отдых: ночная часть. Лагерь, ужин, сон и дозоры.')}</p>
      </Modal>}
      {ventana === 'amanecer' && <Modal titulo={L('Amanecer', 'Рассвет')} onClose={() => setVentana(null)} pie={<button className="btn primario" onClick={() => setVentana(null)}>{L('Vale', 'Ок')}</button>}>
        <p>{L('Ha terminado la noche. Empieza el día: desayuno y preparación para partir.', 'Ночь закончилась. Начинается день: завтрак и сборы в путь.')}</p>
        {resumen.map((r) => <div key={r.nombre} className="resumen-amanecer"><b>{r.nombre}</b><ul>{r.lineas.map((l) => <li key={l}>{l}</li>)}</ul></div>)}
      </Modal>}
      {ventana === 'finCorto' && <Modal titulo={L('Finalizar descanso corto', 'Закончить короткий отдых')} onClose={() => setVentana(null)}
        pie={<button className="btn primario" disabled={ocupado} onClick={finalizarCorto}>☀️ {L('Finalizar', 'Закончить')}</button>}>
        <p className="nota">{L('Efectivo: se aplican los PG, se recargan los rasgos de descanso corto, Intoxicado −1 y alcohol −3. No efectivo: solo la mitad de los PG previstos.', 'Эффективный: хиты, черты короткого отдыха, Отравление пищей −1, алкоголь −3. Неэффективный: только половина ожидаемых хитов.')}</p>
        <ul className="lista-descanso">
          {activos.map((m) => { const pv = previstosDe(m); return (
            <li key={m.personaje}><label><input type="checkbox" checked={efectivo[m.personaje!] ?? true} onChange={(e) => setEfectivo((x) => ({ ...x, [m.personaje!]: e.target.checked }))} /> {nombre(m)} · {L('Efectivo', 'Эффективный')}</label>
              {pv && <span className="nota"> (+{pv.pg} PG)</span>}</li>
          ); })}
        </ul>
      </Modal>}
      {ventana === 'finLargo' && <Modal titulo={L('Finalizar descanso largo', 'Закончить долгий отдых')} onClose={() => setVentana(null)}
        pie={<button className="btn primario" disabled={ocupado} onClick={finalizarLargo}>🌙 {L('Finalizar', 'Закончить')}</button>}>
        <p className="nota">{L('¿Para quién ha sido efectivo?', 'Для кого отдых был эффективным?')}</p>
        {activos.map((m) => (
          <div key={m.personaje} className="fila-modo-largo">
            <b>{nombre(m)}</b>
            <select className="campo" value={modos[m.personaje!] ?? 'efectivo'} onChange={(e) => setModos((x) => ({ ...x, [m.personaje!]: e.target.value as ModoLargo }))}>
              <option value="efectivo">{L('Efectivo', 'Эффективный')}</option>
              <option value="corto">{L('No efectivo, pero cuenta como descanso corto', 'Неэффективный, но считается коротким')}</option>
              <option value="nada">{L('No efectivo y no cuenta', 'Неэффективный и не считается')}</option>
            </select>
          </div>
        ))}
        <p className="nota pequena">{L('Efectivo: todos los PG, dados de golpe (con el ajuste de la comida), −1 Agotamiento, rasgos, Intoxicado −2, alcohol a 0. Cuenta como corto: la mitad de los PG que faltan y lo del descanso corto. En todos los casos avanzan Desnutrido y Deshidratado.', 'Эффективный: все хиты, кости хитов (с поправкой еды), −1 истощение, черты, Отравление пищей −2, алкоголь 0. Как короткий: половина недостающих хитов и короткий отдых. В любом случае растут Недоедание и Обезвоживание.')}</p>
      </Modal>}
    </section>
  );
}
