import { useEffect, useState } from 'react';
import { backend } from '../store';
import { L } from '../i18n';
import { Modal } from '../ui';
import type { Miembro } from '../partidas';
import type { Calidad, Personaje } from '../types';
import { calcularClima, campDefecto, externos, textoClima, tipoClima, NOMBRE_CALIDAD, type Campamento, type CampPj, type ClimaObjeto, type GrupoCamp, type Momento, type TipoClima } from '../clima';

const CLIMAS_OBJ: { id: ClimaObjeto; es: string }[] = [{ id: 'frio', es: 'frío' }, { id: 'templado', es: 'templado' }, { id: 'calido', es: 'cálido' }];
const CALIDADES_T = Object.keys(NOMBRE_CALIDAD) as Calidad[];

/** Carga las hojas enteras de los jugadores activos (el resumen de la partida no lleva el inventario). */
export function useHojas(activos: Miembro[]) {
  const [hojas, setHojas] = useState<Record<string, Personaje>>({});
  const clave = activos.map((m) => m.personaje).join(',');
  useEffect(() => {
    let vivo = true;
    Promise.all(activos.map(async (m) => [m.personaje!, await backend.cargar(m.personaje!)] as const)).then((l) => {
      if (vivo) setHojas(Object.fromEntries(l.filter(([, x]) => x)) as Record<string, Personaje>);
    });
    return () => { vivo = false; };
  }, [clave]); // eslint-disable-line react-hooks/exhaustive-deps
  return hojas;
}

/**
 * Ventana de Campamento (Катя 30-dic), también la de «TS de clima ahora». La rellena el DM: por jugador, manta y mojarse
 * (y en el largo petate y tienda); para el grupo, hoguera, sombra y refugio. Viene marcado lo que llevan; lo que no está en su
 * inventario sale como «(externo)». Abajo, el valor y la CD de cada uno con lo marcado.
 */
export function VentanaCampamento({ momento, activos, clima, inicial, adaptados: adapt0, onListo, onClose, textoBoton, titulo }: {
  momento: Momento; activos: Miembro[]; clima: string | undefined; inicial?: Campamento; adaptados?: Record<string, TipoClima[]>;
  onListo: (c: Campamento, adaptados: Record<string, TipoClima[]>) => void; onClose: () => void; textoBoton: string; titulo?: string;
}) {
  const hojas = useHojas(activos);
  const [grupo, setGrupo] = useState<GrupoCamp>(inicial?.grupo ?? { refugio: 'ninguno' });
  const [pjs, setPjs] = useState<Record<string, CampPj>>(inicial?.pj ?? {});
  const [adaptados, setAdaptados] = useState<Record<string, TipoClima[]>>(adapt0 ?? {});
  const largo = momento === 'largo';
  const tc = tipoClima(clima);
  const de = (id: string): CampPj => pjs[id] ?? (hojas[id] ? campDefecto(hojas[id], clima, momento) : {});
  const poner = (id: string, c: Partial<CampPj>) => setPjs((x) => ({ ...x, [id]: { ...de(id), ...c } }));
  const listo = () => onListo({ descanso: inicial?.descanso, fijo: true, grupo, pj: Object.fromEntries(activos.map((m) => [m.personaje!, de(m.personaje!)])) }, adaptados);
  const chip = (on: boolean, t: string, f: () => void) => <button key={t} type="button" className={`chip-filtro ${on ? 'activo' : ''}`} onClick={f}>{t}</button>;
  return (
    <Modal titulo={titulo ?? L('⛺ Campamento', '⛺ Лагерь')} onClose={onClose} pie={<button className="btn primario" onClick={listo}>{textoBoton}</button>}>
      <div className="campamento-grupo">
        <b>{L('Para todo el grupo', 'Для всей группы')}</b>
        <div className="fila-chips">
          {chip(!!grupo.hoguera, '🔥 Hoguera', () => setGrupo({ ...grupo, hoguera: !grupo.hoguera }))}
          {chip(!!grupo.sombra, '🌳 Sombra', () => setGrupo({ ...grupo, sombra: !grupo.sombra }))}
          <select className="campo mini-sel" value={grupo.refugio ?? 'ninguno'} onChange={(e) => setGrupo({ ...grupo, refugio: e.target.value as GrupoCamp['refugio'] })}>
            <option value="ninguno">{L('Sin refugio', 'Без укрытия')}</option>
            <option value="parcial">{L('Refugio parcial (cueva, ruinas, carro)', 'Частичное укрытие')}</option>
            <option value="completo">{L('Refugio completo (posada, casa)', 'Полное укрытие')}</option>
          </select>
        </div>
      </div>
      {activos.map((m) => {
        const id = m.personaje!, h = hojas[id], c = de(id), ex = h ? externos(h, c) : { manta: false, petate: false, tienda: false };
        const ad = adaptados[id] ?? [];
        const r = h ? calcularClima(h, clima, momento, c, grupo, ad) : undefined;
        const tipos: TipoClima[] = tc === 'normal' ? ['frio', 'calor'] : [tc];
        return (
          <div key={id} className="campamento-pj">
            <b>{h?.nombre || m.pj?.nombre || `@${m.alias}`}</b>
            <div className="fila-chips">
              {chip(!!c.manta, `🧣 Manta${ex.manta ? ' (externo)' : ''}`, () => poner(id, { manta: !c.manta }))}
              {chip(!!c.mojarse, '💦 Mojarse (4 usos de agua)', () => poner(id, { mojarse: !c.mojarse }))}
              {tipos.map((t) => chip(ad.includes(t), `🛡 ${t === 'frio' ? 'Adaptado al frío' : 'Adaptado al calor'}`, () => setAdaptados((x) => ({ ...x, [id]: ad.includes(t) ? ad.filter((y) => y !== t) : [...ad, t] }))))}
            </div>
            {largo && <div className="fila-chips">
              <select className="campo mini-sel" value={c.petate ?? ''} onChange={(e) => poner(id, { petate: (e.target.value || null) as ClimaObjeto | null })}>
                <option value="">{L('Sin petate', 'Без спальника')}</option>
                {CLIMAS_OBJ.map((x) => <option key={x.id} value={x.id}>Petate de clima {x.es}{c.petate === x.id && ex.petate ? ' (externo)' : ''}</option>)}
              </select>
              <select className="campo mini-sel" value={c.tienda?.clima ?? ''} onChange={(e) => poner(id, { tienda: e.target.value ? { clima: e.target.value as ClimaObjeto, calidad: c.tienda?.calidad ?? 'corriente' } : null })}>
                <option value="">{L('No duerme en tienda', 'Без палатки')}</option>
                {CLIMAS_OBJ.map((x) => <option key={x.id} value={x.id}>Tienda de clima {x.es}{c.tienda?.clima === x.id && ex.tienda ? ' (externo)' : ''}</option>)}
              </select>
              {c.tienda && <select className="campo mini-sel" value={c.tienda.calidad} onChange={(e) => poner(id, { tienda: { ...c.tienda!, calidad: e.target.value as Calidad } })}>
                {CALIDADES_T.map((q) => <option key={q} value={q}>{NOMBRE_CALIDAD[q]}</option>)}
              </select>}
            </div>}
            <p className="nota pequena">{r === undefined ? '…' : textoClima('', r).trim()}{r && r.partes.length ? ` · ${r.partes.join(', ')}` : ''}</p>
          </div>
        );
      })}
    </Modal>
  );
}
