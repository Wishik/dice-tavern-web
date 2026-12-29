import { useState } from 'react';
import { Modal } from '../ui';
import { L } from '../i18n';
import { td } from '../datosRu';
import { backend } from '../store';
import { cambiarJugador, type Miembro } from '../partidas';
import { aprobar, nombreEnganche, peticiones, rechazar } from '../permisosAtado';
import { cambiarCampana } from '../campanaDatos';
import { meterEnMochila, cabeEnMochila } from '../rules';
import type { Personaje } from '../types';

/**
 * Atado a la mochila con permiso del máster (Катя 29-dic), solo jugadores activos de la campaña:
 * - peticiones para atar algo que no es lo pensado para el enganche (Permitir / No);
 * - lo que ya llevan atado sin validar (al entrar o activarse): Validar / Quitar (a la mochila, o al suelo si no cabe).
 */
export function AvisosAtado({ partida, revisado, miembros, onCambio }: { partida: string; revisado: Record<string, string[]>; miembros: Miembro[]; onCambio: () => void }) {
  const [oculto, setOculto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const pets = miembros.flatMap((m) => (m.pj && m.personaje ? peticiones(m.pj).map((a) => ({ m, a })) : []));
  const raros = miembros.flatMap((m) => (m.pj && m.personaje ? (m.pj.atadoRaro ?? []).filter((a) => !(revisado[m.personaje!] ?? []).includes(a.id)).map((a) => ({ m, a })) : []));
  const clave = [...pets.map((x) => x.a.id), ...raros.map((x) => x.a.id)].join(',');
  if (!clave || oculto === clave) return null;
  const revisar = (pj: string, id: string) => cambiarCampana(partida, (c) => ({ ...c, atadoRevisado: { ...(c.atadoRevisado ?? {}), [pj]: [...new Set([...(c.atadoRevisado?.[pj] ?? []), id])] } }));
  const hacer = async (m: Miembro, f: (x: Personaje) => string | null | void) => {
    if (!m.personaje) return;
    setOcupado(true);
    try {
      const x = await backend.cargar(m.personaje); if (!x) throw new Error(L('No se encontró el personaje.', 'Персонаж не найден.'));
      const aviso = f(x);
      await cambiarJugador(m.personaje, { mochila: x.mochila, cinturon: x.cinturon, equipo: x.equipo, estadosDetalle: x.estadosDetalle, suelo: x.suelo });
      if (aviso) alert(aviso);
      onCambio();
    } catch (e) { alert(String((e as Error).message ?? e)); }
    finally { setOcupado(false); }
  };
  const quitar = (x: Personaje, id: string) => {
    for (const l of Object.values(x.equipo.mochila?.atado ?? {})) {
      const k = (l ?? []).findIndex((y) => y.id === id); if (k < 0) continue;
      const [y] = l!.splice(k, 1);
      if (cabeEnMochila(x, y)) meterEnMochila(x, y); else (x.suelo ??= []).push(y);
      return;
    }
  };
  return (
    <Modal titulo={L('🪢 Atado a la mochila: permiso del máster', '🪢 Привязанное: разрешение мастера')} onClose={() => setOculto(clave)}
      pie={<button className="btn" onClick={() => setOculto(clave)}>{L('Más tarde', 'Позже')}</button>}>
      <ul className="lista-avisos-dm">
        {pets.map(({ m, a }) => (
          <li key={a.id} className="aviso-dm">
            <p><strong>{m.pj!.nombre}</strong> {L(`quiere atar «${td(a.nombre)}»${a.cantidad > 1 ? ` ×${a.cantidad}` : ''} en el enganche ${nombreEnganche(a.e)}.`, `хочет привязать «${td(a.nombre)}» (${nombreEnganche(a.e)}).`)}</p>
            <div className="fila-botones">
              <button className="btn" disabled={ocupado} onClick={() => { let nuevo: string | undefined; hacer(m, (x) => { const r = aprobar(x, a.id); nuevo = r.id; return r.error ?? null; }).then(() => { if (nuevo && m.personaje) revisar(m.personaje, nuevo).then(onCambio).catch(() => {}); }); }}>✓ {L('Permitir', 'Разрешить')}</button>
              <button className="btn peligro" disabled={ocupado} onClick={() => hacer(m, (x) => { rechazar(x, a.id); })}>✗ {L('No', 'Нет')}</button>
            </div>
          </li>
        ))}
        {raros.map(({ m, a }) => (
          <li key={a.id} className="aviso-dm">
            <p><strong>{m.pj!.nombre}</strong> {L(`lleva «${td(a.nombre)}» atado en el enganche ${nombreEnganche(a.e)}, que no es lo pensado para él. Revísalo.`, `носит «${td(a.nombre)}» на креплении ${nombreEnganche(a.e)}.`)}</p>
            <div className="fila-botones">
              <button className="btn" disabled={ocupado} onClick={async () => { setOcupado(true); try { await revisar(m.personaje!, a.id); onCambio(); } catch (e) { alert(String((e as Error).message ?? e)); } finally { setOcupado(false); } }}>✓ {L('Visto, se queda', 'Оставить')}</button>
              <button className="btn peligro" disabled={ocupado} onClick={() => hacer(m, (x) => { quitar(x, a.id); })}>✗ {L('Quitar (a su mochila)', 'Снять (в рюкзак)')}</button>
            </div>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
