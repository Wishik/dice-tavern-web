import { describe, expect, it } from 'vitest';
import { nuevoPersonaje } from '../personaje';
import { descansoCorto, descansoLargo } from '../recursos';
import type { Clase } from '../data';

const brujo = { nombre: 'Brujo', tabla: [{ nivel: 1, rasgos: '', 'Maná': '1' }, { nivel: 2, rasgos: '', 'Maná': '2' }] } as unknown as Clase;
describe('cargas de conjuros fijos y Magia del pacto', () => {
  it('el descanso corto recarga las cargas de corto y el maná del brujo; el largo, todas', () => {
    const p = nuevoPersonaje();
    p.clase = 'Brujo'; p.nivel = 2; p.pm = { max: 2, actual: 0 };
    p.conjuros = [
      { nombre: 'A', nivel: 1, adicional: true, fijo: { origen: 'otro', ubicacion: 'otros', cargas: { max: 2, usadas: 2, recarga: 'corto' } } },
      { nombre: 'B', nivel: 1, adicional: true, fijo: { origen: 'otro', ubicacion: 'otros', cargas: { max: 1, usadas: 1, recarga: 'largo' } } },
      { nombre: 'C', nivel: 1, adicional: true, fijo: { origen: 'otro', ubicacion: 'otros', cargas: { max: 1, usadas: 1, recarga: 'manual' } } },
    ];
    descansoCorto(p, brujo);
    expect(p.pm.actual).toBe(2);
    expect(p.conjuros.map((c) => c.fijo!.cargas!.usadas)).toEqual([0, 1, 1]);
    p.conjuros[0].fijo!.cargas!.usadas = 2;
    descansoLargo(p);
    expect(p.conjuros.map((c) => c.fijo!.cargas!.usadas)).toEqual([0, 0, 1]);
  });
});
