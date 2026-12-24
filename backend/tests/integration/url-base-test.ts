/**
 * URL de la base de test: DATABASE_URL_TEST si está definida; si no, la misma
 * conexión que DATABASE_URL pero con la base "<nombre>_test" (ej. residencias_test).
 */
export function urlBaseDeTest(): string {
  if (process.env.DATABASE_URL_TEST) return process.env.DATABASE_URL_TEST;
  const url = new URL(
    process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/residencias',
  );
  const nombre = url.pathname.replace(/^\//, '') || 'residencias';
  url.pathname = `/${nombre.endsWith('_test') ? nombre : `${nombre}_test`}`;
  return url.toString();
}
