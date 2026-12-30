import { useState } from 'react';
import { Modal } from '../ui';
import { L } from '../i18n';
import { noTiraAviso, pendientes, resolverAviso } from '../comidaBebida';
import { cambiarJugador, type Miembro } from '../partidas';

/**
 * TS que le salen SOLO al DM (Sistema de carga v1.5): Ebrio, Inconsciente por el alcohol y comida en mal estado.
 * El jugador tira en la mesa y el DM marca Superada o Fallada; la app aplica el resultado en la hoja del jugador.
 */
export function AvisosDM({ miembros, onCambio }: { miembros: Miembro[]; onCambio: () => void }) {
  const [oculto, setOculto] = useState<string>('');
  const [ocupado, setOcupado] = useState(false);
  // Antes de cualquier return: el número de hooks no puede cambiar entre renders.
  const [elegir, setElegir] = useState<{ id: string; frio: boolean; calor: boolean } | null>(null);
  const lista = miembros.flatMap((m) => (m.pj && m.personaje ? pendientes(m.pj).map((a) => ({ m, a })) : []));
  const clave = lista.map((x) => x.a.id).join(',');
  if (!lista.length || oculto === clave) return null;
  const resolver = async (m: Miembro, id: string, superada: boolean | 'noTira', quitar: { frio?: boolean; calor?: boolean } = {}) => {
    if (!m.pj || !m.personaje) return;
    const x = { estados: [...m.pj.estados], estadosDetalle: structuredClone(m.pj.estadosDetalle ?? {}), agotamiento: m.pj.agotamiento, pg: { ...m.pj.pg } };
    if (superada === 'noTira') noTiraAviso(x, id, quitar); else resolverAviso(x, id, superada);
    setOcupado(true);
    try { await cambiarJugador(m.personaje, { estados: x.estados, estadosDetalle: x.estadosDetalle, agotamiento: x.agotamiento }); onCambio(); }
    catch (e) { alert(String((e as Error).message ?? e)); }
    finally { setOcupado(false); setElegir(null); }
  };
  return (
    <Modal titulo={L('🎲 Tiradas de salvación para el DM', '🎲 Спасброски для мастера')} onClose={() => setOculto(clave)}
      pie={<button className="btn" onClick={() => setOculto(clave)}>{L('Más tarde', 'Позже')}</button>}>
      <p className="nota">{L('El jugador tira en la mesa; marca el resultado y la app lo aplica en su hoja.', 'Игрок бросает за столом; отметь результат.')}</p>
      {lista.some(({ a }) => a.tipo === 'clima') && <p className="nota pequena">🌡️ {L('Clima: superada → su CD sube +1 para la siguiente; fallada → Agotamiento (frío o calor) +1. «No tira» (aclimatado): cuenta como superada y la CD acumulada vuelve a 0; el Agotamiento de clima solo se quita si lo marcas.', 'Климат: успех → СЛ +1; провал → истощение +1; «Не бросает» — сброс.')}</p>}
      <ul className="lista-avisos-dm">
        {lista.map(({ m, a }) => (
          <li key={a.id} className="aviso-dm">
            <p><strong>{a.texto}</strong>{a.tipo === 'malEstado' && !a.noTira && <small> · {L(`si falla: Intoxicado +${a.puntos ?? 1} y cuenta como Nada (−1); si la supera, cuenta como comida Pobre`, `провал: интоксикация +${a.puntos ?? 1}`)}</small>}</p>
            {(a.noTira || elegir?.id === a.id) && (() => {
              const ag = m.pj?.estadosDetalle?._agot ?? {};
              const e = elegir?.id === a.id ? elegir : { id: a.id, frio: false, calor: false };
              const niv = (n: number) => (n === 1 ? '1 nivel' : `${n} niveles`);
              return <div className="fila-chips">
                {(['frio', 'calor'] as const).filter((k) => a.tipo === 'clima' && (ag[k] ?? 0) > 0).map((k) => <label key={k}><input type="checkbox" checked={e[k]} onChange={(ev) => setElegir({ ...e, [k]: ev.target.checked })} /> {L(`Quitar Agotamiento (${k === 'frio' ? 'frío' : 'calor'}) (${niv(ag[k] ?? 0)})`, `Снять истощение (${k}) (${ag[k]})`)}</label>)}
                <button className="btn primario" disabled={ocupado} onClick={() => resolver(m, a.id, 'noTira', e)}>✓ {a.noTira ? L('Vale', 'Ок') : L('No tira', 'Не бросает')}</button>
              </div>;
            })()}
            {!a.noTira && elegir?.id !== a.id && <div className="fila-botones">
              <button className="btn" disabled={ocupado} onClick={() => resolver(m, a.id, true)}>✓ {L('Superada', 'Успех')}</button>
              <button className="btn peligro" disabled={ocupado} onClick={() => resolver(m, a.id, false)}>✗ {L('Fallada', 'Провал')}</button>
              {a.tipo === 'clima' && <button className="btn" disabled={ocupado} onClick={() => { const ag = m.pj?.estadosDetalle?._agot; if ((ag?.frio ?? 0) + (ag?.calor ?? 0) > 0) setElegir({ id: a.id, frio: false, calor: false }); else resolver(m, a.id, 'noTira'); }}>🏕 {L('No tira', 'Не бросает')}</button>}
            </div>}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
