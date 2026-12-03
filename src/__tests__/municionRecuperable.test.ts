import { describe, expect, it } from 'vitest';
import { caeAlSuelo, esRecuperable, probAlAzar } from '../municion';
import type { Item } from '../types';

const m = (nombre: string, extra: Partial<Item> = {}): Item => ({ id: 'x', nombre, descripcion: '', precio: '', cantidad: 1, tipo: 'municion', ...extra });

describe('munición recuperable', () => {
  it('por defecto: flechas, virotes y dardos sí; balas y proyectiles de honda no', () => {
    expect(esRecuperable(m('Flechas'))).toBe(true);
    expect(esRecuperable(m('Virotes'))).toBe(true);
    expect(esRecuperable(m('Dardos de cerbatana'))).toBe(true);
    expect(esRecuperable(m('Balas'))).toBe(false);
    expect(esRecuperable(m('Proyectiles de honda'))).toBe(false);
  });
  it('se puede cambiar (flecha explosiva)', () => {
    expect(esRecuperable(m('Flecha explosiva', { recuperable: false }))).toBe(false);
    expect(caeAlSuelo(m('Flecha explosiva', { recuperable: false }), 0, 50)).toBe(false);
  });
  it('cada disparo: probabilidad al azar entre 10 y 50 %', () => {
    expect(probAlAzar(0)).toBe(10);
    expect(probAlAzar(0.999999)).toBeCloseTo(50, 3);
    expect(caeAlSuelo(m('Flechas'), 0.29, 30)).toBe(true);
    expect(caeAlSuelo(m('Flechas'), 0.31, 30)).toBe(false);
  });
});
