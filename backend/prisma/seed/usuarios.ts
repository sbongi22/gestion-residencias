import bcrypt from 'bcryptjs';
import { fecha } from '../../src/shared/domain/fechas';
import { clavePrograma, type ContextoSeed } from './contexto';
import { USUARIOS_DEMO } from './datos/usuarios-demo';

export async function cargarUsuarios(ctx: ContextoSeed, passwordDemo: string): Promise<void> {
  const passwordHash = await bcrypt.hash(passwordDemo, 10);
  const activadoEn = new Date('2026-08-20T12:00:00Z');

  for (const u of USUARIOS_DEMO) {
    const creado = await ctx.prisma.usuario.create({
      data: {
        tipoDocumento: 'DNI',
        numeroDocumento: u.numeroDocumento,
        apellidos: u.apellidos,
        nombres: u.nombres,
        genero: u.genero,
        tratamiento: u.tratamiento,
        matriculaNacional: u.matriculaNacional ?? null,
        fechaNacimiento: fecha(u.fechaNacimiento),
        nacionalidad: 'Argentina',
        email: `${u.clave}@ejemplo.com`,
        telefono: null,
        passwordHash,
        activadoEn,
        roles: { create: u.roles.map((rol, i) => ({ rol, esPrincipal: i === 0 })) },
      },
    });
    ctx.usuarios.set(u.clave, creado.id);

    for (const nombrePrograma of u.docenteEn ?? []) {
      const programa = ctx.programas.get(clavePrograma(nombrePrograma, 'RESIDENCIA_BASICA'));
      if (!programa) throw new Error(`Programa inexistente para docente: ${nombrePrograma}`);
      await ctx.prisma.programaDocente.create({ data: { programaId: programa.id, docenteId: creado.id } });
    }
  }

  await ctx.prisma.auditoria.create({
    data: {
      accion: 'SEED_CARGA_INICIAL',
      entidad: 'Sistema',
      detalle: { usuarios: USUARIOS_DEMO.length, nota: 'Datos de demostración ficticios' },
    },
  });
}
