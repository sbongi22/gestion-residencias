import type { Prisma } from '../../src/generated/prisma/client';
import type { ContextoSeed } from './contexto';

type Fila = Prisma.AuditoriaCreateManyInput;

/** Día (YYYY-MM-DD) a las 20 h de Buenos Aires. */
function alAnochecer(fecha: Date): Date {
  return new Date(`${fecha.toISOString().slice(0, 10)}T23:00:00Z`);
}

/**
 * Historial de auditoría coherente con los datos de la demo: cada registro, validación, evaluación,
 * conformidad, matriz validada y ficha firmada del seed deja su entrada con la fecha en que "ocurrió",
 * así la consulta de auditoría tiene contenido real para mostrar.
 */
export async function cargarHistorialAuditoria({ prisma }: ContextoSeed): Promise<number> {
  const admin = await prisma.usuario.findFirstOrThrow({
    where: { roles: { some: { rol: 'ADMIN', esPrincipal: true } } },
    select: { id: true },
  });
  const [inscripciones, registros, evaluaciones, matrices, fichas] = await Promise.all([
    prisma.inscripcion.findMany({
      select: { id: true, residenteId: true, programaId: true, fechaInicio: true },
    }),
    prisma.registroProcedimiento.findMany({
      select: {
        id: true,
        numero: true,
        residenteId: true,
        fechaDesde: true,
        fechaHasta: true,
        revisadoPorId: true,
        fechaRevision: true,
      },
    }),
    prisma.evaluacion.findMany({
      where: { estado: { not: 'NO_CARGADA' } },
      select: {
        id: true,
        evaluadorId: true,
        fechaEnvio: true,
        fechaConformidad: true,
        puntajeTotal: true,
        periodo: { select: { nombre: true } },
        inscripcion: { select: { residenteId: true } },
      },
    }),
    prisma.matrizPrivilegios.findMany({
      where: { validadaPorId: { not: null } },
      select: {
        id: true,
        version: true,
        validadaPorId: true,
        fechaValidacion: true,
        programa: { select: { nombre: true } },
      },
    }),
    prisma.fichaPrivilegios.findMany({
      where: { fechaFirma: { not: null } },
      select: {
        id: true,
        version: true,
        anioCursado: true,
        fechaFirma: true,
        inscripcion: { select: { residenteId: true } },
      },
    }),
  ]);

  const filas: Fila[] = [];
  for (const i of inscripciones) {
    const alta = new Date(i.fechaInicio);
    alta.setUTCDate(alta.getUTCDate() - 7);
    filas.push({
      usuarioId: admin.id,
      rolActivo: 'ADMIN',
      accion: 'INSCRIPCION_ALTA',
      entidad: 'Inscripcion',
      entidadId: String(i.id),
      detalle: { residenteId: i.residenteId, programaId: i.programaId },
      fecha: new Date(`${alta.toISOString().slice(0, 10)}T13:00:00Z`),
    });
  }
  for (const r of registros) {
    filas.push({
      usuarioId: r.residenteId,
      rolActivo: 'RESIDENTE',
      accion: 'REGISTRO_ALTA',
      entidad: 'RegistroProcedimiento',
      entidadId: String(r.id),
      detalle: { numero: r.numero },
      fecha: alAnochecer(r.fechaHasta ?? r.fechaDesde),
    });
    if (r.revisadoPorId && r.fechaRevision) {
      filas.push({
        usuarioId: r.revisadoPorId,
        rolActivo: 'DOCENTE',
        accion: 'REGISTRO_VALIDADO',
        entidad: 'RegistroProcedimiento',
        entidadId: String(r.id),
        detalle: { numero: r.numero, residenteId: r.residenteId },
        fecha: r.fechaRevision,
      });
    }
  }
  for (const e of evaluaciones) {
    if (e.evaluadorId && e.fechaEnvio) {
      filas.push({
        usuarioId: e.evaluadorId,
        rolActivo: 'DOCENTE',
        accion: 'EVALUACION_ENVIADA',
        entidad: 'Evaluacion',
        entidadId: String(e.id),
        detalle: {
          turno: e.periodo.nombre,
          residenteId: e.inscripcion.residenteId,
          puntajeTotal: e.puntajeTotal,
        },
        fecha: e.fechaEnvio,
      });
    }
    if (e.fechaConformidad) {
      filas.push({
        usuarioId: e.inscripcion.residenteId,
        rolActivo: 'RESIDENTE',
        accion: 'EVALUACION_CONFORMIDAD',
        entidad: 'Evaluacion',
        entidadId: String(e.id),
        detalle: { turno: e.periodo.nombre },
        fecha: e.fechaConformidad,
      });
    }
  }
  for (const m of matrices) {
    filas.push({
      usuarioId: m.validadaPorId,
      rolActivo: 'DOCENTE',
      accion: 'MATRIZ_VALIDADA',
      entidad: 'MatrizPrivilegios',
      entidadId: String(m.id),
      detalle: { programa: m.programa.nombre, version: m.version },
      fecha: m.fechaValidacion ?? undefined,
    });
  }
  for (const f of fichas) {
    filas.push({
      usuarioId: f.inscripcion.residenteId,
      rolActivo: 'RESIDENTE',
      accion: 'FICHA_FIRMADA',
      entidad: 'FichaPrivilegios',
      entidadId: String(f.id),
      detalle: { version: f.version, anio: f.anioCursado },
      fecha: f.fechaFirma!,
    });
  }
  // Las fechas futuras (por si algún dato demo cae después de hoy) no tienen sentido en un historial
  const ahora = new Date();
  const validas = filas.filter((f) => !f.fecha || new Date(f.fecha) <= ahora);
  await prisma.auditoria.createMany({ data: validas });
  return validas.length;
}
