import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { ObjetoBase } from '../data';
import type { Item } from '../types';
import { dosisLibres, envasar, esLiquidoBase, motivoNoCabe, meterDentro, precioEnvasado, precioGranel, recipienteHabitual, trasvasar } from '../contenedores';
import { itemMoneda } from '../monedero';

const base: ObjetoBase[] = JSON.parse(readFileSync('public/data/objetos.json', 'utf8'));
const b = (n: string) => base.find((o) => o.nombre === n)!;
const it_ = (x: Partial<Item>): Item => ({ id: Math.random().toString(36), nombre: 'X', descripcion: '', precio: '', cantidad: 1, tipo: 'otro', ...x });

describe('líquidos', () => {
  it('precios envasados: poción en vial 30 po, aceite en frasco 1 pp, agua solo el recipiente', () => {
    const vial = b('Vial'), frasco = b('Frasco'), odre = b('Odre');
    expect(esLiquidoBase(b('Poción de curación menor'))).toBe(true);
    expect(recipienteHabitual(b('Poción de curación menor'), base)?.nombre).toBe('Vial');
    expect(precioEnvasado(b('Poción de curación menor'), vial, base)).toBe(3000);
    expect(precioEnvasado(b('Aceite'), frasco, base)).toBe(10);
    expect(precioEnvasado(b('Agua'), odre, base)).toBe(20);
    expect(precioGranel(b('Aceite'), 5, base)).toBe(8);
  });
  it('trasvasar: del odre al frasco hasta llenarlo; no se mezclan líquidos distintos', () => {
    const odre = envasar(b('Aguardiente'), b('Odre'));
    const frasco = envasar(b('Aceite'), b('Frasco')); frasco.liquido!.dosis = 0; delete frasco.liquido;
    expect(trasvasar(odre, frasco)).toBe(5);
    expect(odre.liquido!.dosis).toBe(15);
    expect(dosisLibres(frasco)).toBe(0);
    const otro = envasar(b('Aceite'), b('Frasco')); otro.liquido!.dosis = 1;
    expect(trasvasar(odre, otro)).toBe(0);
  });
});

describe('contenedores', () => {
  it('boca: en un vial solo diminutos; en la olla pequeños; un solo mediano en el cubo', () => {
    const vial = envasar(b('Agua'), b('Vial')); delete vial.liquido;
    expect(motivoNoCabe(vial, it_({ tamano: 'pequeno' }))).toMatch(/Boca estrecha/);
    const olla = envasar(b('Agua'), b('Olla de hierro')); delete olla.liquido;
    expect(motivoNoCabe(olla, it_({ tamano: 'pequeno' }))).toBeNull();
    expect(motivoNoCabe(olla, it_({ tamano: 'mediano' }))).toMatch(/olla/);
    const cubo = envasar(b('Agua'), b('Cubo')); delete cubo.liquido;
    meterDentro(cubo, it_({ tamano: 'mediano' }));
    expect(motivoNoCabe(cubo, it_({ tamano: 'mediano' }))).toMatch(/un solo/);
  });
  it('un objeto sumergido quita dosis: un cubo lleno no admite nada más', () => {
    const cubo = envasar(b('Agua'), b('Cubo'));
    expect(motivoNoCabe(cubo, it_({ tamano: 'pequeno' }))).toMatch(/dosis/);
  });
  it('bolsa: 100 monedas por hueco; en el Monedero solo riquezas', () => {
    const bolsa = it_({ nombre: 'Bolsa', tipo: 'contenedor', clase: 'flexible', capacidad: 1, tamano: 'pequeno' });
    expect(motivoNoCabe(bolsa, itemMoneda('PO', 100), true)).toBeNull();
    meterDentro(bolsa, itemMoneda('PO', 100));
    expect(motivoNoCabe(bolsa, itemMoneda('PP', 1), true)).toMatch(/No cabe/);
    expect(motivoNoCabe(it_({ tipo: 'contenedor', capacidad: 1 }), it_({ tamano: 'pequeno' }), true)).toMatch(/riquezas/);
  });
});

describe('equipo inicial', () => {
  it('el aceite y el ácido llegan envasados', async () => {
    const { nuevoPersonaje } = await import('../personaje');
    const { meterEquipoInicial } = await import('../equipoInicial');
    const p = nuevoPersonaje();
    meterEquipoInicial(p, 'Mochila, 2 frascos de aceite, Ácido', base);
    const todo = [...p.mochila, ...(p.suelo ?? [])];
    const aceite = todo.find((i) => i.liquido?.item.nombre === 'Aceite');
    expect(aceite?.nombre).toBe('Frasco');
    expect(aceite?.cantidad).toBe(2);
    expect(aceite?.liquido?.dosis).toBe(5);
    expect(todo.find((i) => i.liquido?.item.nombre === 'Ácido')?.nombre).toBe('Vial');
  });
});
