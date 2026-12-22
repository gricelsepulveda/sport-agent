import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  aCelda, buscarEnCalles, normalizarCalle, partirDireccion, ubicarPorDireccion, urlNominatim, type Calles,
} from '../src/ubicacion.ts';
import { urlSegura } from '../src/ui/dom.ts';
import { fecha, horario } from '../src/ui/formato.ts';
import { aSaaty, unirTramos } from '../src/ui/formulario.ts';
import { partirTexto } from '../src/ui/resultados.ts';
import celdas from './fixtures/celdas.json';

const calles = JSON.parse(readFileSync(new URL('../../data/calles.json', import.meta.url), 'utf8')) as Calles;
const sinCalles = async (): Promise<Calles> => ({});
const conCalles = async () => calles;
const simular = (lugares: unknown[]) => {
  const falso = vi.fn(async (_: string | URL | Request) => Response.json(lugares));
  vi.stubGlobal('fetch', falso);
  return falso;
};
const BARRIO = { lat: '-33.4725', lon: '-70.6043', category: 'place', display_name: 'Barrio Plaza Zañartu, Ñuñoa, Chile', address: {} };
const VIA = { lat: '-33.4545', lon: '-70.5935', category: 'highway', display_name: 'Calle Uno, Ñuñoa, Chile', address: { road: 'Calle Uno' } };

describe('ubicación', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('separa calle y número', () => {
    expect(partirDireccion('Zanartu 980')).toEqual({ calle: 'Zanartu', numero: 980 });
    expect(partirDireccion('Av. Grecia #4369, Ñuñoa')).toEqual({ calle: 'Av. Grecia', numero: 4369 });
    expect(partirDireccion('19 de Abril 3500 depto 42')).toEqual({ calle: '19 de Abril', numero: 3500 });
    expect(partirDireccion('19 de Abril')).toEqual({ calle: '19 de Abril', numero: null });
    expect(partirDireccion('Irarrázaval N° 3000')).toEqual({ calle: 'Irarrázaval', numero: 3000 });
  });

  it('ignora tildes, eñes, mayúsculas y el tipo de vía', () => {
    for (const c of ['Zanartu', 'ZAÑARTU', 'Av. Zañartu', 'avda zanartu']) expect(normalizarCalle(c).clave).toBe('zanartu');
  });

  it('ubica «Zanartu 980» en la calle y no en el barrio, sin consultar a Nominatim', async () => {
    const falso = simular([BARRIO]);
    const u = await ubicarPorDireccion('Zanartu 980', celdas.celdas, conCalles);
    expect(falso).not.toHaveBeenCalled();
    expect(u).toEqual(await ubicarPorDireccion('Avenida Zañartu 980', celdas.celdas, conCalles));
    // Entre Vicuña Mackenna y el 1287, a la altura del 980 de las calles paralelas.
    expect(u.celda).toBe(aCelda(-33.4733, -70.6222));
    expect(u.celda).not.toBe(aCelda(-33.4725, -70.6043));
    expect(u.detalle).toContain('Avenida Zañartu');
    expect(u.detalle).not.toMatch(/agrega el número|H3|89b2/);
  });

  it('encuentra números exactos y estima los intermedios', () => {
    expect(buscarEnCalles('Irarrazaval 3000', calles)!.detalle).toBe('Encontramos: Avenida Irarrázaval 3000.');
    expect(buscarEnCalles('Av Grecia 4369', calles)!.detalle).toBe('Encontramos: Avenida Grecia 4369.');
    const dos: Calles = { 'Calle Uno': [[100, -33.45, -70.6], [200, -33.45, -70.598]] };
    const u = buscarEnCalles('calle uno 150', dos)!;
    expect(u.celda).toBe(aCelda(-33.45, -70.599));
    expect(u.detalle).toContain('según la numeración');
    expect(buscarEnCalles('calle uno 2000', dos)).toBeNull();
  });

  it('prolonga la numeración hasta el extremo de la calle, sin darlo por exacto', () => {
    const c: Calles = { 'Calle Uno': [[100, -33.45, -70.6, 1], [200, -33.45, -70.599], [300, -33.45, -70.598]] };
    expect(buscarEnCalles('Calle Uno 150', c)!.celda).toBe(aCelda(-33.45, -70.5995));
    expect(buscarEnCalles('Calle Uno 100', c)!.detalle).toContain('El mapa no trae el número 100');
    expect(buscarEnCalles('Calle Uno 90', c)!.detalle).toContain('Calle Uno 200');
    expect(buscarEnCalles('Calle Uno 300', c)!.detalle).toBe('Encontramos: Calle Uno 300.');
  });

  it('si la calle no está en el índice, consulta Nominatim una vez y prefiere la calle al barrio', async () => {
    const falso = simular([BARRIO, VIA]);
    const u = await ubicarPorDireccion('Calle Uno 980', celdas.celdas, sinCalles);
    expect(falso).toHaveBeenCalledTimes(1);
    const url = new URL(String(falso.mock.calls[0]![0]));
    expect(url.host).toBe('nominatim.openstreetmap.org');
    expect(url.searchParams.get('bounded')).toBe('1');
    expect(u.celda).toBe(aCelda(-33.4545, -70.5935));
    expect(JSON.stringify(u)).not.toContain('-33.45');
    expect(u.detalle).toContain('No encontramos el número 980');
    expect(u.detalle).not.toContain('agrega el número');
  });

  it('sin número, pide agregarlo', async () => {
    simular([VIA]);
    expect((await ubicarPorDireccion('Calle Uno', celdas.celdas, conCalles)).detalle).toContain('agrega el número');
  });

  it('con número escrito no acepta un barrio como respuesta', async () => {
    simular([BARRIO]);
    await expect(ubicarPorDireccion('Inexistente 123', celdas.celdas, conCalles)).rejects.toThrow('No encontramos');
  });

  it('si falla la descarga del índice, usa Nominatim', async () => {
    simular([{ ...VIA, address: { road: 'Calle Uno', house_number: '980' } }]);
    const u = await ubicarPorDireccion('Calle Uno 980', celdas.celdas, async () => { throw new Error(); });
    expect(u.detalle).toBe('Encontramos: Calle Uno 980.');
  });

  it('ordena el rectángulo como oeste, norte, este, sur', () => {
    const [o, n, e, s] = new URL(urlNominatim('x', celdas.celdas)).searchParams.get('viewbox')!.split(',').map(Number);
    expect(o!).toBeLessThan(e!);
    expect(n!).toBeGreaterThan(s!);
  });

  it('avisa si no encuentra la dirección o el servicio falla', async () => {
    vi.stubGlobal('fetch', async () => Response.json([]));
    await expect(ubicarPorDireccion('x', celdas.celdas, sinCalles)).rejects.toThrow('No encontramos');
    vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
    await expect(ubicarPorDireccion('x', celdas.celdas, sinCalles)).rejects.toThrow('no respondió');
    vi.unstubAllGlobals();
  });
});

describe('interfaz', () => {
  it('convierte el control a la escala de Saaty', () => {
    expect([-8, -1, 0, 1, 8].map(aSaaty)).toEqual([9, 2, 1, 1 / 2, 1 / 9]);
  });

  it('une tramos contiguos del mismo día y conserva los inválidos para avisar', () => {
    const t = (inicio: string, fin: string, dia = 'lunes') => ({ dia, inicio, fin });
    expect(unirTramos([t('19:00', '21:00'), t('18:00', '19:00'), t('18:00', '19:00', 'martes')]))
      .toEqual([t('18:00', '21:00'), t('18:00', '19:00', 'martes')]);
    expect(unirTramos([t('20:00', '18:00')])).toEqual([t('20:00', '18:00')]);
  });

  it('solo enlaza a https', () => {
    expect(urlSegura('javascript:alert(1)')).toBeNull();
    expect(urlSegura('http://x.cl')).toBeNull();
    expect(urlSegura('https://talleres.nunoadeportes.cl/')).toBe('https://talleres.nunoadeportes.cl/');
  });

  it('parte el texto del modelo sin interpretar HTML', () => {
    expect(partirTexto('Va **Yoga**\n\n- <img src=x>')).toEqual([
      { tipo: 'p', partes: [{ negrita: false, texto: 'Va ' }, { negrita: true, texto: 'Yoga' }] },
      { tipo: 'li', partes: [{ negrita: false, texto: '<img src=x>' }] },
    ]);
  });

  it('da formato a horarios y fechas', () => {
    const h = { inicio: '19:00', fin: '20:00' };
    expect(horario([{ dia: 'lunes', ...h }, { dia: 'miércoles', ...h }])).toBe('lunes y miércoles, 19:00–20:00');
    expect(fecha('2027-01-02')).toMatch(/^2/);
  });

  it('nunca usa innerHTML', () => {
    for (const f of ['main', 'ui/dom', 'ui/etapas', 'ui/formulario', 'ui/mapa', 'ui/resultados']) {
      expect(readFileSync(new URL(`../src/${f}.ts`, import.meta.url), 'utf8')).not.toMatch(/innerHTML|insertAdjacentHTML/);
    }
  });
});
