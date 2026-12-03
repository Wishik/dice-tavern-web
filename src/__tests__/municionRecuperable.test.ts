import { describe, expect, it } from 'vitest';
import { caeAlSuelo, esRecuperable, probRecuperar } from '../municion';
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
    expect(caeAlSuelo(m('Flecha explosiva', { recuperable: false }), 0)).toBe(false);
  });
  it('probabilidad entre 10 y 50 %', () => {
    expect(probRecuperar(m('Flechas', { probRecuperar: 90 }))).toBe(50);
    expect(probRecuperar(m('Flechas', { probRecuperar: 1 }))).toBe(10);
    const f = m('Flechas', { probRecuperar: 30 });
    expect(caeAlSuelo(f, 0.29)).toBe(true);
    expect(caeAlSuelo(f, 0.31)).toBe(false);
  });
});
