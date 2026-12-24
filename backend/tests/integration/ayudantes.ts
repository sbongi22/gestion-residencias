import request from 'supertest';
import { crearApp, type OpcionesApp } from '../../src/app';
import { crearPrismaClient } from '../../src/shared/prisma';

export const PASSWORD_DEMO = process.env.SEED_PASSWORD_DEMO ?? 'Demo2026!';

/** Documentos de los usuarios demo del seed. */
export const DNI = {
  admin: '90000001',
  sosa: '90000011',
  rios: '90000012',
  varela: '90000013',
  aguirre: '90000021',
  benitez: '90000031',
  castro: '90000032',
  dominguez: '90000033',
  herrera: '90000034',
  fernandez: '90000035',
  gimenez: '90000036',
  ibarra: '90000041',
};

export const prisma = crearPrismaClient(process.env.DATABASE_URL_TEST!);

export function crearAppDePrueba(extra: Partial<OpcionesApp> = {}) {
  return crearApp({
    prisma,
    corsOrigenes: ['http://localhost:4200'],
    jwtSecreto: process.env.JWT_SECRET!,
    urlFrontend: 'http://localhost:4200',
    mostrarCorreosEnConsola: false,
    limiteIntentos: 1000,
    ...extra,
  });
}

export async function login(app: Parameters<typeof request>[0], documento: string, password = PASSWORD_DEMO) {
  const res = await request(app).post('/api/auth/login').send({ documento, password });
  if (res.status !== 200)
    throw new Error(`Login de ${documento} falló: ${res.status} ${JSON.stringify(res.body)}`);
  return `Bearer ${res.body.token as string}`;
}

/** DNI de prueba que no choca con los del seed ni entre tests. */
let contador = 0;
export function dniNuevo(): string {
  contador += 1;
  return String(80_000_000 + (((Date.now() % 100_000) * 10 + contador) % 9_999_999));
}

export function datosUsuario(dni: string, extra: Record<string, unknown> = {}) {
  return {
    tipoDocumento: 'DNI',
    numeroDocumento: dni,
    apellidos: 'Prueba',
    nombres: 'Persona',
    genero: 'FEMENINO',
    tratamiento: 'Dra.',
    matriculaNacional: null,
    fechaNacimiento: '1995-05-10',
    nacionalidad: 'Argentina',
    email: `prueba${dni}@ejemplo.com`,
    telefono: null,
    // Por defecto docente: los residentes se crean con su programa (ver altaResidente en los tests).
    roles: ['DOCENTE'],
    rolPrincipal: 'DOCENTE',
    ...extra,
  };
}

/**
 * El seed no tiene a nadie con dos perfiles. Las reglas del jefe de residentes que además es docente
 * (evalúa a los de su programa, no valida registros ni matrices) se prueban dándole el perfil a Aguirre
 * (JR de Clínica Médica) durante la suite y sacándoselo al final.
 */
export async function darPerfilDocenteAlJefe(): Promise<void> {
  const aguirre = await prisma.usuario.findUniqueOrThrow({ where: { numeroDocumento: DNI.aguirre } });
  const clinica = await prisma.programa.findFirstOrThrow({
    where: { nombre: 'Clínica Médica', tipo: 'RESIDENCIA_BASICA' },
  });
  await prisma.usuarioRol.upsert({
    where: { usuarioId_rol: { usuarioId: aguirre.id, rol: 'DOCENTE' } },
    update: {},
    create: { usuarioId: aguirre.id, rol: 'DOCENTE' },
  });
  await prisma.programaDocente.upsert({
    where: { programaId_docenteId: { programaId: clinica.id, docenteId: aguirre.id } },
    update: {},
    create: { programaId: clinica.id, docenteId: aguirre.id },
  });
}

export async function quitarPerfilDocenteAlJefe(): Promise<void> {
  const aguirre = await prisma.usuario.findUniqueOrThrow({ where: { numeroDocumento: DNI.aguirre } });
  await prisma.programaDocente.deleteMany({ where: { docenteId: aguirre.id } });
  await prisma.usuarioRol.deleteMany({ where: { usuarioId: aguirre.id, rol: 'DOCENTE' } });
  await prisma.usuario.update({ where: { id: aguirre.id }, data: { ultimoRolActivo: null } });
}
