import type { Routes } from '@angular/router';
import { Shell } from './core/layout/shell/shell';
import { MODULOS_POR_ROL } from './core/navegacion/modulos';
import { authGuard, invitadoGuard } from './core/sesion/auth.guard';
import type { Rol } from './core/sesion/rol';
import { coincideConRol, rolGuard } from './core/sesion/rol.guard';

const soloAdmin = { canActivate: [rolGuard], data: { roles: ['ADMIN'] satisfies Rol[] } };
const soloResidente = { canActivate: [rolGuard], data: { roles: ['RESIDENTE'] satisfies Rol[] } };
const soloDocente = { canActivate: [rolGuard], data: { roles: ['DOCENTE'] satisfies Rol[] } };

/** Módulos que se construyen en fases siguientes: pantalla provisoria con los roles de su menú. */
const RUTAS_CONSTRUIDAS = new Set([
  'usuarios',
  'programas',
  'avisos',
  'registros',
  'validacion',
  'plantillas',
  'listado-registros',
  'evaluaciones',
  'turnos',
  'listado-evaluaciones',
  'actividades',
  'constancias',
  'listado-actividades',
  'privilegios',
  'ciclo-lectivo',
  'tablero',
]);

function rutasEnConstruccion(): Routes {
  const rolesPorRuta = new Map<string, Rol[]>();
  for (const [rol, modulos] of Object.entries(MODULOS_POR_ROL) as [Rol, { ruta: string }[]][]) {
    for (const m of modulos) {
      if (!RUTAS_CONSTRUIDAS.has(m.ruta))
        rolesPorRuta.set(m.ruta, [...(rolesPorRuta.get(m.ruta) ?? []), rol]);
    }
  }
  return [...rolesPorRuta].map(([path, roles]) => ({
    path,
    canActivate: [rolGuard],
    data: { roles },
    loadComponent: () =>
      import('./features/en-construccion/en-construccion').then((m) => m.EnConstruccion),
  }));
}

export const routes: Routes = [
  // Públicas
  {
    path: 'login',
    canActivate: [invitadoGuard],
    loadComponent: () => import('./features/auth/login').then((m) => m.Login),
  },
  {
    path: 'recuperar',
    canActivate: [invitadoGuard],
    loadComponent: () => import('./features/auth/recuperar').then((m) => m.Recuperar),
  },
  {
    path: 'activar',
    loadComponent: () => import('./features/auth/definir-password').then((m) => m.DefinirPassword),
  },
  {
    path: 'restablecer',
    loadComponent: () => import('./features/auth/definir-password').then((m) => m.DefinirPassword),
  },

  // Con sesión
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'inicio' },
      {
        path: 'inicio',
        loadComponent: () => import('./features/inicio/inicio').then((m) => m.Inicio),
      },

      {
        path: 'usuarios',
        ...soloAdmin,
        loadComponent: () =>
          import('./features/admin/usuarios/usuarios-lista').then((m) => m.UsuariosLista),
      },
      {
        path: 'usuarios/importar',
        ...soloAdmin,
        loadComponent: () =>
          import('./features/admin/importacion/importacion').then((m) => m.Importacion),
      },
      {
        path: 'usuarios/nuevo',
        ...soloAdmin,
        loadComponent: () =>
          import('./features/admin/usuarios/usuario-formulario').then((m) => m.UsuarioFormulario),
      },
      {
        path: 'usuarios/:id',
        ...soloAdmin,
        loadComponent: () =>
          import('./features/admin/usuarios/usuario-detalle').then((m) => m.UsuarioDetalle),
      },
      {
        path: 'usuarios/:id/editar',
        ...soloAdmin,
        loadComponent: () =>
          import('./features/admin/usuarios/usuario-formulario').then((m) => m.UsuarioFormulario),
      },

      {
        path: 'programas',
        ...soloAdmin,
        loadComponent: () =>
          import('./features/admin/programas/programas-lista').then((m) => m.ProgramasLista),
      },
      {
        path: 'programas/nuevo',
        ...soloAdmin,
        loadComponent: () =>
          import('./features/admin/programas/programa-formulario').then(
            (m) => m.ProgramaFormulario,
          ),
      },
      {
        path: 'programas/:id',
        ...soloAdmin,
        loadComponent: () =>
          import('./features/admin/programas/programa-formulario').then(
            (m) => m.ProgramaFormulario,
          ),
      },

      {
        path: 'avisos',
        ...soloAdmin,
        loadComponent: () => import('./features/admin/avisos/avisos').then((m) => m.Avisos),
      },

      // Registro de procedimientos (Fase 2)
      {
        path: 'registros',
        ...soloResidente,
        loadComponent: () =>
          import('./features/residente/registros/mis-registros').then((m) => m.MisRegistros),
      },
      {
        path: 'registros/nuevo',
        ...soloResidente,
        loadComponent: () =>
          import('./features/residente/registros/registro-formulario').then(
            (m) => m.RegistroFormulario,
          ),
      },
      {
        path: 'registros/:id',
        ...soloResidente,
        loadComponent: () =>
          import('./features/residente/registros/registro-detalle').then((m) => m.RegistroDetalle),
      },
      {
        path: 'registros/:id/editar',
        ...soloResidente,
        loadComponent: () =>
          import('./features/residente/registros/registro-formulario').then(
            (m) => m.RegistroFormulario,
          ),
      },
      {
        path: 'validacion',
        ...soloDocente,
        loadComponent: () =>
          import('./features/docente/validacion/bandeja').then((m) => m.BandejaValidacion),
      },
      {
        path: 'validacion/:residenteId',
        ...soloDocente,
        loadComponent: () =>
          import('./features/docente/validacion/registros-residente').then(
            (m) => m.RegistrosResidente,
          ),
      },
      {
        path: 'plantillas',
        ...soloAdmin,
        loadComponent: () =>
          import('./features/admin/plantillas/plantillas-lista').then((m) => m.PlantillasLista),
      },
      {
        path: 'plantillas/:id',
        ...soloAdmin,
        loadComponent: () =>
          import('./features/admin/plantillas/plantilla-editor').then((m) => m.PlantillaEditor),
      },
      // Evaluaciones de desempeño (Fase 3): misma dirección para docente y residente
      {
        path: 'evaluaciones',
        canMatch: [coincideConRol('DOCENTE')],
        loadComponent: () =>
          import('./features/docente/evaluaciones/evaluaciones-turno').then(
            (m) => m.EvaluacionesTurno,
          ),
      },
      {
        path: 'evaluaciones/:periodoId/:inscripcionId',
        canMatch: [coincideConRol('DOCENTE')],
        loadComponent: () =>
          import('./features/docente/evaluaciones/evaluacion-formulario').then(
            (m) => m.EvaluacionFormulario,
          ),
      },
      {
        path: 'evaluaciones',
        canMatch: [coincideConRol('RESIDENTE')],
        loadComponent: () =>
          import('./features/residente/evaluaciones/mis-evaluaciones').then(
            (m) => m.MisEvaluaciones,
          ),
      },
      {
        path: 'evaluaciones/:id',
        canMatch: [coincideConRol('RESIDENTE')],
        loadComponent: () =>
          import('./features/residente/evaluaciones/mi-evaluacion').then((m) => m.MiEvaluacion),
      },
      {
        path: 'turnos',
        ...soloAdmin,
        loadComponent: () => import('./features/admin/turnos/turnos').then((m) => m.Turnos),
      },
      // Privilegios y ciclo lectivo (Fase 5)
      {
        path: 'privilegios',
        canMatch: [coincideConRol('RESIDENTE')],
        loadComponent: () =>
          import('./features/residente/privilegios/mis-privilegios').then((m) => m.MisPrivilegios),
      },
      {
        path: 'privilegios',
        canMatch: [coincideConRol('DOCENTE')],
        loadComponent: () =>
          import('./features/docente/privilegios/privilegios-docente').then(
            (m) => m.PrivilegiosDocente,
          ),
      },
      {
        path: 'privilegios/matrices/:id',
        canMatch: [coincideConRol('DOCENTE')],
        loadComponent: () =>
          import('./features/docente/privilegios/matriz-docente').then((m) => m.MatrizDocente),
      },
      {
        path: 'privilegios',
        canMatch: [coincideConRol('ADMIN')],
        loadComponent: () =>
          import('./features/admin/privilegios/privilegios-admin').then((m) => m.PrivilegiosAdmin),
      },
      {
        path: 'privilegios/matrices/:id',
        canMatch: [coincideConRol('ADMIN')],
        loadComponent: () =>
          import('./features/admin/privilegios/matriz-editor').then((m) => m.MatrizEditor),
      },
      {
        path: 'privilegios/programas/:id/fichas',
        canMatch: [coincideConRol('ADMIN')],
        loadComponent: () =>
          import('./features/admin/privilegios/fichas-programa').then((m) => m.FichasPrograma),
      },
      {
        path: 'ciclo-lectivo',
        ...soloAdmin,
        loadComponent: () =>
          import('./features/admin/ciclo/ciclo-lectivo').then((m) => m.CicloLectivo),
      },
      {
        path: 'ciclo-lectivo/egresos',
        ...soloAdmin,
        loadComponent: () => import('./features/admin/ciclo/egresos').then((m) => m.Egresos),
      },
      // Actividades académicas y constancias (Fase 4)
      {
        path: 'actividades',
        ...soloResidente,
        loadComponent: () =>
          import('./features/residente/actividades/mis-actividades').then((m) => m.MisActividades),
      },
      {
        path: 'actividades/nueva',
        ...soloResidente,
        loadComponent: () =>
          import('./features/residente/actividades/actividad-formulario').then(
            (m) => m.ActividadFormulario,
          ),
      },
      {
        path: 'actividades/:id/editar',
        ...soloResidente,
        loadComponent: () =>
          import('./features/residente/actividades/actividad-formulario').then(
            (m) => m.ActividadFormulario,
          ),
      },
      {
        path: 'constancias',
        canMatch: [coincideConRol('RESIDENTE')],
        loadComponent: () =>
          import('./features/residente/constancias/mis-constancias').then((m) => m.MisConstancias),
      },
      {
        path: 'constancias',
        canMatch: [coincideConRol('ADMIN')],
        loadComponent: () =>
          import('./features/admin/constancias/constancias-admin').then((m) => m.ConstanciasAdmin),
      },
      {
        path: 'listado-actividades',
        ...soloAdmin,
        loadComponent: () =>
          import('./features/admin/actividades/listado-actividades').then(
            (m) => m.ListadoActividades,
          ),
      },
      {
        path: 'constancias/configuracion',
        ...soloAdmin,
        loadComponent: () =>
          import('./features/admin/constancias/configuracion-constancia').then(
            (m) => m.ConfiguracionConstancia,
          ),
      },
      {
        path: 'listado-actividades/tipos',
        ...soloAdmin,
        loadComponent: () =>
          import('./features/admin/actividades/catalogos-actividades').then(
            (m) => m.CatalogosActividades,
          ),
      },
      {
        path: 'listado-evaluaciones',
        ...soloAdmin,
        loadComponent: () =>
          import('./features/admin/evaluaciones/evaluaciones-listado').then(
            (m) => m.EvaluacionesListado,
          ),
      },
      // Seguimiento (Fase 6)
      {
        path: 'tablero',
        ...soloAdmin,
        loadComponent: () =>
          import('./features/admin/tablero/tablero').then((m) => m.TableroSeguimiento),
      },
      {
        path: 'listado-registros',
        ...soloAdmin,
        loadComponent: () =>
          import('./features/admin/listados/registros-listado').then((m) => m.RegistrosListado),
      },

      ...rutasEnConstruccion(),
    ],
  },
  { path: '**', redirectTo: 'inicio' },
];
