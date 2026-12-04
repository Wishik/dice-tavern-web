import { describe, expect, it } from 'vitest';
import { nuevoPersonaje } from '../personaje';
import { bonoArma } from '../rules';
import { compCubreArma, competenteConArma } from '../competencias';
import type { Item } from '../types';

const arma = (nombre: string, cat: string, props = ''): Item => ({ id: nombre, nombre, descripcion: '', precio: '', cantidad: 1, tipo: 'arma', detalles: { 'Daño': '1d8 cortante', 'Propiedades': props, 'Categoría': cat } });
const espadon = arma('Espadón', 'Arma marcial cuerpo a cuerpo', 'A dos manos, Pesada');
const daga = arma('Daga', 'Arma sencilla cuerpo a cuerpo', 'Ligera, Sutil, Arrojadiza');
const estoque = arma('Estoque', 'Arma marcial cuerpo a cuerpo', 'Sutil');
const arcoLargo = arma('Arco largo', 'Arma marcial a distancia', 'Munición, A dos manos');

describe('competencia con armas', () => {
  it('solo suma el bonificador por competencia si eres competente', () => {
    const p = nuevoPersonaje('x'); p.clase = 'Mago'; p.nivel = 1; p.caracteristicas.FUE = 10;
    expect(competenteConArma(p, daga)).toBe(true);
    expect(competenteConArma(p, espadon)).toBe(false);
    expect(bonoArma(p, espadon).ataque).toBe(0);
    expect(bonoArma(p, daga).ataque).toBe(2);
    p.clase = 'Guerrero';
    expect(bonoArma(p, espadon).ataque).toBe(2);
  });
  it('grupos con alcance y propiedades', () => {
    expect(compCubreArma('Armas marciales a distancia', arcoLargo)).toBe(true);
    expect(compCubreArma('Armas marciales a distancia', espadon)).toBe(false);
    expect(compCubreArma('Armas marciales cuerpo a cuerpo', espadon)).toBe(true);
    expect(compCubreArma('Armas marciales «ligeras» o «sutiles»', estoque)).toBe(true);
    expect(compCubreArma('Armas marciales «ligeras» o «sutiles»', espadon)).toBe(false);
    expect(compCubreArma('Todas las armas a distancia', arcoLargo)).toBe(true);
    expect(compCubreArma('Espadón', espadon)).toBe(true);
    expect(compCubreArma('Espadones', espadon)).toBe(true);
    expect(compCubreArma('Armas sencillas', espadon)).toBe(false);
    const hoja: Item = { ...arma('Hoja mariposa', 'Arma sencilla cuerpo a cuerpo', 'Ligera, Sutil'), detalles: { 'Tipo de arma': 'Daga', 'Categoría': 'Arma sencilla cuerpo a cuerpo', 'Propiedades': 'Ligera, Sutil' } };
    expect(compCubreArma('Daga', hoja)).toBe(true);
    expect(compCubreArma('Espada corta', hoja)).toBe(false);
  });
  it('un objeto equipado o una competencia a mano la dan; ocultarla la quita', () => {
    const p = nuevoPersonaje('x'); p.clase = 'Mago';
    p.compPropias = [{ id: 'a', tipo: 'armas', nombre: 'Espadón' }];
    expect(competenteConArma(p, espadon)).toBe(true);
    p.compPropias = [];
    p.equipo.anillo1 = { id: 'r', nombre: 'Anillo', descripcion: '', precio: '', cantidad: 1, tipo: 'anillo', bonos: [{ donde: 'comp:armas', valor: 0, texto: 'Armas marciales' }] };
    expect(competenteConArma(p, espadon)).toBe(true);
    p.equipo.anillo1 = null;
    p.compOcultas = ['armas:armas sencillas'];
    expect(competenteConArma(p, daga)).toBe(false);
  });
});
