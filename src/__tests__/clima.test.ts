import { describe, expect, it } from 'vitest';
import { nuevoPersonaje } from '../personaje';
import { avisoClima, climaNormal, diasEntre, estacion, pedirTSClima, sumarDias, textoFecha } from '../clima';
import { pendientes, ponerEstado, resolverAviso } from '../comidaBebida';

const ropa = (n: string) => ({ id: 'r', nombre: n, subtipo: n } as never);
const pj = () => { const p = nuevoPersonaje('z'); p.nombre = 'Lyra'; p.estados = []; p.estadosDetalle = {}; p.agotamiento = 0; p.equipo.ropa = ropa('Ropa de clima templado'); return p; };

describe('clima (v1.5)', () => {
  it('CD 10/12, +1 por fallo; fallo da Agotamiento (calor) aparte', () => {
    const p = pj();
    expect(avisoClima(p, 'normal')).toBeNull();
    expect(avisoClima(p, 'calido')!.cd).toBe(12);
    expect(avisoClima(p, 'frioExtremo')!.cd).toBe(14);
    pedirTSClima(p, 'calido');
    resolverAviso(p, pendientes(p)[0].id, false);
    expect(p.agotamiento).toBe(1);
    expect(p.estadosDetalle!._agot.calor).toBe(1);
    expect(avisoClima(p, 'calido')!.cd).toBe(13);
    climaNormal(p, true);
    expect(p.agotamiento).toBe(0);
    expect(avisoClima(p, 'calido')!.cd).toBe(12);
  });
  it('ropa: cada paso de abrigo equivocado sube la CD 2 (Катя 29-dic)', () => {
    const p = pj();
    p.equipo.ropa = ropa('Ropa de clima frío');
    expect(avisoClima(p, 'frio')!.cd).toBe(10);
    expect(avisoClima(p, 'frioExtremo')!.cd).toBe(12);
    expect(avisoClima(p, 'calido')!.cd).toBe(14);
    p.equipo.ropa = ropa('Ropa de clima templado');
    expect(avisoClima(p, 'frioExtremo')!.cd).toBe(14);
    expect(avisoClima(p, 'normal')).toBeNull();
    p.equipo.ropa = ropa('Ropa de clima cálido');
    expect(avisoClima(p, 'frioExtremo')!.cd).toBe(16);
    expect(avisoClima(p, 'normal')).toMatchObject({ clima: 'frio', cd: 12 });
    p.equipo.ropa = null;
    expect(avisoClima(p, 'frioExtremo')!.cd).toBe(18);
    expect(avisoClima(p, 'calidoExtremo')!.cd).toBe(18);
    expect(avisoClima(p, 'normal')).toMatchObject({ clima: 'frio', cd: 14 });
  });
  it('Fuego enano: sin TS con Frío, ventaja con Frío extremo', () => {
    const p = pj(); ponerEstado(p, 'fuegoEnano', {});
    expect(avisoClima(p, 'frio')).toBeNull();
    expect(avisoClima(p, 'frioExtremo')!.texto).toContain('ventaja');
  });
});
describe('calendario', () => {
  it('suma días con meses normales y sin bisiestos', () => {
    const f = { semana: 0, dia: 28, mes: 1, anio: 1492, texto: 'del Valle' };
    const g = sumarDias(f, 1);
    expect(g).toMatchObject({ dia: 1, mes: 2, semana: 1 });
    expect(sumarDias({ semana: 6, dia: 31, mes: 11, anio: 1492 }, 1)).toMatchObject({ dia: 1, mes: 0, anio: 1493, semana: 0 });
    expect(diasEntre(f, sumarDias(f, 400))).toBe(400);
    expect(estacion(11)).toBe('invierno');
    expect(textoFecha(g)).toBe('martes, 1 de marzo del año 1492 del Valle');
  });
});
