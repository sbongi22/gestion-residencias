import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import { fechaNumerica, hoyBuenosAires } from '../../shared/domain/fechas';
import { AppError } from '../../shared/errors/app-error';
import type { Actor, BusEventos } from '../../shared/events/bus-eventos';
import type { ProximoCicloDto } from './ciclo-lectivo.dto';
import { anioAlEmpezarCiclo, diaAnterior, sumarUnAnio } from './dominio';

const seleccionCiclo = { id: true, nombre: true, fechaInicio: true, fechaFin: true, estado: true } as const;
type Ciclo = Prisma.CicloLectivoGetPayload<{ select: typeof seleccionCiclo }>;

const SISTEMA: Actor = { usuarioId: null, rolActivo: null };

/**
 * Ciclo lectivo automático: Docencia solo carga las fechas del próximo ciclo. Ese día todos pasan de año
 * solos, el marcado "Próximo JR" pasa a jefe de residentes y se
 * generan las fichas de privilegios del año. El egreso sigue siendo manual.
 */
export class CicloLectivoService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly bus: BusEventos,
    private readonly generarFichas: (ciclo: Ciclo) => Promise<number>,
    private readonly hoy: () => Date = () => hoyBuenosAires(),
  ) {}

  async ciclos() {
    const ciclos = await this.prisma.cicloLectivo.findMany({
      orderBy: { fechaInicio: 'desc' },
      select: { ...seleccionCiclo, cerradoEn: true },
    });
    const activo = ciclos.find((c) => c.estado === 'ACTIVO') ?? null;
    const proximo = ciclos.find((c) => c.estado === 'EN_PREPARACION') ?? null;
    const [activas, proximosJR] = await Promise.all([
      this.prisma.inscripcion.count({ where: { estado: 'ACTIVA' } }),
      this.prisma.inscripcion.count({ where: { estado: 'ACTIVA', proximoJR: true } }),
    ]);
    // Sugerencia: empieza el día siguiente al fin del actual y dura un año
    const sugerencia =
      !proximo && activo
        ? {
            nombre: `${activo.fechaFin.getUTCFullYear()}-${activo.fechaFin.getUTCFullYear() + 1}`,
            fechaInicio: new Date(activo.fechaFin.getTime() + 86_400_000),
            fechaFin: sumarUnAnio(activo.fechaFin),
          }
        : null;
    return {
      activo,
      proximo,
      sugerencia,
      historial: ciclos.filter((c) => c.estado === 'CERRADO'),
      resumen: { inscripcionesActivas: activas, proximosJR },
    };
  }

  /**
   * Carga o cambia las fechas del próximo ciclo. El ciclo actual termina el día anterior al inicio del
   * próximo (si el MSAL adelanta o atrasa el inicio, se corre también el fin del actual).
   */
  async guardarProximo(dto: ProximoCicloDto, actor: Actor) {
    const activo = await this.prisma.cicloLectivo.findFirst({
      where: { estado: 'ACTIVO' },
      select: seleccionCiclo,
    });
    if (!activo) throw AppError.reglaDeNegocio('No hay un ciclo lectivo activo');
    if (dto.fechaInicio <= activo.fechaInicio) {
      throw AppError.reglaDeNegocio(
        `El próximo ciclo tiene que empezar después del ${fechaNumerica(activo.fechaInicio)}`,
      );
    }
    if (dto.fechaInicio < this.hoy()) {
      throw AppError.reglaDeNegocio('La fecha de inicio no puede ser anterior a hoy');
    }
    const proximo = await this.prisma.cicloLectivo.findFirst({
      where: { estado: 'EN_PREPARACION' },
      select: { id: true },
    });
    const mismoNombre = await this.prisma.cicloLectivo.findUnique({
      where: { nombre: dto.nombre },
      select: { id: true },
    });
    if (mismoNombre && mismoNombre.id !== proximo?.id)
      throw AppError.conflicto(`Ya existe el ciclo ${dto.nombre}`);

    const guardado = await this.prisma.$transaction(async (tx) => {
      await tx.cicloLectivo.update({
        where: { id: activo.id },
        data: { fechaFin: diaAnterior(dto.fechaInicio) },
      });
      const datos = { nombre: dto.nombre, fechaInicio: dto.fechaInicio, fechaFin: dto.fechaFin };
      return proximo
        ? tx.cicloLectivo.update({ where: { id: proximo.id }, data: datos, select: seleccionCiclo })
        : tx.cicloLectivo.create({ data: { ...datos, estado: 'EN_PREPARACION' }, select: seleccionCiclo });
    });
    this.bus.emitir('accion.auditable', {
      actor,
      accion: 'CICLO_FECHAS',
      entidad: 'CicloLectivo',
      entidadId: guardado.id,
      detalle: {
        nombre: dto.nombre,
        fechaInicio: fechaNumerica(dto.fechaInicio),
        fechaFin: fechaNumerica(dto.fechaFin),
      },
    });
    // Si la fecha es hoy, el cambio de año se aplica en el momento
    await this.aplicarSiCorresponde();
    return this.ciclos();
  }

  /**
   * Si llegó la fecha de inicio del próximo ciclo, lo activa y pasa a todos de año (una sola transacción).
   * Lo llama el servidor al arrancar y cada hora. Devuelve el ciclo iniciado o null si no correspondía.
   */
  async aplicarSiCorresponde(): Promise<Ciclo | null> {
    const proximo = await this.prisma.cicloLectivo.findFirst({
      where: { estado: 'EN_PREPARACION', fechaInicio: { lte: this.hoy() } },
      orderBy: { fechaInicio: 'asc' },
      select: seleccionCiclo,
    });
    if (!proximo) return null;

    const resultado = await this.prisma.$transaction(
      async (tx) => {
        await tx.cicloLectivo.updateMany({
          where: { estado: 'ACTIVO' },
          data: { estado: 'CERRADO', cerradoEn: new Date() },
        });
        const nuevo = await tx.cicloLectivo.update({
          where: { id: proximo.id },
          data: { estado: 'ACTIVO' },
          select: seleccionCiclo,
        });
        // Los que empiezan con el ciclo nuevo (ingresantes ya cargados) no se tocan
        const activas = await tx.inscripcion.findMany({
          where: { estado: 'ACTIVA', fechaInicio: { lt: nuevo.fechaInicio } },
          select: {
            id: true,
            residenteId: true,
            anioActual: true,
            proximoJR: true,
            fechaFinPrevista: true,
            programa: { select: { id: true, duracionAnios: true, tieneJefeResidentes: true } },
          },
        });
        const conteo = { pasan: 0, siguen: 0, nuevosJR: 0 };
        for (const i of activas) {
          const anio = anioAlEmpezarCiclo(i);
          const esJR = anio === 'JR' && i.anioActual !== 'JR';
          if (esJR) conteo.nuevosJR += 1;
          else if (anio !== i.anioActual) conteo.pasan += 1;
          else conteo.siguen += 1;
          await tx.inscripcion.update({
            where: { id: i.id },
            data: {
              anioActual: anio,
              proximoJR: false,
              ...(esJR ? { fechaFinPrevista: sumarUnAnio(i.fechaFinPrevista) } : {}),
            },
          });
          if (esJR) await this.sumarRolDocente(tx, i.residenteId, i.programa.id);
        }
        return { nuevo, conteo };
      },
      { timeout: 120_000 },
    );

    const fichas = await this.generarFichas(resultado.nuevo);
    this.bus.emitir('accion.auditable', {
      actor: SISTEMA,
      accion: 'CICLO_INICIADO',
      entidad: 'CicloLectivo',
      entidadId: resultado.nuevo.id,
      detalle: { nombre: resultado.nuevo.nombre, ...resultado.conteo, fichasGeneradas: fichas },
    });
    return resultado.nuevo;
  }

  /** El nuevo JR suma el rol docente en su programa. */
  private async sumarRolDocente(tx: Prisma.TransactionClient, usuarioId: number, programaId: number) {
    await tx.usuarioRol.upsert({
      where: { usuarioId_rol: { usuarioId, rol: 'DOCENTE' } },
      create: { usuarioId, rol: 'DOCENTE' },
      update: {},
    });
    await tx.programaDocente.upsert({
      where: { programaId_docenteId: { programaId, docenteId: usuarioId } },
      create: { programaId, docenteId: usuarioId },
      update: {},
    });
  }
}
