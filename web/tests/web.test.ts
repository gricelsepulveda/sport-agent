import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { aCelda, ubicarPorDireccion, urlNominatim } from '../src/ubicacion.ts';
import { urlSegura } from '../src/ui/dom.ts';
import { fecha, horario } from '../src/ui/formato.ts';
import { aSaaty, unirTramos } from '../src/ui/formulario.ts';
import { partirTexto } from '../src/ui/resultados.ts';
import celdas from './fixtures/celdas.json';

describe('ubicación', () => {
  it('consulta Nominatim una vez, acotada a la zona con cobertura', async () => {
    const falso = vi.fn(async (_: string | URL | Request) =>
      Response.json([{ lat: '-33.4545', lon: '-70.5935', place_rank: 26, display_name: 'Calle Uno, Ñuñoa, Chile' }]));
    vi.stubGlobal('fetch', falso);
    const u = await ubicarPorDireccion('Calle Uno', celdas.celdas);
    vi.unstubAllGlobals();
    expect(falso).toHaveBeenCalledTimes(1);
    const url = new URL(String(falso.mock.calls[0]![0]));
    expect(url.host).toBe('nominatim.openstreetmap.org');
    expect(url.searchParams.get('bounded')).toBe('1');
    expect(u.celda).toBe(aCelda(-33.4545, -70.5935));
    expect(JSON.stringify(u)).not.toContain('-33.45');
    expect(u.detalle).toContain('aproximado');
  });

  it('ordena el rectángulo como oeste, norte, este, sur', () => {
    const [o, n, e, s] = new URL(urlNominatim('x', celdas.celdas)).searchParams.get('viewbox')!.split(',').map(Number);
    expect(o!).toBeLessThan(e!);
    expect(n!).toBeGreaterThan(s!);
  });

  it('avisa si no encuentra la dirección o el servicio falla', async () => {
    vi.stubGlobal('fetch', async () => Response.json([]));
    await expect(ubicarPorDireccion('x', celdas.celdas)).rejects.toThrow('No encontramos');
    vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
    await expect(ubicarPorDireccion('x', celdas.celdas)).rejects.toThrow('no respondió');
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
