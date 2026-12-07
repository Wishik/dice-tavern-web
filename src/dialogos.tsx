import { useEffect, useState } from 'react';
import { L } from './i18n';

/**
 * Avisos y preguntas con la estética de la app (en vez de los cuadros del navegador, que parecen errores de Windows).
 * Sustituye window.alert y window.confirm sin tocar cada sitio que los usa:
 * - alert(msg): muestra el aviso.
 * - confirm(msg): muestra la pregunta y devuelve false; si el jugador dice «Sí», se repite el mismo clic
 *   (o cambio) que la hizo saltar y esta vez confirm(msg) devuelve true.
 */
type Dialogo = { id: number; texto: string; pregunta: boolean; ok?: () => void };
let cola: Dialogo[] = [];
let n = 0;
const oyentes = new Set<(l: Dialogo[]) => void>();
const avisarOyentes = () => oyentes.forEach((f) => f(cola));
const abrir = (d: Omit<Dialogo, 'id'>) => { if (cola.some((x) => x.texto === d.texto)) return; cola = [...cola, { ...d, id: ++n }]; avisarOyentes(); };
const cerrar = (id: number) => { cola = cola.filter((d) => d.id !== id); avisarOyentes(); };

/** Último gesto del jugador (clic o cambio), para repetirlo al confirmar. */
let gesto: { el: EventTarget; tipo: string } | null = null;
/** Preguntas ya contestadas con «Sí» en esta cadena de repeticiones (si un mismo clic hace dos preguntas seguidas, no vuelve a la primera). */
let aprobados = new Set<string>();

export function instalarDialogos() {
  const nativoConfirm = window.confirm.bind(window);
  for (const tipo of ['click', 'change']) {
    document.addEventListener(tipo, (e) => {
      if ((e.target as HTMLElement)?.closest?.('.dialogo-app')) return;
      gesto = { el: e.target!, tipo };
      setTimeout(() => { if (gesto?.el === e.target) gesto = null; }, 0);
    }, true);
  }
  window.alert = (msg?: unknown) => abrir({ texto: String(msg ?? ''), pregunta: false });
  window.confirm = (msg?: unknown) => {
    const texto = String(msg ?? '');
    if (aprobados.has(texto)) return true;
    const g = gesto;
    // Sin un clic detrás no se puede repetir: se usa la pregunta del navegador.
    if (!g || !(g.el as Node).isConnected) return nativoConfirm(texto);
    const cadena = [...aprobados];
    abrir({
      texto, pregunta: true, ok: () => {
        if (!(g.el as Node).isConnected) return;
        aprobados = new Set([...cadena, texto]);
        try { g.el.dispatchEvent(g.tipo === 'click' ? new MouseEvent('click', { bubbles: true, cancelable: true }) : new Event('change', { bubbles: true })); }
        finally { aprobados = new Set(); }
      },
    });
    return false;
  };
}

/** Lo que se pinta encima de todo (va una vez en App). */
export function Dialogos() {
  const [l, setL] = useState<Dialogo[]>(cola);
  useEffect(() => { oyentes.add(setL); return () => { oyentes.delete(setL); }; }, []);
  const d = l[0];
  useEffect(() => {
    if (!d) return;
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar(d.id); if (e.key === 'Enter') { cerrar(d.id); d.ok?.(); } };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [d]);
  if (!d) return null;
  return (
    <div className="dialogo-fondo dialogo-app" onClick={() => cerrar(d.id)}>
      <div className="dialogo" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="dialogo-icono">{d.pregunta ? '❓' : '📜'}</div>
        <div className="dialogo-texto">{d.texto.split('\n').map((t, i) => t ? <p key={i}>{t}</p> : null)}</div>
        <div className="dialogo-botones">
          {d.pregunta ? <>
            <button className="btn" onClick={() => cerrar(d.id)}>{L('No', 'Нет')}</button>
            <button className="btn primario" autoFocus onClick={() => { cerrar(d.id); d.ok?.(); }}>{L('Sí', 'Да')}</button>
          </> : <button className="btn primario" autoFocus onClick={() => cerrar(d.id)}>{L('Entendido', 'Понятно')}</button>}
        </div>
      </div>
    </div>
  );
}
