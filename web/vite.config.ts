import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const RAIZ = resolve(import.meta.dirname, '..');
/** DATOS_DIR permite probar con los fixtures; por defecto usa data/. */
const DATOS = resolve(process.env.DATOS_DIR ?? join(RAIZ, 'data'));
const ARCHIVOS = ['talleres.json', 'recintos.json', 'celdas.json', 'calles.json', 'tiempos.json', 'metadata.json'];

/** Publica los JSON de data/ en /data/ sin copiarlos dentro de web/. */
function datosEstaticos(): Plugin {
  return {
    name: 'datos-estaticos',
    configureServer(server) {
      server.middlewares.use('/data', (req, res, next) => {
        const nombre = (req.url ?? '').slice(1).split('?')[0]!;
        const ruta = join(DATOS, nombre);
        if (!ARCHIVOS.includes(nombre) || !existsSync(ruta)) return next();
        res.setHeader('content-type', 'application/json; charset=utf-8');
        res.end(readFileSync(ruta));
      });
    },
    generateBundle() {
      for (const nombre of ARCHIVOS) {
        const ruta = join(DATOS, nombre);
        if (existsSync(ruta)) {
          const contenido = JSON.stringify(JSON.parse(readFileSync(ruta, 'utf8')));
          this.emitFile({ type: 'asset', fileName: `data/${nombre}`, source: contenido });
        } else if (process.env.NETLIFY) {
          this.error(`Falta ${ruta}: no se puede publicar sin datos.`);
        } else {
          this.warn(`Falta ${ruta}: la página avisará que no hay datos.`);
        }
      }
    },
  };
}

/** `vite preview` usa la misma CSP que se publica en Netlify. */
function cspDeNetlify(): string {
  const toml = readFileSync(join(RAIZ, 'netlify.toml'), 'utf8');
  return /Content-Security-Policy = "([^"]+)"/.exec(toml)?.[1] ?? '';
}

export default defineConfig({
  plugins: [datosEstaticos()],
  build: { target: 'es2022', assetsInlineLimit: 0 },
  preview: { headers: { 'Content-Security-Policy': cspDeNetlify() } },
  test: { include: ['tests/**/*.test.ts'] },
});
