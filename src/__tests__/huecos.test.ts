import { describe, expect, it } from 'vitest';
import { calcularCarga, huecosCinturon, huecosFue, huecosSuelto, cabeTamanoCinturon, limitesNiveles } from '../huecos';
import { calcularCA, estadoCarga, avisosTirada, ponerEnRanura } from '../rules';
import { nuevoPersonaje } from '../personaje';
import type { Item } from '../types';

const it_ = (x: Partial<Item>): Item => ({ id: Math.random().toString(36), nombre: 'X', descripcion: '', precio: '', cantidad: 1, tipo: 'otro', ...x });
const mochila = (subtipo: string, huecos: number, calidad = 'tosca') => it_({ nombre: subtipo, subtipo, tipo: 'mochila', huecos, calidad });
const llenar = (n: number) => Array.from({ length: n }, (_, i) => it_({ nombre: `M${i}`, tamano: 'mediano' }));

describe('huecos por tamaño y apilado', () => {
  it('tamaños: diminuto 50 por hueco, pequeño 2, mediano 1, grande 2, enorme 3, gargantuesco su Ocupa', () => {
    expect(huecosSuelto(it_({ tamano: 'diminuto', cantidad: 51 }))).toBe(2);
    expect(huecosSuelto(it_({ tamano: 'pequeno', cantidad: 5 }))).toBe(3); // 5 dagas sueltas = 3 huecos
    expect(huecosSuelto(it_({ tamano: 'grande' }))).toBe(2);
    expect(huecosSuelto(it_({ tamano: 'enorme' }))).toBe(3);
    expect(huecosSuelto(it_({ tamano: 'gargantuesco', ocupa: 6 }))).toBe(6);
    expect(huecosSuelto(it_({ tipo: 'municion', tamano: 'pequeno', cantidad: 60 }))).toBe(2);
  });
  it('contenedores: rígido capacidad + 1, de munición 1, envase propio solo las piezas', () => {
    expect(huecosSuelto(it_({ tipo: 'contenedor', clase: 'rigido', capacidad: 2 }))).toBe(3);
    expect(huecosSuelto(it_({ tipo: 'contenedorMunicion' }))).toBe(1);
    expect(huecosSuelto(it_({ tamano: 'diminuto', cantidad: 20, envase: 'su bolsa' }))).toBe(1);
    expect(huecosSuelto(it_({ tamano: 'pequeno', cantidad: 10, envase: 'saco' }))).toBe(2);
  });
  it('cinturón: nada se apila, grandes 2, armas de cualquier tamaño, resto hasta Grande', () => {
    expect(huecosCinturon(it_({ tamano: 'diminuto', cantidad: 3 }))).toBe(3);
    expect(huecosCinturon(it_({ tamano: 'grande' }))).toBe(2);
    expect(cabeTamanoCinturon(it_({ tamano: 'enorme' }))).toBe(false);
    expect(cabeTamanoCinturon(it_({ tamano: 'enorme', tipo: 'arma' }))).toBe(true);
  });
});

describe('mochilas, huecos de FUE y niveles', () => {
  it('huecos de FUE: el mínimo entre la calidad y la FUE', () => {
    expect(huecosFue('tosca', 20)).toBe(1);
    expect(huecosFue('buena', 16)).toBe(3);
    expect(huecosFue('obra', 13)).toBe(1);
    expect(huecosFue('excelente', 11)).toBe(0);
  });
  it('ejemplo del PDF: FUE 16, buena. Morral 10 sin penalización; viaje 16 → 1-8 ligero, 9-15 −5, 16 −10', () => {
    const morral = calcularCarga(mochila('Morral', 7, 'buena'), llenar(10), 16);
    expect(morral.capacidad).toBe(10); expect(morral.velocidad).toBe(0);
    expect(limitesNiveles(3, false).slice(0, 3)).toEqual([8, 15, 21]);
    expect(calcularCarga(mochila('Mochila de viaje', 13, 'buena'), llenar(8), 16).velocidad).toBe(0);
    expect(calcularCarga(mochila('Mochila de viaje', 13, 'buena'), llenar(9), 16).velocidad).toBe(-5);
    expect(calcularCarga(mochila('Mochila de viaje', 13, 'buena'), llenar(15), 16).velocidad).toBe(-5);
    expect(calcularCarga(mochila('Mochila de viaje', 13, 'buena'), llenar(16), 16).velocidad).toBe(-10);
  });
  it('rasgos que bajan niveles: explorador (velocidad) y armazón (todo, si cumple la FUE)', () => {
    const exp = calcularCarga(mochila('Mochila de explorador', 18), llenar(15), 10); // Muy cargado
    expect(exp.nivel).toBe(2); expect(exp.velocidad).toBe(-5); expect(exp.desDesventaja).toBe(true);
    expect(exp.sigilo[0]).toBe('Mochila de explorador');
    const expBuena = calcularCarga(mochila('Mochila de explorador', 18, 'buena'), [], 10);
    expect(expBuena.sigilo).toEqual([]);
    const arm = calcularCarga(mochila('Armazón de porteador', 25), llenar(20), 15); // Sobrecargado
    expect(arm.nivelEfectos).toBe(2); expect(arm.sinCorrer).toBe(false); expect(arm.acrobacias.length).toBe(1);
    const armDebil = calcularCarga(mochila('Armazón de porteador', 25), llenar(20), 14);
    expect(armDebil.nivelEfectos).toBe(3);
  });
  it('contrabandista: sin desventaja en Sigilo por Cargado', () => {
    expect(calcularCarga(mochila('Mochila de contrabandista', 10), llenar(9), 10).sigilo).toEqual([]);
    expect(calcularCarga(mochila('Mochila de viaje', 13), llenar(9), 10).sigilo.length).toBe(2);
  });
});

describe('en la hoja', () => {
  it('sin mochila no hay huecos; al quitarla, el contenido va con ella', () => {
    const p = nuevoPersonaje();
    expect(estadoCarga(p).capacidad).toBe(0);
    ponerEnRanura(p, 'mochila', mochila('Mochila de viaje', 13));
    p.mochila = llenar(3);
    const m = ponerEnRanura(p, 'mochila', null)!;
    expect(p.mochila).toHaveLength(0);
    expect(m.contenido).toHaveLength(3);
    expect(huecosSuelto(m)).toBe(4);
    ponerEnRanura(p, 'mochila', m);
    expect(p.mochila).toHaveLength(3);
    expect(m.contenido).toBeUndefined();
  });
  it('Sobrecargado: máximo +2 de DES a la CA; Aplastado: sin DES', () => {
    const p = nuevoPersonaje(); p.caracteristicas.DES = 18;
    ponerEnRanura(p, 'mochila', mochila('Armazón de porteador', 25));
    p.mochila = llenar(20);
    expect(calcularCA(p).total).toBe(12);
    p.mochila = llenar(24);
    expect(calcularCA(p).total).toBe(10);
    expect(avisosTirada(p, 'prueba', 'FUE').join(' ')).toMatch(/Aplastado/);
  });
});
