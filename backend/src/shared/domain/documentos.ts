/** Reglas de documentos argentinos (CUIL) compartidas por el alta y la importación. */

const PESOS_CUIL = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

/** Deja solo los dígitos: "20-12345678-3" → "20123456783". */
export function soloDigitos(valor: string): string {
  return valor.replace(/\D/g, '');
}

/** Verifica el dígito verificador del CUIL/CUIT (módulo 11). */
export function cuilValido(valor: string): boolean {
  const d = soloDigitos(valor);
  if (d.length !== 11) return false;
  const suma = PESOS_CUIL.reduce((acc, peso, i) => acc + peso * Number(d[i]), 0);
  const resto = 11 - (suma % 11);
  const verificador = resto === 11 ? 0 : resto === 10 ? 9 : resto;
  return verificador === Number(d[10]);
}

/** "20123456783" → "20-12345678-3" */
export function formatearCuil(valor: string): string {
  const d = soloDigitos(valor);
  return `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`;
}

/** true si el DNI aparece dentro del CUIL (los 8 dígitos del medio, con ceros a la izquierda). */
export function cuilCorrespondeADni(cuil: string, dni: string): boolean {
  return soloDigitos(cuil).slice(2, 10) === soloDigitos(dni).padStart(8, '0');
}
