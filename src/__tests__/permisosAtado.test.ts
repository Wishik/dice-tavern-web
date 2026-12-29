import { describe, it, expect } from 'vitest';
import { nuevoPersonaje } from '../personaje';
import { aprobar, atadoSinValidar, esPensado, pedirPermiso, peticiones, rechazar, rechazos, validar } from '../permisosAtado';
import type { Item } from '../types';

const obj = (nombre: string, tamano: Item['tamano'], extra: Partial<Item> = {}): Item => ({ id: nombre, nombre, tipo: 'otro', tamano, cantidad: 1, ...extra } as Item);

describe('atado con permiso del máster', () => {
  it('pedir, permitir y rechazar', () => {
    const p = nuevoPersonaje('X');
    p.equipo.mochila = obj('Mochila de viaje', 'mediano', { tipo: 'mochila' });
    p.mochila = [obj('Daga', 'pequeno'), obj('Libro', 'pequeno')];
    expect(esPensado('antorchas', obj('Antorcha', 'pequeno'))).toBe(true);
    expect(esPensado('antorchas', p.mochila[0])).toBe(false);
    pedirPermiso(p, 'antorchas', p.mochila[0]);
    pedirPermiso(p, 'antorchas', p.mochila[0]);
    pedirPermiso(p, 'cuerda', p.mochila[1]);
    expect(peticiones(p)).toHaveLength(2);
    expect(aprobar(p, peticiones(p)[0].id)).toBeNull();
    expect(p.equipo.mochila.atado?.antorchas?.[0]).toMatchObject({ nombre: 'Daga', validadoMaster: true });
    expect(p.mochila.map((y) => y.nombre)).toEqual(['Libro']);
    rechazar(p, peticiones(p)[0].id);
    expect(peticiones(p)).toHaveLength(0);
    expect(rechazos(p)[0]).toMatch(/Libro/);
    expect(atadoSinValidar(p)).toHaveLength(0);
  });
  it('lo atado sin validar sale para el máster', () => {
    const p = nuevoPersonaje('X');
    p.equipo.mochila = { ...obj('Mochila de viaje', 'mediano', { tipo: 'mochila' }), atado: { cuerda: [obj('Libro', 'pequeno')], antorchas: [obj('Antorcha', 'pequeno')] } };
    expect(atadoSinValidar(p).map((x) => x.nombre)).toEqual(['Libro']);
    validar(p, 'Libro');
    expect(atadoSinValidar(p)).toHaveLength(0);
  });
});
