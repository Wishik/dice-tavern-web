import { describe, it, expect } from 'vitest';
import { nuevoPersonaje } from '../personaje';
import { meterEnMochila } from '../rules';
import { itemMunicion, meterMunicionCinturon, vaciar } from '../municion';
import type { Item } from '../types';

const aljaba = (id: string, municion = 0): Item => ({ id, nombre: 'Aljaba', descripcion: '', precio: '', cantidad: 1, tipo: 'contenedorMunicion', municion, municionDe: municion ? 'Flechas' : undefined });

describe('munición', () => {
  it('una aljaba guardada en la mochila recoge las flechas sueltas', () => {
    const p = nuevoPersonaje('x'); p.mochila = [itemMunicion('Flechas', 25), itemMunicion('Virotes', 5)];
    meterEnMochila(p, aljaba('a'));
    expect(p.mochila.map((i) => `${i.nombre}:${i.cantidad}/${i.municion ?? ''}`)).toEqual(['Flechas:5/', 'Virotes:5/', 'Aljaba:1/20']);
  });
  it('vaciar a la mochila no vuelve a la misma aljaba', () => {
    const p = nuevoPersonaje('x'); p.mochila = [aljaba('a', 20)];
    const y = vaciar(p, 'a', 10)!; meterEnMochila(p, y, 'a');
    expect(p.mochila.map((i) => `${i.nombre}:${i.cantidad}/${i.municion ?? ''}`)).toEqual(['Aljaba:1/10', 'Flechas:10/']);
  });
  it('en el cinturón la munición suelta va de una en una', () => {
    const p = nuevoPersonaje('x'); p.cinturon.items = [aljaba('a', 18)];
    meterMunicionCinturon(p, itemMunicion('Flechas', 4));
    expect(p.cinturon.items.map((i) => `${i.nombre}:${i.cantidad}/${i.municion ?? ''}`)).toEqual(['Aljaba:1/20', 'Flechas:1/', 'Flechas:1/']);
  });
});
