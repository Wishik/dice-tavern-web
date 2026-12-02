import { describe, it, expect } from 'vitest';
import { nuevoPersonaje } from '../personaje';
import { meterEnMochila } from '../rules';
import { itemMunicion, meterMunicionCinturon, municionDentro, rellenar, vaciar } from '../municion';
import { partesDanoObjetos } from '../bonosObjetos';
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
  it('al añadir se apila solo: 18+10 con máximo 20 → 20 y 8; 1+10 flechas → 11', () => {
    const p = nuevoPersonaje('x'); p.mochila = [{ ...itemMunicion('Flechas', 18), maxPorEspacio: 20 }];
    meterEnMochila(p, { ...itemMunicion('Flechas', 10), maxPorEspacio: 20 });
    expect(p.mochila.map((i) => i.cantidad)).toEqual([20, 8]);
    const q = nuevoPersonaje('x'); q.mochila = [itemMunicion('Flechas', 1)];
    meterEnMochila(q, itemMunicion('Flechas', 10));
    expect(q.mochila.map((i) => i.cantidad)).toEqual([11]);
  });
  it('las flechas +1 dentro de la aljaba guardan sus mejoras', () => {
    const p = nuevoPersonaje('x'); p.mochila = [{ ...itemMunicion('Flechas +1', 5), bonos: [{ donde: 'dano', valor: 0, dado: '1d4', tipo: 'Fuego' }] }];
    p.equipo.carcaj = aljaba('a');
    rellenar(p, 'a', p.mochila[0].id);
    expect(p.equipo.carcaj!.municion).toBe(5);
    expect(municionDentro(p.equipo.carcaj)?.bonos?.[0].tipo).toBe('Fuego');
    expect(partesDanoObjetos(p, [municionDentro(p.equipo.carcaj)])).toEqual([{ formula: '1d4', tipo: 'Fuego' }]);
  });
});
