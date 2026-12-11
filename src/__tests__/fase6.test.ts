import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { ObjetoBase } from '../data';
import { itemDeBase } from '../data';
import { nuevoPersonaje } from '../personaje';
import { meterEnMochila, ponerEnRanura } from '../rules';
import { envasar } from '../contenedores';
import { fabricables, costeMateriales } from '../fabricar';
import { accionesDe, aplicarUso, comprobarUso, duplicarDados, esUntar, estaRota, modPrueba, precioReparar, reparar, untarEn } from '../usar';

const base: ObjetoBase[] = JSON.parse(readFileSync('public/data/objetos.json', 'utf8'));
const ob = (n: string) => base.find((o) => o.nombre === n)!;
const b = (n: string) => itemDeBase(ob(n), Math.random().toString(36).slice(2));
const pj = () => { const p = nuevoPersonaje(); p.caracteristicas.FUE = 14; ponerEnRanura(p, 'mochila', b('Mochila de viaje')); return p; };

describe('herramientas', () => {
  it('acciones con sus pruebas; cada uso gasta 1; a 0 se rompe y se repara por el 75 %', () => {
    const p = pj();
    const t = b('Herramientas de carpintero'); meterEnMochila(p, t);
    const acc = accionesDe(t);
    expect(acc.map((a) => a.nombre)).toEqual(['Forzar una puerta o un recipiente', 'Sellar una puerta o un recipiente']);
    expect(acc[0].pruebas).toEqual(['Atletismo']);
    expect(modPrueba(p, 'Atletismo')).toBe(2 + 2);
    for (let i = 0; i < 20; i++) aplicarUso(p, t.id, acc[0]);
    const y = p.mochila.find((x) => x.id === t.id)!;
    expect(estaRota(y)).toBe(true);
    expect(comprobarUso(p, y, acc[0])).toMatch(/rota/);
    expect(precioReparar(y)).toBe(750);
    reparar(p, t.id);
    expect(comprobarUso(p, y, acc[0])).toBeNull();
  });
});
describe('fabricar', () => {
  it('herborista fabrica pociones; herrero, armas c/c salvo las de madera; materiales a mitad de precio', () => {
    const herb = fabricables(b('Útiles de herborista'), base).map((o) => o.nombre);
    expect(herb).toContain('Poción de curación mayor');
    const herr = fabricables(b('Herramientas de herrero'), base).map((o) => o.nombre);
    expect(herr).toContain('Espada larga');
    expect(herr).not.toContain('Garrote');
    expect(herr).toContain('Cota de malla');
    expect(costeMateriales(ob('Poción de curación menor'))).toBe(1500);
    expect(costeMateriales(ob('Poción de curación menor'), 100)).toBe(1400);
  });
});
describe('ataques', () => {
  it('crítico dobla los dados', () => expect(duplicarDados('1d8+3+1d6')).toBe('2d8+3+2d6'));
  it('veneno untado en un arma', () => {
    const p = pj();
    const espada = b('Espada larga'); ponerEnRanura(p, 'manoHabil', espada);
    const v = envasar(ob('Veneno básico'), ob('Vial')); meterEnMochila(p, v);
    const a = accionesDe(v)[0];
    expect(esUntar(a)).toBe(true);
    untarEn(p, espada.id, a, 'Veneno básico');
    expect(p.equipo.manoHabil?.untado).toEqual({ nombre: 'Veneno básico', dano: '1d4', tipo: 'Veneno' });
  });
});

describe('venenos (v1.1)', () => {
  const venenos = base.filter((o) => o.subtipo === 'Veneno');
  it('33 venenos con Peligro; los Útiles de envenenador los fabrican todos', () => {
    expect(venenos.length).toBe(33);
    expect(venenos.every((o) => /^(Leve|Moderado|Grave|Letal)/.test(o.detalles?.['Peligro'] ?? ''))).toBe(true);
    expect(fabricables(b('Útiles de envenenador'), base).length).toBe(33);
  });
  it('de herida: en el primer impacto, TS con su CD; el inhalado se lanza y rompe el vial', () => {
    const p = pj();
    const espada = b('Espada larga'); ponerEnRanura(p, 'manoHabil', espada);
    const v = envasar(ob('Veneno de serpiente'), ob('Vial'));
    const a = accionesDe(v)[0];
    expect(esUntar(a)).toBe(true);
    untarEn(p, espada.id, a, 'Veneno de serpiente');
    expect(p.equipo.manoHabil?.untado).toMatchObject({ unaVez: true, cd: 13, dano: '6d6' });
    const m = envasar(ob('Malicia'), ob('Vial')); meterEnMochila(p, m);
    const l = accionesDe(m)[0];
    expect(l.lanzar).toBe(true);
    aplicarUso(p, m.id, l);
    expect(p.mochila.some((y) => y.id === m.id)).toBe(false);
  });
});
