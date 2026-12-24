/**
 * Acceso a localStorage tolerante a fallos (modo privado, almacenamiento bloqueado).
 * Solo guarda el token (el último perfil elegido lo recuerda el backend).
 */
export const almacen = {
  leer(clave: string): string | null {
    try {
      return localStorage.getItem(clave);
    } catch {
      return null;
    }
  },
  guardar(clave: string, valor: string | null): void {
    try {
      if (valor === null) localStorage.removeItem(clave);
      else localStorage.setItem(clave, valor);
    } catch {
      // sin almacenamiento: la sesión dura lo que dure la pestaña
    }
  },
};

export const CLAVE_TOKEN = 'residencias.token';
