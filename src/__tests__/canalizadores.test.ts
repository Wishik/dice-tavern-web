import { describe, it, expect } from 'vitest';
import { nuevoPersonaje } from '../personaje';
import { activarCanal, canalesDe, focosActivos, nombreConCanales, unirCanal } from '../canalizadores';
import type { Item } from '../types';

const obj = (id: string, nombre: string, extra: Partial<Item> = {}): Item => ({ id, nombre, descripcion: '', precio: '', cantidad: 1, tipo: 'otro', ...extra });

describe('canalizadores (v1.3)', () => {
  it('solo 1 activo por clase y funciona si está equipado', () => {
    const p = nuevoPersonaje('x');
    const suelto = obj('s', 'Canalizador arcano', { subtipo: 'Canalizador arcano', tipo: 'extra', activo: true });
    const anillo = obj('a', 'Anillo', { tipo: 'anillo' });
    unirCanal(anillo, obj('c2', 'Canalizador arcano', { subtipo: 'Canalizador arcano' }));
    p.mochila.push(suelto); p.equipo.anillo1 = anillo;
    expect(nombreConCanales(anillo)).toBe('Anillo · Canalizador arcano');
    expect(focosActivos(p)).toHaveLength(0);
    activarCanal(p, 'c2');
    expect(canalesDe(p).filter((c) => c.activo).map((c) => c.id)).toEqual(['c2']);
    expect(focosActivos(p)).toHaveLength(1);
    // El suelto solo funciona en una mano.
    activarCanal(p, 's');
    expect(focosActivos(p)).toHaveLength(0);
    p.mochila = []; p.equipo.manoTorpe = suelto;
    expect(focosActivos(p).map((c) => c.id)).toEqual(['s']);
  });
});
