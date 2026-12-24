// Trayectorias y actividad de los usuarios demo, para que todas las pantallas tengan contenido.
import type { EstadoEvaluacion, EstadoInscripcion, EstadoRegistro } from '../../src/generated/prisma/enums';
import { CONFIGURACION_DEMO } from './datos/catalogos';
import { PLANTILLA_CONSTANCIA_POR_DEFECTO, renderizarConstancia } from '../../src/shared/domain/constancia';
import { fecha } from '../../src/shared/domain/fechas';
import { calcularProgramaResponsable } from '../../src/shared/domain/programa-responsable';
import { programa as buscarPrograma, usuario, type ContextoSeed, type ProgramaCargado } from './contexto';
import { PACIENTES_FICTICIOS } from './datos/usuarios-demo';
import { itemsDeFicha } from './privilegios';

interface Inscripta {
  id: number;
  residenteId: number;
  programa: ProgramaCargado;
}

const contadorRegistros = new Map<number, number>();
const contadorConstancias = new Map<number, number>();
let indicePaciente = 0;

function siguiente(contador: Map<number, number>, residenteId: number): number {
  const n = (contador.get(residenteId) ?? 0) + 1;
  contador.set(residenteId, n);
  return n;
}

async function inscribir(
  ctx: ContextoSeed,
  clave: string,
  programa: ProgramaCargado,
  datos: {
    anio: string;
    inicio: string;
    finPrevista: string;
    estado?: EstadoInscripcion;
    finReal?: string;
    ciclo?: number;
  },
): Promise<Inscripta> {
  const residenteId = usuario(ctx, clave);
  const ins = await ctx.prisma.inscripcion.create({
    data: {
      residenteId,
      programaId: programa.id,
      cicloIngresoId: datos.ciclo ?? null,
      cohorte: Number(datos.inicio.slice(0, 4)),
      fechaInicio: fecha(datos.inicio),
      fechaFinPrevista: fecha(datos.finPrevista),
      fechaFinReal: datos.finReal ? fecha(datos.finReal) : null,
      anioActual: datos.anio,
      estado: datos.estado ?? 'ACTIVA',
    },
  });
  return { id: ins.id, residenteId, programa };
}

/** Plantilla y programa responsable según el año (en R1 con programa base: los del programa base). */
function responsable(ctx: ContextoSeed, ins: Inscripta, anio: string) {
  const id = calcularProgramaResponsable(ins.programa, anio);
  const prog = [...ctx.programas.values()].find((p) => p.id === id)!;
  return { programaResponsableId: id, plantillaId: prog.plantillaRegistroId };
}

async function registrar(
  ctx: ContextoSeed,
  ins: Inscripta,
  r: {
    anio: string;
    desde: string;
    hasta?: string;
    estado: EstadoRegistro;
    revisor?: string;
    valores: Record<string, string>;
  },
): Promise<void> {
  const { programaResponsableId, plantillaId } = responsable(ctx, ins, r.anio);
  const plantilla = [...ctx.plantillasRegistro.entries()].find(([, id]) => id === plantillaId)![0];
  const valores = { ...r.valores };
  if ('paciente' in valores && valores.paciente === '') {
    valores.paciente = PACIENTES_FICTICIOS[indicePaciente++ % PACIENTES_FICTICIOS.length];
  }

  await ctx.prisma.registroProcedimiento.create({
    data: {
      residenteId: ins.residenteId,
      numero: siguiente(contadorRegistros, ins.residenteId),
      inscripcionId: ins.id,
      plantillaId,
      programaResponsableId,
      anioCursado: r.anio,
      fechaDesde: fecha(r.desde),
      fechaHasta: r.hasta ? fecha(r.hasta) : null,
      estado: r.estado,
      revisadoPorId: r.revisor ? usuario(ctx, r.revisor) : null,
      fechaRevision: r.revisor ? new Date(`${r.hasta ?? r.desde}T18:30:00Z`) : null,
      creadoEn: new Date(`${r.desde}T15:00:00Z`),
      valores: {
        create: Object.entries(valores).map(([clave, valor]) => {
          const campoId = ctx.camposRegistro.get(`${plantilla}.${clave}`);
          if (!campoId) throw new Error(`Campo ${clave} no existe en la plantilla ${plantilla}`);
          return { campoId, valor };
        }),
      },
    },
  });
}

const general = (tipo: 'Cirugías' | 'Práctica' | 'Consultas', detalle: string, rol = 'Principal') => ({
  tipo_procedimiento: tipo,
  rol,
  paciente: '',
  ...(tipo === 'Cirugías'
    ? { cirugia: detalle }
    : tipo === 'Práctica'
      ? { practica: detalle }
      : { numero_consultas: detalle }),
});

async function evaluar(
  ctx: ContextoSeed,
  ins: Inscripta,
  e: {
    anio: string;
    turno: string; // "RESIDENCIAS|4"
    estado: EstadoEvaluacion;
    evaluador: string;
    letras: string[]; // criterios 1..8 (puede ser parcial en NO_CARGADA)
    realizados?: [boolean, boolean];
    envio?: string;
    conformidad?: string;
    observacion?: string;
  },
): Promise<void> {
  const respuestas = e.letras.map((letra, i) => {
    const criterio = ctx.criterios.get(String(i + 1))!;
    const opcion = criterio.opciones.get(letra)!;
    return { criterioId: criterio.id, opcionId: opcion.id, puntos: opcion.puntos };
  });
  const realizados = (e.realizados ?? []).map((realizado, i) => ({
    criterioId: ctx.criterios.get(i === 0 ? '9' : '9.1')!.id,
    realizado,
  }));
  const completa = e.estado !== 'NO_CARGADA';

  await ctx.prisma.evaluacion.create({
    data: {
      inscripcionId: ins.id,
      periodoId: ctx.turnos.get(e.turno)!,
      plantillaId: ctx.plantillaEvaluacionId,
      programaResponsableId: calcularProgramaResponsable(ins.programa, e.anio),
      evaluadorId: usuario(ctx, e.evaluador),
      anioCursado: e.anio,
      fortalezas: completa ? 'Buen manejo del paciente internado y de la comunicación con el equipo.' : null,
      debilidades: completa ? 'Debe profundizar la lectura de bibliografía reciente.' : null,
      planMejoras: completa ? 'Presentar un ateneo bibliográfico en el próximo trimestre.' : null,
      observacionResidente: e.observacion ?? null,
      puntajeTotal: completa ? respuestas.reduce((s, r) => s + r.puntos, 0) : null,
      estado: e.estado,
      fechaEnvio: e.envio ? new Date(`${e.envio}T17:00:00Z`) : null,
      fechaConformidad: e.conformidad ? new Date(`${e.conformidad}T20:15:00Z`) : null,
      respuestas: {
        create: [...respuestas.map(({ criterioId, opcionId }) => ({ criterioId, opcionId })), ...realizados],
      },
    },
  });
}

async function actividad(
  ctx: ContextoSeed,
  ins: Inscripta,
  tipo: number,
  asistencia: number,
  a: { fecha: string; titulo: string; lugar: string },
) {
  await ctx.prisma.actividadAcademica.create({
    data: {
      inscripcionId: ins.id,
      tipoActividadId: ctx.tiposActividad[tipo],
      tipoAsistenciaId: ctx.tiposAsistencia[asistencia],
      fechaEvento: fecha(a.fecha),
      titulo: a.titulo,
      lugar: a.lugar,
    },
  });
}

async function emitirConstancia(ctx: ContextoSeed, ins: Inscripta, emisor: string, cuando: string) {
  const datos = await ctx.prisma.inscripcion.findUniqueOrThrow({
    where: { id: ins.id },
    include: { residente: true, programa: true },
  });
  const contenido = renderizarConstancia(
    PLANTILLA_CONSTANCIA_POR_DEFECTO,
    {
      tratamiento: datos.residente.tratamiento,
      genero: datos.residente.genero,
      apellidos: datos.residente.apellidos,
      nombres: datos.residente.nombres,
      numeroDocumento: datos.residente.numeroDocumento,
      matriculaNacional: datos.residente.matriculaNacional,
      denominacion: datos.programa.denominacionConstancia,
      estado: datos.estado,
      fechaInicio: datos.fechaInicio,
      fechaFinPrevista: datos.fechaFinPrevista,
      fechaFinReal: datos.fechaFinReal,
    },
    'LETRAS',
  );
  const c = await ctx.prisma.constancia.create({
    data: {
      residenteId: ins.residenteId,
      numero: siguiente(contadorConstancias, ins.residenteId),
      inscripcionId: ins.id,
      emitidaPorId: usuario(ctx, emisor),
      fechaEmision: new Date(`${cuando}T14:00:00Z`),
      contenido,
      firmante: CONFIGURACION_DEMO.nombreJefeDocencia,
      cargoFirmante: CONFIGURACION_DEMO.cargoJefeDocencia,
    },
  });
  await ctx.prisma.auditoria.create({
    data: {
      usuarioId: usuario(ctx, emisor),
      accion: 'CONSTANCIA_EMITIDA',
      entidad: 'Constancia',
      entidadId: String(c.id),
      fecha: c.fechaEmision,
    },
  });
}

/** Ficha del ciclo actual: copia la columna del año de la matriz validada (en R1 con programa base, la del programa base). */
async function ficha(ctx: ContextoSeed, ins: Inscripta, anio: string, firma?: string) {
  const matrizId = ctx.matrices.get(calcularProgramaResponsable(ins.programa, anio));
  if (!matrizId) throw new Error(`Sin matriz para ${ins.programa.nombre}`);
  const items = await itemsDeFicha(ctx, matrizId, anio);
  return ctx.prisma.fichaPrivilegios.create({
    data: {
      inscripcionId: ins.id,
      cicloId: ctx.ciclos.actual,
      anioCursado: anio,
      matrizOrigenId: matrizId,
      estado: firma ? 'FIRMADA' : 'PENDIENTE_FIRMA',
      aceptoTerminos: Boolean(firma),
      fechaFirma: firma ? new Date(`${firma}T19:00:00Z`) : null,
      creadoEn: new Date('2026-09-10T13:05:00Z'),
      items: { create: items },
    },
    include: { items: true },
  });
}

export async function cargarActividadDemo(ctx: ContextoSeed): Promise<void> {
  const clinica = buscarPrograma(ctx, 'Clínica Médica');
  const cardiologia = buscarPrograma(ctx, 'Cardiología');
  const terapia = buscarPrograma(ctx, 'Terapia Intensiva');
  const oftalmologia = buscarPrograma(ctx, 'Oftalmología');
  const oncologia = buscarPrograma(ctx, 'Oncología Clínica', 'RESIDENCIA_POSTBASICA');
  const multiImagen = buscarPrograma(ctx, 'Multi-Imagen en Cardiología', 'FELLOWSHIP');
  const hombro = buscarPrograma(ctx, 'Cirugía de Hombro y Codo', 'FELLOWSHIP');
  const actual = ctx.ciclos.actual;

  // ---------------------------------------------------------------- Inscripciones
  const aguirre = await inscribir(ctx, 'aguirre', clinica, {
    anio: 'JR',
    inicio: '2022-09-01',
    finPrevista: '2027-08-31',
  });
  const benitez = await inscribir(ctx, 'benitez', cardiologia, {
    anio: '1',
    inicio: '2026-09-01',
    finPrevista: '2030-08-31',
    ciclo: actual,
  });
  const castro = await inscribir(ctx, 'castro', terapia, {
    anio: '2',
    inicio: '2025-09-01',
    finPrevista: '2029-08-31',
    ciclo: ctx.ciclos.anterior,
  });
  const dominguez = await inscribir(ctx, 'dominguez', clinica, {
    anio: '3',
    inicio: '2024-09-01',
    finPrevista: '2028-08-31',
  });
  const herrera = await inscribir(ctx, 'herrera', clinica, {
    anio: '2',
    inicio: '2025-09-01',
    finPrevista: '2029-08-31',
    ciclo: ctx.ciclos.anterior,
  });
  const fernandez = await inscribir(ctx, 'fernandez', oftalmologia, {
    anio: '2',
    inicio: '2025-09-01',
    finPrevista: '2029-08-31',
    ciclo: ctx.ciclos.anterior,
  });
  // Trayectorias: básica egresada + postbásica / fellowship activos
  const gimenezBasica = await inscribir(ctx, 'gimenez', clinica, {
    anio: '4',
    inicio: '2022-09-01',
    finPrevista: '2026-08-31',
    estado: 'EGRESADO',
    finReal: '2026-08-31',
  });
  const gimenez = await inscribir(ctx, 'gimenez', oncologia, {
    anio: '1',
    inicio: '2026-09-01',
    finPrevista: '2029-08-31',
    ciclo: actual,
  });
  const ibarraBasica = await inscribir(ctx, 'ibarra', cardiologia, {
    anio: '4',
    inicio: '2021-09-01',
    finPrevista: '2025-08-31',
    estado: 'EGRESADO',
    finReal: '2025-08-31',
  });
  const ibarra = await inscribir(ctx, 'ibarra', multiImagen, {
    anio: '2',
    inicio: '2025-09-01',
    finPrevista: '2027-08-31',
    ciclo: ctx.ciclos.anterior,
  });
  const juarez = await inscribir(ctx, 'juarez', hombro, {
    anio: '1',
    inicio: '2026-09-01',
    finPrevista: '2028-08-31',
    ciclo: actual,
  });

  // ---------------------------------------------------------------- Registros de procedimientos
  // Castro: R1 en Clínica Médica (plantilla General, validó Clínica) y R2 en Terapia (planilla de cantidades)
  await registrar(ctx, castro, {
    anio: '1',
    desde: '2026-03-12',
    estado: 'VALIDADO',
    revisor: 'sosa',
    valores: general('Práctica', 'Paracentesis'),
  });
  await registrar(ctx, castro, {
    anio: '1',
    desde: '2026-06-04',
    estado: 'VALIDADO',
    revisor: 'sosa',
    valores: general('Consultas', '14'),
  });
  await registrar(ctx, castro, {
    anio: '2',
    desde: '2026-09-15',
    estado: 'VALIDADO',
    revisor: 'rios',
    valores: {
      accesos_venosos_centrales: '3',
      intubaciones_orotraqueales: '2',
      monitoreo_hemodinamico: '6',
      observaciones: 'Guardia de fin de semana.',
    },
  });
  await registrar(ctx, castro, {
    anio: '2',
    desde: '2026-10-05',
    hasta: '2026-10-11',
    estado: 'VALIDADO',
    revisor: 'rios',
    valores: { cateteres_swan_ganz: '2', cateteres_arteriales: '4' },
  });
  await registrar(ctx, castro, {
    anio: '2',
    desde: '2026-11-02',
    hasta: '2026-11-08',
    estado: 'PENDIENTE',
    valores: {
      punciones_pleurales: '1',
      sonda_vesical: '5',
      traslado_pacientes_criticos: '2',
      resucitacion: '1',
    },
  });
  await registrar(ctx, castro, {
    anio: '2',
    desde: '2026-11-16',
    estado: 'PENDIENTE',
    valores: {
      traqueostomia_percutanea: '1',
      monitoreo_respiratorio: '4',
      observaciones: 'Traqueostomía supervisada por la Dra. Ríos.',
    },
  });

  // Fernández (Oftalmología): plantilla con campos condicionales
  await registrar(ctx, fernandez, {
    anio: '2',
    desde: '2026-09-22',
    estado: 'VALIDADO',
    revisor: 'varela',
    valores: general('Cirugías', 'Cirugía de la conjuntiva', 'Asistente'),
  });
  await registrar(ctx, fernandez, {
    anio: '2',
    desde: '2026-10-28',
    estado: 'PENDIENTE',
    valores: general('Práctica', 'OCT'),
  });
  await registrar(ctx, fernandez, {
    anio: '2',
    desde: '2026-11-11',
    estado: 'PENDIENTE',
    valores: general('Cirugías', 'Cirugía de Catarata'),
  });
  await registrar(ctx, fernandez, {
    anio: '2',
    desde: '2026-11-18',
    estado: 'PENDIENTE',
    valores: general('Consultas', '12'),
  });

  // Clínica Médica (plantilla General)
  await registrar(ctx, dominguez, {
    anio: '3',
    desde: '2026-09-08',
    estado: 'VALIDADO',
    revisor: 'sosa',
    valores: general('Práctica', 'Toracocentesis'),
  });
  await registrar(ctx, dominguez, {
    anio: '3',
    desde: '2026-10-14',
    estado: 'VALIDADO',
    revisor: 'sosa',
    valores: general('Práctica', 'Paracentesis evacuadora'),
  });
  await registrar(ctx, dominguez, {
    anio: '3',
    desde: '2026-11-06',
    estado: 'PENDIENTE',
    valores: general('Práctica', 'Punción lumbar', 'Asistente'),
  });
  await registrar(ctx, dominguez, {
    anio: '3',
    desde: '2026-11-19',
    estado: 'PENDIENTE',
    valores: general('Consultas', '18'),
  });
  await registrar(ctx, herrera, {
    anio: '2',
    desde: '2026-10-20',
    estado: 'PENDIENTE',
    valores: general('Práctica', 'Colocación de vía central'),
  });
  await registrar(ctx, herrera, {
    anio: '2',
    desde: '2026-11-13',
    estado: 'PENDIENTE',
    valores: general('Consultas', '9'),
  });
  await registrar(ctx, aguirre, {
    anio: 'JR',
    desde: '2026-11-04',
    estado: 'PENDIENTE',
    valores: general('Práctica', 'Paracentesis', 'Asistente'),
  });

  // Benítez: R1 de Cardiología en Clínica Médica (los valida Clínica Médica)
  await registrar(ctx, benitez, {
    anio: '1',
    desde: '2026-09-29',
    estado: 'VALIDADO',
    revisor: 'sosa',
    valores: general('Consultas', '11'),
  });
  await registrar(ctx, benitez, {
    anio: '1',
    desde: '2026-11-10',
    estado: 'PENDIENTE',
    valores: general('Práctica', 'Electrocardiograma'),
  });
  await registrar(ctx, benitez, {
    anio: '1',
    desde: '2026-11-17',
    estado: 'PENDIENTE',
    valores: general('Práctica', 'Gasometría arterial'),
  });

  // Programas sin docente demo y programa anterior (solo lectura desde el selector de programa)
  await registrar(ctx, gimenez, {
    anio: '1',
    desde: '2026-11-12',
    estado: 'PENDIENTE',
    valores: general('Consultas', '7'),
  });
  await registrar(ctx, gimenezBasica, {
    anio: '4',
    desde: '2026-05-20',
    estado: 'VALIDADO',
    revisor: 'sosa',
    valores: general('Práctica', 'Biopsia de médula ósea', 'Asistente'),
  });
  await registrar(ctx, ibarraBasica, {
    anio: '4',
    desde: '2025-04-15',
    estado: 'VALIDADO',
    revisor: 'sosa',
    valores: general('Práctica', 'Ecocardiograma transtorácico'),
  });

  // ---------------------------------------------------------------- Evaluaciones (turnos 2026)
  const cerrada = (
    anio: string,
    turno: string,
    evaluador: string,
    letras: string[],
    envio: string,
    conformidad: string,
  ) => ({
    anio,
    turno,
    evaluador,
    letras,
    estado: 'EVALUACION_CERRADA' as const,
    realizados: [true, true] as [boolean, boolean],
    envio,
    conformidad,
    observacion: 'Estoy de acuerdo con la evaluación.',
  });

  // Castro: en 2026 (R1) lo evaluó Clínica Médica; en noviembre (R2) le toca a Terapia Intensiva
  await evaluar(
    ctx,
    castro,
    cerrada(
      '1',
      'RESIDENCIAS|1',
      'sosa',
      ['C', 'C', 'D', 'C', 'C', 'D', 'D', 'C'],
      '2026-03-10',
      '2026-03-14',
    ),
  );
  await evaluar(
    ctx,
    castro,
    cerrada(
      '1',
      'RESIDENCIAS|2',
      'sosa',
      ['C', 'D', 'D', 'C', 'D', 'D', 'D', 'C'],
      '2026-06-02',
      '2026-06-05',
    ),
  );
  await evaluar(
    ctx,
    castro,
    cerrada(
      '1',
      'RESIDENCIAS|3',
      'sosa',
      ['D', 'D', 'D', 'D', 'D', 'E', 'D', 'C'],
      '2026-08-25',
      '2026-08-28',
    ),
  );
  await evaluar(ctx, castro, {
    anio: '2',
    turno: 'RESIDENCIAS|4',
    estado: 'NO_CARGADA',
    evaluador: 'rios',
    letras: ['D', 'C', 'D'],
  });

  // Domínguez (R2 en el primer semestre, R3 desde septiembre)
  await evaluar(
    ctx,
    dominguez,
    cerrada(
      '2',
      'RESIDENCIAS|1',
      'sosa',
      ['D', 'D', 'C', 'D', 'C', 'E', 'E', 'D'],
      '2026-03-11',
      '2026-03-12',
    ),
  );
  await evaluar(
    ctx,
    dominguez,
    cerrada(
      '2',
      'RESIDENCIAS|2',
      'sosa',
      ['D', 'D', 'D', 'D', 'D', 'E', 'E', 'D'],
      '2026-06-03',
      '2026-06-08',
    ),
  );
  await evaluar(
    ctx,
    dominguez,
    cerrada(
      '2',
      'RESIDENCIAS|3',
      'sosa',
      ['E', 'D', 'D', 'D', 'D', 'E', 'E', 'D'],
      '2026-08-26',
      '2026-08-27',
    ),
  );
  await evaluar(ctx, dominguez, {
    anio: '3',
    turno: 'RESIDENCIAS|4',
    estado: 'DOCENTE_CARGO_EVALUACION',
    evaluador: 'sosa',
    letras: ['E', 'E', 'D', 'D', 'E', 'E', 'E', 'D'],
    realizados: [true, false],
    envio: '2026-11-20',
  });

  // Herrera: una evaluación de agosto enviada y todavía sin conformidad
  await evaluar(
    ctx,
    herrera,
    cerrada(
      '1',
      'RESIDENCIAS|1',
      'sosa',
      ['B', 'C', 'C', 'B', 'C', 'C', 'C', 'B'],
      '2026-03-11',
      '2026-03-16',
    ),
  );
  await evaluar(
    ctx,
    herrera,
    cerrada(
      '1',
      'RESIDENCIAS|2',
      'sosa',
      ['C', 'C', 'C', 'C', 'C', 'D', 'C', 'C'],
      '2026-06-04',
      '2026-06-04',
    ),
  );
  await evaluar(ctx, herrera, {
    anio: '1',
    turno: 'RESIDENCIAS|3',
    estado: 'DOCENTE_CARGO_EVALUACION',
    evaluador: 'sosa',
    letras: ['C', 'D', 'C', 'C', 'D', 'D', 'C', 'C'],
    realizados: [true, true],
    envio: '2026-08-29',
  });

  // Benítez: R1 de Cardiología (hace el primer año en Clínica Médica)
  await evaluar(ctx, benitez, {
    anio: '1',
    turno: 'RESIDENCIAS|4',
    estado: 'DOCENTE_CARGO_EVALUACION',
    evaluador: 'sosa',
    letras: ['C', 'C', 'C', 'D', 'C', 'D', 'D', 'C'],
    realizados: [true, true],
    envio: '2026-11-21',
  });

  // Fernández y Aguirre: historial cerrado
  await evaluar(
    ctx,
    fernandez,
    cerrada(
      '1',
      'RESIDENCIAS|2',
      'varela',
      ['C', 'C', 'D', 'C', 'C', 'D', 'C', 'C'],
      '2026-06-10',
      '2026-06-11',
    ),
  );
  await evaluar(
    ctx,
    fernandez,
    cerrada(
      '1',
      'RESIDENCIAS|3',
      'varela',
      ['D', 'C', 'D', 'C', 'D', 'D', 'D', 'C'],
      '2026-08-24',
      '2026-08-26',
    ),
  );
  await evaluar(
    ctx,
    aguirre,
    cerrada(
      '4',
      'RESIDENCIAS|3',
      'sosa',
      ['E', 'E', 'E', 'E', 'D', 'E', 'E', 'E'],
      '2026-08-20',
      '2026-08-21',
    ),
  );
  await evaluar(
    ctx,
    aguirre,
    cerrada(
      '4',
      'RESIDENCIAS|1',
      'sosa',
      ['D', 'E', 'D', 'E', 'D', 'E', 'E', 'D'],
      '2026-03-09',
      '2026-03-10',
    ),
  );
  await evaluar(
    ctx,
    aguirre,
    cerrada(
      '4',
      'RESIDENCIAS|2',
      'sosa',
      ['E', 'E', 'D', 'E', 'D', 'E', 'E', 'E'],
      '2026-06-01',
      '2026-06-02',
    ),
  );

  // Giménez: último año de Clínica Médica (egresó en agosto), con todas sus evaluaciones cerradas
  for (const [turno, envio, conformidad] of [
    ['RESIDENCIAS|1', '2026-03-12', '2026-03-13'],
    ['RESIDENCIAS|2', '2026-06-05', '2026-06-06'],
    ['RESIDENCIAS|3', '2026-08-24', '2026-08-25'],
  ] as const) {
    await evaluar(
      ctx,
      gimenezBasica,
      cerrada('4', turno, 'sosa', ['D', 'D', 'E', 'D', 'D', 'E', 'D', 'D'], envio, conformidad),
    );
  }
  // Fernández (Oftalmología) adeuda la de febrero: Varela tiene que cargarla antes que la de noviembre

  // ---------------------------------------------------------------- Actividades académicas
  await actividad(ctx, dominguez, 0, 3, {
    fecha: '2026-10-08',
    titulo: 'Congreso Argentino de Medicina Interna (demo)',
    lugar: 'Ciudad Autónoma de Buenos Aires',
  });
  await actividad(ctx, dominguez, 1, 4, {
    fecha: '2026-11-05',
    titulo: 'Ateneo central de Clínica Médica',
    lugar: 'Aula magna',
  });
  await actividad(ctx, castro, 3, 1, {
    fecha: '2026-09-26',
    titulo: 'Curso de ventilación mecánica (demo)',
    lugar: 'Hospital Universitario Demo',
  });
  await actividad(ctx, benitez, 4, 1, {
    fecha: '2026-10-15',
    titulo: 'Clase de electrocardiografía básica',
    lugar: 'Servicio de Cardiología',
  });
  await actividad(ctx, ibarraBasica, 0, 2, {
    fecha: '2025-05-22',
    titulo: 'Jornadas de imágenes cardíacas (demo)',
    lugar: 'Rosario',
  });

  // ---------------------------------------------------------------- Constancias
  await emitirConstancia(ctx, ibarraBasica, 'ibarra', '2025-09-05');
  await emitirConstancia(ctx, dominguez, 'dominguez', '2026-10-01');
  await emitirConstancia(ctx, gimenezBasica, 'admin', '2026-09-03');

  // ---------------------------------------------------------------- Fichas de privilegios (ciclo 2026-2027)
  // Oftalmología queda sin fichas: su matriz está en BORRADOR hasta que el docente la valide.
  await ficha(ctx, dominguez, '3', '2026-09-14');
  await ficha(ctx, herrera, '2');
  await ficha(ctx, aguirre, 'JR', '2026-09-12');
  await ficha(ctx, benitez, '1', '2026-09-18'); // columna R1 de la matriz de Clínica Médica
  await ficha(ctx, gimenez, '1');
  await ficha(ctx, ibarra, '2', '2026-09-20');
  await ficha(ctx, juarez, '1');

  await ficha(ctx, castro, '2', '2026-09-16');
}
