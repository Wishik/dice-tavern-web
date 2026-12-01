import { describe, expect, it } from 'vitest';
import { aplicaFiltro, numConj } from '../bonos';
import { tiposDanoConjuro } from '../potenciadores';
import type { Personaje } from '../types';

const info = { tipos: ['Fuego', 'Daño'], escuela: 'evocación', clase: 'Brujo' };
describe('bonus de conjuros con «Se aplica a»', () => {
  it('sin filtro vale para todos; con filtro, solo si cumple', () => {
    expect(aplicaFiltro(undefined, info)).toBe(true);
    expect(aplicaFiltro({ tipos: ['Fuego'] }, info)).toBe(true);
    expect(aplicaFiltro({ tipos: ['Frío', 'Fuego'] }, info)).toBe(true);
    expect(aplicaFiltro({ tipos: ['Frío'] }, info)).toBe(false);
    expect(aplicaFiltro({ tipos: ['Fuego'], clases: ['Brujo'], escuelas: ['Evocación'] }, info)).toBe(true);
    expect(aplicaFiltro({ tipos: ['Fuego'], clases: ['Mago'] }, info)).toBe(false);
    expect(aplicaFiltro({ escuelas: ['Ilusionismo'] }, info)).toBe(false);
    expect(aplicaFiltro({ tipos: ['Fuego'] }, undefined)).toBe(false);
  });
  it('suma solo los que aplican', () => {
    const p = { bonosExtra: [
      { id: 'a', donde: 'conj:dano', valor: 2, origen: 'x' },
      { id: 'b', donde: 'conj:dano', valor: 3, origen: 'y', filtro: { tipos: ['Fuego'] } },
      { id: 'c', donde: 'conj:dano', valor: 5, origen: 'z', filtro: { clases: ['Mago'] } },
    ] } as unknown as Personaje;
    expect(numConj(p, 'conj:dano')).toBe(2);
    expect(numConj(p, 'conj:dano', info)).toBe(5);
  });
  it('lee todos los tipos de daño del texto', () => {
    expect(tiposDanoConjuro('sufre 2d6 de daño de fuego y 2d6 de daño radiante')).toEqual(['Fuego', 'Radiante']);
  });
});
