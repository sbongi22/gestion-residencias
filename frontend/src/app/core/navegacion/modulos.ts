import type { NombreIcono } from '../../shared/icono/icono';
import type { Rol } from '../sesion/rol';

export interface Modulo {
  ruta: string;
  titulo: string;
  descripcion: string;
  icono: NombreIcono;
  /** Clave del contador en GET /me/pendientes (Fase 1+). */
  pendiente?: string;
  /** El jefe de residentes tiene perfil docente pero no valida registros. */
  ocultarAlJefeDeResidentes?: boolean;
  fase: number;
}

/** Módulos de cada rol: alimentan el menú lateral y las tarjetas de inicio. */
export const MODULOS_POR_ROL: Record<Rol, Modulo[]> = {
  RESIDENTE: [
    {
      ruta: 'registros',
      titulo: 'Registro de procedimientos',
      descripcion: 'Cargá tus procedimientos y seguí su validación',
      icono: 'clipboard',
      fase: 2,
    },
    {
      ruta: 'evaluaciones',
      titulo: 'Evaluaciones de desempeño',
      descripcion: 'Leé tus evaluaciones y da tu conformidad',
      icono: 'check',
      pendiente: 'evaluacionesSinConformidad',
      fase: 3,
    },
    {
      ruta: 'privilegios',
      titulo: 'Mis privilegios',
      descripcion: 'Tu ficha de niveles de autonomía del año',
      icono: 'shield',
      pendiente: 'fichasSinFirmar',
      fase: 5,
    },
    {
      ruta: 'actividades',
      titulo: 'Actividades académicas',
      descripcion: 'Congresos, ateneos, cursos y clases',
      icono: 'book',
      fase: 4,
    },
    {
      ruta: 'constancias',
      titulo: 'Constancias',
      descripcion: 'Generá y descargá tu constancia de residencia',
      icono: 'file',
      fase: 4,
    },
  ],
  DOCENTE: [
    {
      ruta: 'validacion',
      titulo: 'Validación de registros de procedimientos',
      descripcion: 'Registros de tus residentes que faltan validar',
      icono: 'clipboard',
      pendiente: 'registrosPendientes',
      ocultarAlJefeDeResidentes: true,
      fase: 2,
    },
    {
      ruta: 'evaluaciones',
      titulo: 'Evaluaciones de desempeño',
      descripcion: 'Completá las evaluaciones del turno',
      icono: 'check',
      pendiente: 'evaluacionesSinEnviar',
      fase: 3,
    },
    {
      ruta: 'privilegios',
      titulo: 'Privilegios',
      descripcion: 'Validá la matriz de privilegios de tu programa',
      icono: 'shield',
      pendiente: 'matricesEnBorrador',
      ocultarAlJefeDeResidentes: true,
      fase: 5,
    },
  ],
  ADMIN: [
    {
      ruta: 'tablero',
      titulo: 'Tablero de seguimiento',
      descripcion: 'Pendientes por turno, docente y programa',
      icono: 'chart',
      pendiente: 'resumenTablero',
      fase: 6,
    },
    {
      ruta: 'usuarios',
      titulo: 'Usuarios',
      descripcion: 'Altas, roles y reenvío de activación',
      icono: 'users',
      fase: 1,
    },
    {
      ruta: 'programas',
      titulo: 'Programas',
      descripcion: 'Programas, duración y docentes',
      icono: 'layers',
      fase: 1,
    },
    {
      ruta: 'avisos',
      titulo: 'Avisos',
      descripcion:
        'Recordatorios a residentes y docentes: cuentas, evaluaciones, registros y privilegios',
      icono: 'mail',
      fase: 1,
    },
    {
      ruta: 'listado-registros',
      titulo: 'Registros de procedimientos',
      descripcion: 'Listados e impresión con filtros por estado',
      icono: 'printer',
      fase: 2,
    },
    {
      ruta: 'plantillas',
      titulo: 'Plantillas de registro',
      descripcion: 'Editor de formularios por especialidad',
      icono: 'grid',
      fase: 2,
    },
    {
      ruta: 'listado-evaluaciones',
      titulo: 'Evaluaciones de desempeño',
      descripcion: 'Listado, reedición e impresión',
      icono: 'check',
      pendiente: 'enviadasSinConformidad',
      fase: 3,
    },
    {
      ruta: 'listado-actividades',
      titulo: 'Actividades académicas',
      descripcion: 'Congresos, ateneos y cursos de los residentes',
      icono: 'book',
      fase: 4,
    },
    {
      ruta: 'turnos',
      titulo: 'Turnos de evaluación',
      descripcion: 'Turnos del año y plantilla de evaluación',
      icono: 'calendar',
      fase: 3,
    },
    {
      ruta: 'privilegios',
      titulo: 'Privilegios',
      descripcion: 'Matrices por programa y fichas de los residentes',
      icono: 'shield',
      fase: 5,
    },
    {
      ruta: 'ciclo-lectivo',
      titulo: 'Ciclo lectivo',
      descripcion: 'Fechas del ciclo y egresos',
      icono: 'refresh',
      fase: 5,
    },
    {
      ruta: 'constancias',
      titulo: 'Constancias',
      descripcion: 'Emisión e historial de constancias de residencia',
      icono: 'file',
      fase: 4,
    },
  ],
};

export function modulosDe(rol: Rol | null, esJefeDeResidentes = false): Modulo[] {
  const modulos = rol ? MODULOS_POR_ROL[rol] : [];
  return esJefeDeResidentes ? modulos.filter((m) => !m.ocultarAlJefeDeResidentes) : modulos;
}
