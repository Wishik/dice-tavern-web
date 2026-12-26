import { describe, expect, it } from 'vitest';
import { nuevoPersonaje } from '../personaje';
import { dadoEnDescanso, finCorto, finLargo, previstos } from '../descansosDM';
import { ponerEstado } from '../comidaBebida';

const pj = (con = 14) => { const p = nuevoPersonaje('z'); p.estados = []; p.estadosDetalle = {}; p.agotamiento = 0; p.caracteristicas.CON = con; p.nivel = 4; p.pg = { actual: 10, max: 30, temp: 0 }; p.dgUsados = 0; return p; };

describe('descansos del DM (v1.5)', () => {
  it('dados en descanso corto: CON una vez, comida en cada dado (mínimo 1)', () => {
    const p = pj(14); // CON +2
    expect(dadoEnDescanso(p, 'd1', 5, 'comerciante')).toBe(5 + 1 + 2);
    expect(dadoEnDescanso(p, 'd1', 3, 'comerciante')).toBe(4);
    expect(previstos(p, 'd1')).toEqual({ pg: 12, dados: 2 });
    expect(previstos(p, 'otro')).toEqual({ pg: 0, dados: 0 });
    const q = pj(10);
    expect(dadoEnDescanso(q, 'd2', 1, 'pobre')).toBe(1);
    expect(p.pg.actual).toBe(10);
  });
  it('finalizar corto: efectivo suma los previstos; no efectivo, la mitad', () => {
    const p = pj(10); dadoEnDescanso(p, 'd', 7, null);
    finCorto(p, 'd', null, true);
    expect(p.pg.actual).toBe(17);
    expect(p.estadosDetalle!._descanso).toBeUndefined();
    expect(p.descansosCortos).toBe(1);
    const q = pj(10); dadoEnDescanso(q, 'd', 7, null);
    finCorto(q, 'd', null, false);
    expect(q.pg.actual).toBe(13);
    expect(q.descansosCortos ?? 0).toBe(0);
  });
  it('finalizar largo: efectivo, cuenta como corto o nada; Desnutrido al máximo siempre da agotamiento', () => {
    const a = pj(); finLargo(a, null, 'efectivo');
    expect(a.pg.actual).toBe(30);
    const b = pj(); finLargo(b, null, 'corto');
    expect(b.pg.actual).toBe(20);
    const c = pj(10); ponerEstado(c, 'desnutrido', { contador: 3 });
    finLargo(c, null, 'nada');
    expect(c.pg.actual).toBe(10);
    expect(c.agotamiento).toBe(1);
  });
});
