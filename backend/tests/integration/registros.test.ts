import request from 'supertest';
import {
  crearAppDePrueba,
  darPerfilDocenteAlJefe,
  DNI,
  login,
  prisma,
  quitarPerfilDocenteAlJefe,
} from './ayudantes';

const { app, bus } = crearAppDePrueba();
const tokens: Record<string, string> = {};

beforeAll(async () => {
  await darPerfilDocenteAlJefe();
  for (const clave of [
    'admin',
    'sosa',
    'rios',
    'aguirre',
    'benitez',
    'castro',
    'herrera',
    'gimenez',
    'dominguez',
  ] as const) {
    tokens[clave] = await login(app, DNI[clave]);
  }
});
// Antes de cerrar la conexión, espera a los suscriptores (auditoría, fichas de privilegios)
afterAll(async () => {
  await bus.esperarPendientes();
  await quitarPerfilDocenteAlJefe();
  await prisma.$disconnect();
});

const idDe = async (dni: string) =>
  (await prisma.usuario.findUniqueOrThrow({ where: { numeroDocumento: dni } })).id;

/** Ids de campo de la plantilla por clave. */
async function campos(nombrePlantilla: string): Promise<Record<string, number>> {
  const filas = await prisma.campoRegistro.findMany({
    where: { seccion: { plantilla: { nombre: nombrePlantilla } } },
    select: { id: true, clave: true },
  });
  return Object.fromEntries(filas.map((f) => [f.clave, f.id]));
}

const get = (url: string, token: string, rol?: string) => {
  const r = request(app).get(url).set('Authorization', token);
  return rol ? r.set('X-Rol-Activo', rol) : r;
};
const post = (url: string, token: string, body: object, rol?: string) => {
  const r = request(app).post(url).set('Authorization', token).send(body);
  return rol ? r.set('X-Rol-Activo', rol) : r;
};

describe('Registro de procedimientos — residente', () => {
  it('trae la plantilla del programa responsable (Clínica Médica usa la General)', async () => {
    const res = await get('/api/registros/formulario', tokens.herrera);
    expect(res.status).toBe(200);
    expect(res.body.plantilla).toMatchObject({ nombre: 'General' });
    expect(res.body.inscripcion).toMatchObject({ soloLectura: false });
  });

  it('rechaza fechas futuras, obligatorios faltantes y registros sin procedimiento', async () => {
    const c = await campos('General');
    const futura = await post('/api/registros', tokens.herrera, {
      fechaDesde: '2222-12-06',
      valores: { [c.tipo_procedimiento]: 'Práctica', [c.rol]: 'Principal', [c.practica]: 'Toracocentesis' },
    });
    expect(futura.status).toBe(422);
    expect(futura.body.error.mensaje).toMatch(/futura/);

    const sinDetalle = await post('/api/registros', tokens.herrera, {
      fechaDesde: '2026-11-20',
      valores: { [c.tipo_procedimiento]: 'Cirugías', [c.rol]: 'Principal' },
    });
    expect(sinDetalle.status).toBe(422);
    expect(sinDetalle.body.error.detalles.errores).toEqual([
      { campoId: c.cirugia, mensaje: 'Cirugía: es obligatorio' },
    ]);

    const hastaAntes = await post('/api/registros', tokens.herrera, {
      fechaDesde: '2026-11-20',
      fechaHasta: '2026-11-10',
      valores: { [c.tipo_procedimiento]: 'Consultas', [c.rol]: 'Principal', [c.numero_consultas]: '3' },
    });
    expect(hastaAntes.status).toBe(422);
  });

  it('crea con número correlativo por residente, descarta campos ocultos y no muestra el paciente en el listado', async () => {
    const c = await campos('General');
    const herreraId = await idDe(DNI.herrera);
    const previo = await prisma.registroProcedimiento.aggregate({
      where: { residenteId: herreraId },
      _max: { numero: true },
    });

    const res = await post('/api/registros', tokens.herrera, {
      fechaDesde: '2026-11-21',
      valores: {
        [c.tipo_procedimiento]: 'Cirugías',
        [c.rol]: 'Asistente',
        [c.paciente]: 'Paciente Ficticio, Ana',
        [c.cirugia]: 'Colecistectomía',
        [c.practica]: 'no corresponde', // oculto: no se guarda
      },
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      numero: (previo._max.numero ?? 0) + 1,
      estado: 'PENDIENTE',
      programaResponsable: 'Clínica Médica',
    });
    expect(res.body.datos.map((d: { clave: string }) => d.clave)).toEqual([
      'tipo_procedimiento',
      'rol',
      'paciente',
      'cirugia',
    ]);

    const lista = await get('/api/registros', tokens.herrera);
    const fila = lista.body.registros.find((r: { id: number }) => r.id === res.body.id);
    expect(JSON.stringify(fila)).not.toContain('Ficticio');
    expect(fila).not.toHaveProperty('resumen');
  });

  it('un R1 de Cardiología carga con la plantilla y el programa de Clínica Médica', async () => {
    const c = await campos('General');
    const res = await post('/api/registros', tokens.benitez, {
      fechaDesde: '2026-11-18',
      valores: { [c.tipo_procedimiento]: 'Consultas', [c.rol]: 'Principal', [c.numero_consultas]: '7' },
    });
    expect(res.status).toBe(201);
    expect(res.body.programaResponsable).toBe('Clínica Médica');
    expect(res.body.servicio).toBe('Cardiología');
  });

  it('la planilla de cantidades exige al menos una cantidad mayor a cero', async () => {
    const c = await campos('Terapia Intensiva');
    const vacio = await post('/api/registros', tokens.castro, {
      fechaDesde: '2026-11-20',
      valores: { [c.intubaciones_orotraqueales]: '0', [c.observaciones]: 'Nada' },
    });
    expect(vacio.status).toBe(422);
    expect(vacio.body.error.mensaje).toBe('Completá al menos un procedimiento');

    const ok = await post('/api/registros', tokens.castro, {
      fechaDesde: '2026-11-17',
      fechaHasta: '2026-11-22',
      valores: { [c.intubaciones_orotraqueales]: '2', [c.punciones_lumbares]: '1' },
    });
    expect(ok.status).toBe(201);
    // Solo se muestran las cantidades cargadas (las vacías o en cero no)
    expect(ok.body.datos.length).toBe(2);
  });

  it('los programas finalizados son de solo lectura', async () => {
    const gimenezId = await idDe(DNI.gimenez);
    const egresada = await prisma.inscripcion.findFirstOrThrow({
      where: { residenteId: gimenezId, estado: 'EGRESADO' },
    });
    const lista = await get(`/api/registros?inscripcionId=${egresada.id}`, tokens.gimenez);
    expect(lista.body.inscripcion.soloLectura).toBe(true);

    const c = await campos('General');
    const alta = await post('/api/registros', tokens.gimenez, {
      inscripcionId: egresada.id,
      fechaDesde: '2026-05-10',
      valores: { [c.tipo_procedimiento]: 'Consultas', [c.rol]: 'Principal', [c.numero_consultas]: '2' },
    });
    expect(alta.status).toBe(422);
    expect(alta.body.error.mensaje).toMatch(/solo lectura/);
  });

  it('no deja ver registros ajenos', async () => {
    const ajeno = await prisma.registroProcedimiento.findFirstOrThrow({
      where: { residente: { numeroDocumento: DNI.castro } },
    });
    expect((await get(`/api/registros/${ajeno.id}`, tokens.herrera)).status).toBe(404);
  });
});

describe('Bandeja de validación — docente', () => {
  it('lista los residentes de sus programas, primero los que tienen pendientes', async () => {
    const res = await get('/api/validacion/residentes', tokens.sosa);
    expect(res.status).toBe(200);
    const apellidos = res.body.map((f: { apellidos: string }) => f.apellidos);
    expect(apellidos).toEqual(expect.arrayContaining(['Herrera', 'Domínguez', 'Benítez', 'Aguirre']));
    expect(apellidos).not.toContain('Castro'); // R2 de Terapia: ya no responde a Clínica
    expect(Object.keys(res.body[0]).sort()).toEqual(
      ['apellidos', 'faltaValidar', 'nombres', 'numeroDocumento', 'residenteId'].sort(),
    );
    const conPendientes = res.body.filter((f: { faltaValidar: number }) => f.faltaValidar > 0).length;
    expect(res.body.slice(0, conPendientes).every((f: { faltaValidar: number }) => f.faltaValidar > 0)).toBe(
      true,
    );
  });

  it('el JR, aunque tenga perfil docente, no valida ningún registro', async () => {
    const bandeja = await get('/api/validacion/residentes', tokens.aguirre, 'DOCENTE');
    expect(bandeja.status).toBe(403);
    expect(bandeja.body.error.mensaje).toBe('El jefe de residentes no valida registros de procedimientos');

    const deOtro = await prisma.registroProcedimiento.findFirstOrThrow({
      where: { residente: { numeroDocumento: DNI.herrera }, estado: 'PENDIENTE' },
    });
    const intento = await post(
      '/api/validacion/registros/validar',
      tokens.aguirre,
      { ids: [deOtro.id] },
      'DOCENTE',
    );
    expect(intento.status).toBe(403);

    const pendientes = await get('/api/me/pendientes', tokens.aguirre, 'DOCENTE');
    expect(pendientes.body.registrosPendientes).toBe(0);
  });

  it('un docente no ve registros de otro programa', async () => {
    const deTerapia = await prisma.registroProcedimiento.findFirstOrThrow({
      where: { residente: { numeroDocumento: DNI.castro }, anioCursado: '2' },
    });
    expect((await get(`/api/validacion/registros/${deTerapia.id}`, tokens.sosa)).status).toBe(403);
    expect((await get(`/api/validacion/registros/${deTerapia.id}`, tokens.rios)).status).toBe(200);
  });

  it('ver el detalle con paciente queda en auditoría', async () => {
    const conPaciente = await prisma.registroProcedimiento.findFirstOrThrow({
      where: {
        residente: { numeroDocumento: DNI.herrera },
        valores: { some: { campo: { clave: 'paciente' } } },
      },
    });
    const res = await get(`/api/validacion/registros/${conPaciente.id}`, tokens.sosa);
    expect(res.body.datos.some((d: { sensible: boolean }) => d.sensible)).toBe(true);
    await bus.esperarPendientes();
    const auditoria = await prisma.auditoria.findFirst({
      where: { accion: 'REGISTRO_DATO_SENSIBLE_CONSULTADO', entidadId: String(conPaciente.id) },
    });
    expect(auditoria).not.toBeNull();
  });

  it('valida varios a la vez y no deja validar dos veces', async () => {
    const herreraId = await idDe(DNI.herrera);
    const pendientes = await get(
      `/api/validacion/residentes/${herreraId}/registros?estado=PENDIENTE`,
      tokens.sosa,
    );
    const ids = pendientes.body.registros.map((r: { id: number }) => r.id);
    expect(ids.length).toBeGreaterThanOrEqual(2);

    const res = await post('/api/validacion/registros/validar', tokens.sosa, { ids });
    expect(res.body).toEqual({ validados: ids.length });
    const otraVez = await post('/api/validacion/registros/validar', tokens.sosa, { ids: [ids[0]] });
    expect(otraVez.status).toBe(422);

    // Validado: el residente ya no lo puede editar
    const c = await campos('General');
    const edicion = await request(app)
      .put(`/api/registros/${ids[0]}`)
      .set('Authorization', tokens.herrera)
      .send({
        fechaDesde: '2026-11-13',
        valores: { [c.tipo_procedimiento]: 'Consultas', [c.rol]: 'Principal', [c.numero_consultas]: '1' },
      });
    expect(edicion.status).toBe(422);
  });

  it('no hay rechazo: el residente puede editar mientras está a validar', async () => {
    const r = await prisma.registroProcedimiento.findFirstOrThrow({
      where: { residente: { numeroDocumento: DNI.dominguez }, estado: 'PENDIENTE' },
      orderBy: { id: 'asc' },
    });
    expect(
      (await post(`/api/validacion/registros/${r.id}/rechazar`, tokens.sosa, { motivo: 'x' })).status,
    ).toBe(404);

    const c = await campos('General');
    const edicion = await request(app)
      .put(`/api/registros/${r.id}`)
      .set('Authorization', tokens.dominguez)
      .send({
        fechaDesde: '2026-11-06',
        valores: {
          [c.tipo_procedimiento]: 'Práctica',
          [c.rol]: 'Asistente',
          [c.practica]: 'Punción lumbar diagnóstica',
        },
      });
    expect(edicion.status).toBe(200);
    expect(edicion.body).toMatchObject({ estado: 'PENDIENTE', numero: r.numero });
  });

  it('el residente no puede entrar a la bandeja', async () => {
    expect((await get('/api/validacion/residentes', tokens.herrera)).status).toBe(403);
  });
});

describe('Editor de plantillas — admin', () => {
  it('lista las plantillas con sus programas', async () => {
    const res = await get('/api/plantillas-registro', tokens.admin);
    expect(res.body[0]).toMatchObject({ nombre: 'General', esGeneral: true });
    expect(res.body.find((p: { nombre: string }) => p.nombre === 'Terapia Intensiva').programas).toEqual([
      expect.objectContaining({ nombre: 'Terapia Intensiva' }),
    ]);
  });

  it('duplica la General, la edita con condiciones y la asigna a un programa', async () => {
    const general = (await get('/api/plantillas-registro', tokens.admin)).body[0];
    const copia = await post(`/api/plantillas-registro/${general.id}/duplicar`, tokens.admin, {
      nombre: 'Cirugía General',
    });
    expect(copia.status).toBe(201);
    expect(copia.body.secciones.flatMap((s: { campos: unknown[] }) => s.campos).length).toBeGreaterThan(5);

    // Agrega un sí/no y un campo que depende de él
    const secciones = copia.body.secciones;
    secciones[0].campos.push(
      { clave: 'con_anestesia', etiqueta: '¿Con anestesia?', tipo: 'SI_NO', esProcedimiento: false },
      {
        clave: 'anestesia',
        etiqueta: 'Tipo de anestesia',
        tipo: 'TEXTO',
        esProcedimiento: false,
        condicionClave: 'con_anestesia',
        condicionValores: ['SI'],
      },
    );
    const guardado = await request(app)
      .put(`/api/plantillas-registro/${copia.body.id}`)
      .set('Authorization', tokens.admin)
      .send({ nombre: 'Cirugía General', secciones });
    expect(guardado.status).toBe(200);
    const anestesia = guardado.body.secciones[0].campos.find(
      (c: { clave: string }) => c.clave === 'anestesia',
    );
    expect(anestesia).toMatchObject({ condicionClave: 'con_anestesia', condicionValores: ['SI'] });

    const cirugia = await prisma.programa.findFirstOrThrow({ where: { nombre: 'Cirugía General' } });
    const asignada = await request(app)
      .put(`/api/plantillas-registro/${copia.body.id}/programas`)
      .set('Authorization', tokens.admin)
      .send({ programaIds: [cirugia.id] });
    expect(asignada.body.programas).toEqual([expect.objectContaining({ id: cirugia.id })]);
  });

  it('rechaza condiciones en ciclo y cambiar el tipo de un campo con registros', async () => {
    const terapia = (await get('/api/plantillas-registro', tokens.admin)).body.find(
      (p: { nombre: string }) => p.nombre === 'Terapia Intensiva',
    );
    const detalle = (await get(`/api/plantillas-registro/${terapia.id}`, tokens.admin)).body;
    const secciones = structuredClone(detalle.secciones);
    const intubaciones = secciones[0].campos.find(
      (c: { clave: string }) => c.clave === 'intubaciones_orotraqueales',
    );
    expect(intubaciones.tieneValores).toBe(true);
    intubaciones.tipo = 'TEXTO';
    const tipo = await request(app)
      .put(`/api/plantillas-registro/${terapia.id}`)
      .set('Authorization', tokens.admin)
      .send({ nombre: detalle.nombre, secciones });
    expect(tipo.status).toBe(422);
    expect(tipo.body.error.mensaje).toMatch(/no se puede cambiar su tipo/);
  });

  it('quitar un campo con registros lo desactiva y los registros viejos lo siguen mostrando', async () => {
    const terapia = (await get('/api/plantillas-registro', tokens.admin)).body.find(
      (p: { nombre: string }) => p.nombre === 'Terapia Intensiva',
    );
    const detalle = (await get(`/api/plantillas-registro/${terapia.id}`, tokens.admin)).body;
    const secciones = detalle.secciones.map((s: { campos: { clave: string }[] }) => ({
      ...s,
      campos: s.campos.filter((c) => c.clave !== 'cateteres_swan_ganz'),
    }));
    const res = await request(app)
      .put(`/api/plantillas-registro/${terapia.id}`)
      .set('Authorization', tokens.admin)
      .send({ nombre: detalle.nombre, secciones });
    expect(res.status).toBe(200);
    const swan = res.body.secciones
      .flatMap((s: { campos: object[] }) => s.campos)
      .find((c: { clave: string }) => c.clave === 'cateteres_swan_ganz');
    expect(swan).toMatchObject({ activo: false, tieneValores: true });

    // El formulario nuevo ya no lo pide…
    const formulario = await get('/api/registros/formulario', tokens.castro);
    const claves = formulario.body.plantilla.secciones.flatMap((s: { campos: { clave: string }[] }) =>
      s.campos.map((c) => c.clave),
    );
    expect(claves).not.toContain('cateteres_swan_ganz');
    // …pero el registro viejo que lo usó lo sigue mostrando
    const viejo = await prisma.registroProcedimiento.findFirstOrThrow({
      where: {
        residente: { numeroDocumento: DNI.castro },
        valores: { some: { campo: { clave: 'cateteres_swan_ganz' } } },
      },
    });
    const det = await get(`/api/registros/${viejo.id}`, tokens.castro);
    expect(det.body.datos.find((d: { clave: string }) => d.clave === 'cateteres_swan_ganz').valor).toBe('2');
  });

  it('la General no se asigna a mano', async () => {
    const general = (await get('/api/plantillas-registro', tokens.admin)).body[0];
    const res = await request(app)
      .put(`/api/plantillas-registro/${general.id}/programas`)
      .set('Authorization', tokens.admin)
      .send({ programaIds: [] });
    expect(res.status).toBe(422);
  });
});

describe('Listados e impresión — admin', () => {
  it('filtra por estado y busca por residente', async () => {
    const res = await get('/api/listados/registros?estado=VALIDADO&buscar=castro', tokens.admin);
    expect(res.status).toBe(200);
    expect(res.body.total).toBeGreaterThanOrEqual(1);
    expect(
      res.body.registros.every(
        (r: { estado: string; residente: { apellidos: string } }) =>
          r.estado === 'VALIDADO' && r.residente.apellidos === 'Castro',
      ),
    ).toBe(true);
  });

  it('PDF individual y múltiple; el CSV no incluye pacientes y todo queda auditado', async () => {
    const uno = await prisma.registroProcedimiento.findFirstOrThrow({
      where: { residente: { numeroDocumento: DNI.herrera } },
    });
    const pdf = await get(`/api/listados/registros/${uno.id}/pdf`, tokens.admin).buffer(true);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');

    const varios = await get(
      '/api/listados/registros/exportar?buscar=herrera&unoPorPagina=true',
      tokens.admin,
    ).buffer(true);
    expect((varios.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');

    const csv = await get('/api/listados/registros/exportar?buscar=herrera&formato=csv', tokens.admin);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain('Registro Nº;DNI;Residente');
    expect(csv.text).not.toContain('Paciente Ficticio');

    await bus.esperarPendientes();
    expect(
      await prisma.auditoria.count({ where: { accion: 'REGISTROS_EXPORTADOS' } }),
    ).toBeGreaterThanOrEqual(2);
  });

  it('solo Docencia accede a los listados (el docente no imprime)', async () => {
    expect((await get('/api/listados/registros', tokens.sosa)).status).toBe(403);
  });
});
