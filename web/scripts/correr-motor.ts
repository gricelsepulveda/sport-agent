/**
 * Corre el motor fuera del navegador e imprime el resultado completo en JSON.
 *   node scripts/correr-motor.ts --perfil perfil.json --celda <h3> --tiempos ../data/tiempos.json
 * Opcional: --datos <carpeta con talleres.json y recintos.json> (por defecto, data/).
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { ejecutar } from '../src/motor/ejecutar.ts';

const leer = (ruta: string) => JSON.parse(readFileSync(resolve(ruta), 'utf8'));

try {
  const { values } = parseArgs({
    options: {
      perfil: { type: 'string' }, celda: { type: 'string' },
      tiempos: { type: 'string' }, datos: { type: 'string' },
    },
  });
  if (!values.perfil || !values.celda || !values.tiempos) {
    throw new Error('Uso: --perfil archivo.json --celda <h3> --tiempos <ruta> [--datos <carpeta>]');
  }
  const datos = values.datos ??
    join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'data');
  const resultado = ejecutar(leer(values.perfil), values.celda, {
    talleres: leer(join(datos, 'talleres.json')),
    recintos: leer(join(datos, 'recintos.json')),
    tiempos: leer(values.tiempos),
  });
  process.stdout.write(`${JSON.stringify(resultado, null, 2)}\n`);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
