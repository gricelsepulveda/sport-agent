/**
 * Tope diario de consultas para todo el sitio. Protege el saldo de la API, que es de pago por uso.
 * Solo guarda un número por día: nada de la persona ni de su consulta.
 */
import { getStore } from '@netlify/blobs';

export const LIMITE_POR_DEFECTO = 100;
const INTENTOS = 6;

export interface Almacen {
  getWithMetadata(clave: string, opciones: { type: 'json' }): Promise<{ data: unknown; etag?: string } | null>;
  setJSON(
    clave: string, valor: unknown, condicion: { onlyIfNew: true } | { onlyIfMatch: string },
  ): Promise<{ modified: boolean }>;
}

export const hoyEnChile = (ahora = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(ahora);

export function leerLimite(valor = process.env.LIMITE_DIARIO): number {
  const n = Number(valor);
  return valor?.trim() && Number.isInteger(n) && n >= 0 ? n : LIMITE_POR_DEFECTO;
}

/**
 * Descuenta una consulta. Devuelve false si ya se llegó al tope o si hubo demasiadas a la vez.
 * La escritura es condicional: dos consultas simultáneas no pueden ocupar el mismo cupo.
 */
export async function reservarCupo(
  almacen: Almacen = getStore({ name: 'cuota-diaria', consistency: 'strong' }) as unknown as Almacen,
  limite = leerLimite(), dia = hoyEnChile(),
): Promise<boolean> {
  for (let i = 0; i < INTENTOS; i++) {
    const actual = await almacen.getWithMetadata(dia, { type: 'json' });
    const usadas = actual ? Number(actual.data) : 0;
    if (!(usadas < limite)) return false;
    if (actual && !actual.etag) throw new Error('sin etag');
    const { modified } = await almacen.setJSON(
      dia, usadas + 1, actual ? { onlyIfMatch: actual.etag! } : { onlyIfNew: true });
    if (modified) return true;
    await new Promise((r) => setTimeout(r, 20 + Math.random() * 60 * (i + 1)));
  }
  return false;
}
