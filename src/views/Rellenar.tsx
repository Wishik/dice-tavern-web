import { useFicha } from './Ficha';
import { Modal } from '../ui';
import { L } from '../i18n';
import { td } from '../datosRu';
import { CAP_CONTENEDOR, fuentesRelleno, hueco, nombreMunicion, porId, rellenar } from '../municion';

/** Rellenar un contenedor de munición: pregunta de dónde sale la munición (mochila, cinturón u otro contenedor). */
export function ModalRellenar({ contId, onClose }: { contId: string; onClose: () => void }) {
  const { p, upd } = useFicha();
  const cont = porId(p, contId);
  if (!cont) return null;
  const fuentes = fuentesRelleno(p, cont);
  const lleno = !hueco(cont);
  const zona = (z: string) => z === 'mochila' ? L('mochila', 'рюкзак') : z === 'cinturon' ? L('cinturón', 'пояс') : L('equipo', 'снаряжение');
  return (
    <Modal titulo={L(`Rellenar: ${td(cont.nombre)}`, `Пополнить: ${td(cont.nombre)}`)} onClose={onClose}>
      <p>🏹 {L('Lleva', 'Внутри')} <strong>{cont.municion ?? 0}/{CAP_CONTENEDOR}</strong>{cont.municion ? ` (${td(nombreMunicion(cont))})` : ''}.</p>
      {lleno ? <p className="nota">{L('Ya está lleno.', 'Уже полон.')}</p>
        : fuentes.length === 0 ? <p className="error">{L(`No tienes ${td(nombreMunicion(cont)).toLowerCase()} para rellenarlo (ni en la mochila, ni en el cinturón, ni en otro contenedor).`, `Нечем пополнить: нет «${td(nombreMunicion(cont))}» ни в рюкзаке, ни на поясе, ни в другом контейнере.`)}</p>
        : <>
          <p>{L(`¿De dónde quieres rellenar ${td(cont.nombre).toLowerCase()}?`, `Откуда пополнить «${td(cont.nombre)}»?`)}</p>
          <div className="lista-opciones">
            {fuentes.map((f) => <button key={f.id} className="btn" onClick={() => { upd((x) => { rellenar(x, contId, f.id); }); onClose(); }}>
              {f.contenedor ? '🏹 ' : ''}{td(f.nombre)} <small>({zona(f.zona)} · {f.disponible}{f.contenedor ? L(' dentro', ' внутри') : ''}) → +{Math.min(f.disponible, hueco(cont))}</small>
            </button>)}
          </div>
        </>}
    </Modal>
  );
}
