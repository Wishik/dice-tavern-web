import { describe, expect, it } from 'vitest';
import { nuevoPersonaje } from '../personaje';
import { calcularClima, diasEntre, estacion, pedirTSClima, sumarDias, textoFecha } from '../clima';
import { noTiraAviso, pendientes, ponerEstado, resolverAviso } from '../comidaBebida';

const ropa = (n: string) => ({ id: 'r', nombre: n, subtipo: n } as never);
const pj = () => { const p = nuevoPersonaje('z'); p.nombre = 'Lyra'; p.estados = []; p.estadosDetalle = {}; p.agotamiento = 0; p.equipo.ropa = ropa('Ropa de clima templado'); return p; };

describe('clima (Катя 30-dic)', () => {
  const ts = (p: ReturnType<typeof pj>, n: number) => { p.estadosDetalle = { ...p.estadosDetalle, _clima: { contador: 0, nota: 'frio', pg: n } }; };
  it('ejemplos del documento', () => {
    const p = pj(); p.equipo.ropa = ropa('Ropa de clima frío');
    ts(p, 2);
    expect(calcularClima(p, 'frio', 'largo')).toMatchObject({ valor: 0, cd: 10, modo: 'ventaja' });
    ts(p, 0);
    expect(calcularClima(p, 'frio', 'largo')).toMatchObject({ cd: 14, modo: 'ventaja' });
    ponerEstado(p, 'fuegoEnano', {});
    expect(calcularClima(p, 'frioExtremo', 'corto')).toMatchObject({ valor: 0, cd: 10, modo: 'ventaja' });
    p.estados = []; ts(p, 2);
    expect(calcularClima(p, 'normal', 'largo', { manta: true, tienda: { clima: 'frio', calidad: 'corriente' } })).toMatchObject({ valor: 5, cd: 15, modo: 'desventaja' });
    expect(calcularClima(p, 'calido', 'corto')).toMatchObject({ valor: 4, cd: 14, modo: 'desventaja' });
    p.equipo.ropa = null;
    expect(calcularClima(p, 'frio', 'corto')).toMatchObject({ valor: -6, cd: 16, modo: 'desventaja' });
    expect(calcularClima(p, 'calido', 'corto')).toMatchObject({ valor: 4, cd: 14, modo: 'desventaja' });
    expect(calcularClima(p, 'normal', 'corto')).toMatchObject({ valor: -2, cd: 12 });
    ts(p, 0);
    expect(calcularClima(p, 'frioExtremo', 'largo')!.cd).toBe(20);
    p.equipo.ropa = ropa('Ropa de clima cálido'); ts(p, 2);
    expect(calcularClima(p, 'frio', 'corto')).toMatchObject({ valor: -3, cd: 13, modo: 'desventaja' });
  });
  it('Normal: sin TS cerca de 0; entorno solo acerca; refugio completo no tira', () => {
    const p = pj();
    expect(calcularClima(p, 'normal', 'corto')).toBeNull();
    expect(calcularClima(p, 'normal', 'corto', {}, { hoguera: true })).toBeNull();
    expect(calcularClima(p, 'frio', 'corto', {}, { hoguera: true })).toMatchObject({ valor: 0 });
    expect(calcularClima(p, 'frio', 'corto', {}, { hoguera: true, sombra: true })).toMatchObject({ valor: 0 });
    expect(calcularClima(p, 'frio', 'corto', {}, { refugio: 'completo' })).toMatchObject({ tira: false });
    expect(calcularClima(p, 'frio', 'largo', { tienda: { clima: 'frio', calidad: 'obra' } })).toMatchObject({ tira: false });
  });
  it('superada sube la CD; fallada da Agotamiento sin subirla; No tira reinicia y quita niveles', () => {
    const p = pj(); ts(p, 2);
    pedirTSClima(p, 'calido', 'corto');
    expect(pendientes(p)[0].cd).toBe(12);
    resolverAviso(p, pendientes(p)[0].id, true);
    pedirTSClima(p, 'calido', 'corto');
    expect(pendientes(p)[0].cd).toBe(13);
    resolverAviso(p, pendientes(p)[0].id, false);
    expect(p.agotamiento).toBe(1);
    pedirTSClima(p, 'calidoExtremo', 'corto');
    expect(pendientes(p)[0].cd).toBe(15);
    noTiraAviso(p, pendientes(p)[0].id);
    expect(p.agotamiento).toBe(1);
    pedirTSClima(p, 'calido', 'corto', {}, { refugio: 'completo' });
    expect(pendientes(p)[0].noTira).toBe('refugio completo');
    noTiraAviso(p, pendientes(p)[0].id, { calor: true });
    expect(p.agotamiento).toBe(0);
    expect(calcularClima(p, 'calido', 'corto')!.cd).toBe(12);
    // Cambiar de calor a frío reinicia el acumulado.
    p.estadosDetalle!._clima = { contador: 3, nota: 'calor', pg: 2 };
    expect(calcularClima(p, 'frio', 'corto')!.cd).toBe(12);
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
