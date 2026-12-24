import request from 'supertest';
import { crearAppDePrueba, DNI, dniNuevo, login, prisma } from './ayudantes';

const { app, bus } = crearAppDePrueba();
let admin: string;

beforeAll(async () => {
  admin = await login(app, DNI.admin);
});
// Antes de cerrar la conexión, espera a los suscriptores (auditoría, fichas de privilegios)
afterAll(async () => {
  await bus.esperarPendientes();
  await prisma.$disconnect();
});

const ENCABEZADO =
  'ESPECIALIDAD;CARGO;APELLIDOS Y NOMBRES;DNI;MN;PF;CUIL;FECHA DE NACIMIENTO;;CORREO ELECTRÓNICO;TELEFÓNO;GÉNERO';

describe('Importación de la nómina (CSV)', () => {
  const [a, b, c] = [dniNuevo(), dniNuevo(), dniNuevo()];
  const csv = [
    ENCABEZADO,
    `Clínica Médica;R2;Perez, Juan Ignacio;${a};160123;;;01/02/1998;;juan.perez.${a}@ejemplo.com;11 5555 0000;M`,
    `CARDIOLOGIA;R1;Mendez, Victoria;${b};;;;15/07/1999;;vmendez.${b}@ejemplo.com;;F`,
    `Nutrición;1°;Flores, Lucia Jazmin;${c};;;;03/03/1993;;lflores.${c}@ejemplo.com;;F`,
    `Clínica Médica;R1;Benítez, Lucía;${DNI.benitez};;;;09/01/2000;;benitez@ejemplo.com;;F`,
    `Pediatría;R9;Sin, Año;${dniNuevo()};;;;09/01/2000;;sin@ejemplo.com;;F`,
  ].join('\n');

  it('la vista previa no guarda nada y explica cada fila', async () => {
    const res = await request(app)
      .post('/api/usuarios/importacion/analisis')
      .set('Authorization', admin)
      .send({ contenido: csv });
    expect(res.status).toBe(200);
    expect(res.body.resumen).toEqual({ total: 5, listas: 3, conError: 1, existentes: 1 });
    expect(res.body.filas[1]).toMatchObject({
      programa: { nombre: 'Cardiología' },
      etiquetaAnio: 'R1',
      fechaInicio: '2026-09-01',
    });
    expect(res.body.filas[4].errores).toEqual(['Cargo: Pediatría no tiene R9']);
    expect(await prisma.usuario.count({ where: { numeroDocumento: a } })).toBe(0);
  });

  it('importa las filas listas con su programa, y una segunda vez no duplica', async () => {
    const res = await request(app)
      .post('/api/usuarios/importacion')
      .set('Authorization', admin)
      .send({ contenido: csv });
    expect(res.status).toBe(201);
    expect(res.body.creados).toBe(3);

    const perez = await prisma.usuario.findUniqueOrThrow({
      where: { numeroDocumento: a },
      include: { roles: true, inscripciones: { include: { programa: true } } },
    });
    expect(perez).toMatchObject({
      apellidos: 'Perez',
      tratamiento: 'Dr.',
      matriculaNacional: '160123',
      activadoEn: null,
    });
    expect(perez.roles.map((r) => r.rol)).toEqual(['RESIDENTE']);
    expect(perez.inscripciones[0]).toMatchObject({
      anioActual: '2',
      estado: 'ACTIVA',
      programa: { nombre: 'Clínica Médica' },
    });

    const otraVez = await request(app)
      .post('/api/usuarios/importacion/analisis')
      .set('Authorization', admin)
      .send({ contenido: csv });
    expect(otraVez.body.resumen).toMatchObject({ listas: 0, existentes: 4 });
  });

  it('solo el admin puede importar', async () => {
    const res = await request(app)
      .post('/api/usuarios/importacion/analisis')
      .set('Authorization', await login(app, DNI.sosa))
      .send({ contenido: csv });
    expect(res.status).toBe(403);
  });
});
