-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Rol" AS ENUM ('ADMIN', 'DOCENTE', 'RESIDENTE');

-- CreateEnum
CREATE TYPE "Genero" AS ENUM ('FEMENINO', 'MASCULINO');

-- CreateEnum
CREATE TYPE "TipoDocumento" AS ENUM ('DNI', 'PASAPORTE', 'OTRO');

-- CreateEnum
CREATE TYPE "TipoTokenAcceso" AS ENUM ('ACTIVACION', 'RECUPERACION');

-- CreateEnum
CREATE TYPE "TipoPrograma" AS ENUM ('RESIDENCIA_BASICA', 'RESIDENCIA_POSTBASICA', 'FELLOWSHIP');

-- CreateEnum
CREATE TYPE "EstadoInscripcion" AS ENUM ('ACTIVA', 'EGRESADO', 'BAJA');

-- CreateEnum
CREATE TYPE "EstadoCiclo" AS ENUM ('EN_PREPARACION', 'ACTIVO', 'CERRADO');

-- CreateEnum
CREATE TYPE "EstiloPlantilla" AS ENUM ('CANTIDADES', 'UN_PROCEDIMIENTO');

-- CreateEnum
CREATE TYPE "TipoCampo" AS ENUM ('NUMERO', 'TEXTO', 'TEXTO_LARGO', 'DESPLEGABLE', 'SI_NO');

-- CreateEnum
CREATE TYPE "EstadoRegistro" AS ENUM ('PENDIENTE', 'VALIDADO', 'RECHAZADO');

-- CreateEnum
CREATE TYPE "TipoCriterio" AS ENUM ('ESCALA', 'REALIZADO');

-- CreateEnum
CREATE TYPE "AlcanceTurno" AS ENUM ('RESIDENCIAS', 'FELLOWSHIPS');

-- CreateEnum
CREATE TYPE "EstadoEvaluacion" AS ENUM ('NO_CARGADA', 'DOCENTE_CARGO_EVALUACION', 'EVALUACION_CERRADA');

-- CreateEnum
CREATE TYPE "EstadoMatriz" AS ENUM ('BORRADOR', 'VALIDADA');

-- CreateEnum
CREATE TYPE "EstadoFicha" AS ENUM ('PENDIENTE_FIRMA', 'FIRMADA', 'REEMPLAZADA');

-- CreateEnum
CREATE TYPE "FormatoFecha" AS ENUM ('LETRAS', 'NUMERICO');

-- CreateTable
CREATE TABLE "usuario" (
    "id" SERIAL NOT NULL,
    "tipoDocumento" "TipoDocumento" NOT NULL,
    "numeroDocumento" TEXT NOT NULL,
    "apellidos" TEXT NOT NULL,
    "nombres" TEXT NOT NULL,
    "apellidoElegido" TEXT,
    "nombreElegido" TEXT,
    "genero" "Genero" NOT NULL,
    "tratamiento" TEXT NOT NULL,
    "matriculaNacional" TEXT,
    "fechaNacimiento" DATE NOT NULL,
    "nacionalidad" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "telefono" TEXT,
    "foto" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "passwordHash" TEXT,
    "activadoEn" TIMESTAMP(3),
    "ultimoAcceso" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usuario_rol" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "rol" "Rol" NOT NULL,
    "esPrincipal" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "usuario_rol_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "token_acceso" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "tipo" "TipoTokenAcceso" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiraEn" TIMESTAMP(3) NOT NULL,
    "usadoEn" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "token_acceso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "programa" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" "TipoPrograma" NOT NULL,
    "duracionAnios" INTEGER NOT NULL,
    "tieneJefeResidentes" BOOLEAN NOT NULL DEFAULT false,
    "servicio" TEXT,
    "programaBaseId" INTEGER,
    "aniosEnProgramaBase" INTEGER NOT NULL DEFAULT 1,
    "denominacionConstancia" TEXT NOT NULL,
    "plantillaRegistroId" INTEGER,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "programa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "programa_docente" (
    "programaId" INTEGER NOT NULL,
    "docenteId" INTEGER NOT NULL,
    "desde" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "programa_docente_pkey" PRIMARY KEY ("programaId","docenteId")
);

-- CreateTable
CREATE TABLE "ciclo_lectivo" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "fechaInicio" DATE NOT NULL,
    "fechaFin" DATE NOT NULL,
    "estado" "EstadoCiclo" NOT NULL DEFAULT 'EN_PREPARACION',
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cerradoEn" TIMESTAMP(3),

    CONSTRAINT "ciclo_lectivo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inscripcion" (
    "id" SERIAL NOT NULL,
    "residenteId" INTEGER NOT NULL,
    "programaId" INTEGER NOT NULL,
    "cicloIngresoId" INTEGER,
    "cohorte" INTEGER NOT NULL,
    "fechaInicio" DATE NOT NULL,
    "fechaFinPrevista" DATE NOT NULL,
    "fechaFinReal" DATE,
    "anioActual" TEXT NOT NULL,
    "estado" "EstadoInscripcion" NOT NULL DEFAULT 'ACTIVA',
    "motivoBaja" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inscripcion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plantilla_registro" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "estilo" "EstiloPlantilla" NOT NULL,
    "esGeneral" BOOLEAN NOT NULL DEFAULT false,
    "duplicadaDeId" INTEGER,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plantilla_registro_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seccion_registro" (
    "id" SERIAL NOT NULL,
    "plantillaId" INTEGER NOT NULL,
    "titulo" TEXT NOT NULL,
    "orden" INTEGER NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "seccion_registro_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campo_registro" (
    "id" SERIAL NOT NULL,
    "seccionId" INTEGER NOT NULL,
    "clave" TEXT NOT NULL,
    "etiqueta" TEXT NOT NULL,
    "tipo" "TipoCampo" NOT NULL,
    "obligatorio" BOOLEAN NOT NULL DEFAULT false,
    "sensible" BOOLEAN NOT NULL DEFAULT false,
    "esProcedimiento" BOOLEAN NOT NULL DEFAULT true,
    "mostrarEnListado" BOOLEAN NOT NULL DEFAULT false,
    "ayuda" TEXT,
    "opciones" JSONB,
    "orden" INTEGER NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "condicionCampoId" INTEGER,
    "condicionValores" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campo_registro_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registro_procedimiento" (
    "id" SERIAL NOT NULL,
    "residenteId" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "inscripcionId" INTEGER NOT NULL,
    "plantillaId" INTEGER NOT NULL,
    "programaResponsableId" INTEGER NOT NULL,
    "anioCursado" TEXT NOT NULL,
    "fechaDesde" DATE NOT NULL,
    "fechaHasta" DATE,
    "estado" "EstadoRegistro" NOT NULL DEFAULT 'PENDIENTE',
    "revisadoPorId" INTEGER,
    "fechaRevision" TIMESTAMP(3),
    "motivoRechazo" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "registro_procedimiento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "valor_registro" (
    "id" SERIAL NOT NULL,
    "registroId" INTEGER NOT NULL,
    "campoId" INTEGER NOT NULL,
    "valor" TEXT NOT NULL,

    CONSTRAINT "valor_registro_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tipo_actividad" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "tipo_actividad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tipo_asistencia" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "esPorDefecto" BOOLEAN NOT NULL DEFAULT false,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "tipo_asistencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "actividad_academica" (
    "id" SERIAL NOT NULL,
    "inscripcionId" INTEGER NOT NULL,
    "tipoActividadId" INTEGER NOT NULL,
    "tipoAsistenciaId" INTEGER NOT NULL,
    "fechaEvento" DATE NOT NULL,
    "titulo" TEXT,
    "lugar" TEXT,
    "comentarios" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "actividad_academica_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plantilla_evaluacion" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plantilla_evaluacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "criterio_evaluacion" (
    "id" SERIAL NOT NULL,
    "plantillaId" INTEGER NOT NULL,
    "numero" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "tipo" "TipoCriterio" NOT NULL,
    "orden" INTEGER NOT NULL,

    CONSTRAINT "criterio_evaluacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "opcion_criterio" (
    "id" SERIAL NOT NULL,
    "criterioId" INTEGER NOT NULL,
    "letra" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "puntos" INTEGER NOT NULL,

    CONSTRAINT "opcion_criterio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "periodo_evaluacion" (
    "id" SERIAL NOT NULL,
    "numero" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,
    "anioAcademico" INTEGER NOT NULL,
    "alcance" "AlcanceTurno" NOT NULL,
    "fechaInicio" DATE NOT NULL,
    "fechaFin" DATE NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "periodo_evaluacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evaluacion" (
    "id" SERIAL NOT NULL,
    "inscripcionId" INTEGER NOT NULL,
    "periodoId" INTEGER NOT NULL,
    "plantillaId" INTEGER NOT NULL,
    "programaResponsableId" INTEGER NOT NULL,
    "evaluadorId" INTEGER,
    "anioCursado" TEXT NOT NULL,
    "fortalezas" TEXT,
    "debilidades" TEXT,
    "planMejoras" TEXT,
    "observacionResidente" TEXT,
    "puntajeTotal" INTEGER,
    "estado" "EstadoEvaluacion" NOT NULL DEFAULT 'NO_CARGADA',
    "fechaEnvio" TIMESTAMP(3),
    "fechaConformidad" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "evaluacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "respuesta_criterio" (
    "id" SERIAL NOT NULL,
    "evaluacionId" INTEGER NOT NULL,
    "criterioId" INTEGER NOT NULL,
    "opcionId" INTEGER,
    "realizado" BOOLEAN,

    CONSTRAINT "respuesta_criterio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reapertura_evaluacion" (
    "id" SERIAL NOT NULL,
    "evaluacionId" INTEGER NOT NULL,
    "habilitadaPorId" INTEGER NOT NULL,
    "motivo" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reapertura_evaluacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "constancia" (
    "id" SERIAL NOT NULL,
    "residenteId" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "inscripcionId" INTEGER NOT NULL,
    "emitidaPorId" INTEGER NOT NULL,
    "fechaEmision" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "contenido" TEXT NOT NULL,

    CONSTRAINT "constancia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "configuracion_institucional" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "nombreInstitucion" TEXT NOT NULL DEFAULT 'Hospital Universitario Demo',
    "nombreDepartamento" TEXT NOT NULL DEFAULT 'Departamento de Docencia',
    "ciudadEmision" TEXT NOT NULL DEFAULT 'Buenos Aires',
    "nombreJefeDocencia" TEXT NOT NULL,
    "cargoJefeDocencia" TEXT NOT NULL DEFAULT 'Jefe del Departamento de Docencia',
    "firmaJefeDocenciaPath" TEXT,
    "logoPrincipalPath" TEXT NOT NULL DEFAULT 'assets/logo.png',
    "logoAcreditacionPath" TEXT NOT NULL DEFAULT 'assets/logo-encabezado.png',
    "piePaginaTexto" TEXT NOT NULL,
    "formatoFechaConstancia" "FormatoFecha" NOT NULL DEFAULT 'LETRAS',
    "plantillaConstancia" TEXT NOT NULL,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "configuracion_institucional_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matriz_privilegios" (
    "id" SERIAL NOT NULL,
    "programaId" INTEGER NOT NULL,
    "cicloId" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "estado" "EstadoMatriz" NOT NULL DEFAULT 'BORRADOR',
    "anios" TEXT[],
    "duracionTexto" TEXT,
    "archivoOrigen" TEXT,
    "notasImportacion" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "copiadaDeId" INTEGER,
    "validadaPorId" INTEGER,
    "fechaValidacion" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "matriz_privilegios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seccion_privilegios" (
    "id" SERIAL NOT NULL,
    "matrizId" INTEGER NOT NULL,
    "titulo" TEXT NOT NULL,
    "orden" INTEGER NOT NULL,

    CONSTRAINT "seccion_privilegios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "privilegio" (
    "id" SERIAL NOT NULL,
    "seccionId" INTEGER NOT NULL,
    "texto" TEXT NOT NULL,
    "subgrupo" TEXT,
    "orden" INTEGER NOT NULL,

    CONSTRAINT "privilegio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nivel_privilegio" (
    "id" SERIAL NOT NULL,
    "privilegioId" INTEGER NOT NULL,
    "anio" TEXT NOT NULL,
    "valor" TEXT NOT NULL,

    CONSTRAINT "nivel_privilegio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ficha_privilegios" (
    "id" SERIAL NOT NULL,
    "inscripcionId" INTEGER NOT NULL,
    "cicloId" INTEGER NOT NULL,
    "anioCursado" TEXT NOT NULL,
    "matrizOrigenId" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "estado" "EstadoFicha" NOT NULL DEFAULT 'PENDIENTE_FIRMA',
    "reemplazaAId" INTEGER,
    "creadaPorId" INTEGER,
    "motivoCambio" TEXT,
    "aceptoTerminos" BOOLEAN NOT NULL DEFAULT false,
    "comentarioResidente" TEXT,
    "fechaFirma" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ficha_privilegios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item_ficha_privilegios" (
    "id" SERIAL NOT NULL,
    "fichaId" INTEGER NOT NULL,
    "seccion" TEXT NOT NULL,
    "subgrupo" TEXT,
    "texto" TEXT NOT NULL,
    "nivel" TEXT NOT NULL,
    "nivelGeneral" TEXT NOT NULL,
    "modificado" BOOLEAN NOT NULL DEFAULT false,
    "orden" INTEGER NOT NULL,

    CONSTRAINT "item_ficha_privilegios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "correo_enviado" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER,
    "para" TEXT NOT NULL,
    "asunto" TEXT NOT NULL,
    "cuerpoTexto" TEXT NOT NULL,
    "cuerpoHtml" TEXT,
    "enlace" TEXT,
    "transporte" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "correo_enviado_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auditoria" (
    "id" BIGSERIAL NOT NULL,
    "usuarioId" INTEGER,
    "rolActivo" "Rol",
    "accion" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidadId" TEXT,
    "detalle" JSONB,
    "ip" TEXT,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuario_numeroDocumento_key" ON "usuario"("numeroDocumento");

-- CreateIndex
CREATE INDEX "usuario_email_idx" ON "usuario"("email");

-- CreateIndex
CREATE INDEX "usuario_apellidos_nombres_idx" ON "usuario"("apellidos", "nombres");

-- CreateIndex
CREATE UNIQUE INDEX "usuario_rol_usuarioId_rol_key" ON "usuario_rol"("usuarioId", "rol");

-- CreateIndex
CREATE UNIQUE INDEX "usuario_rol_principal_unico" ON "usuario_rol"("usuarioId") WHERE ("esPrincipal");

-- CreateIndex
CREATE UNIQUE INDEX "token_acceso_tokenHash_key" ON "token_acceso"("tokenHash");

-- CreateIndex
CREATE INDEX "token_acceso_usuarioId_tipo_idx" ON "token_acceso"("usuarioId", "tipo");

-- CreateIndex
CREATE UNIQUE INDEX "programa_nombre_tipo_key" ON "programa"("nombre", "tipo");

-- CreateIndex
CREATE INDEX "programa_docente_docenteId_idx" ON "programa_docente"("docenteId");

-- CreateIndex
CREATE UNIQUE INDEX "ciclo_lectivo_nombre_key" ON "ciclo_lectivo"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "ciclo_lectivo_activo_unico" ON "ciclo_lectivo"("estado") WHERE (estado = 'ACTIVO');

-- CreateIndex
CREATE INDEX "inscripcion_residenteId_idx" ON "inscripcion"("residenteId");

-- CreateIndex
CREATE INDEX "inscripcion_programaId_estado_idx" ON "inscripcion"("programaId", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "inscripcion_activa_unica" ON "inscripcion"("residenteId") WHERE (estado = 'ACTIVA');

-- CreateIndex
CREATE UNIQUE INDEX "plantilla_registro_nombre_key" ON "plantilla_registro"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "plantilla_registro_general_unica" ON "plantilla_registro"("esGeneral") WHERE ("esGeneral");

-- CreateIndex
CREATE INDEX "seccion_registro_plantillaId_orden_idx" ON "seccion_registro"("plantillaId", "orden");

-- CreateIndex
CREATE INDEX "campo_registro_seccionId_orden_idx" ON "campo_registro"("seccionId", "orden");

-- CreateIndex
CREATE UNIQUE INDEX "campo_registro_seccionId_clave_key" ON "campo_registro"("seccionId", "clave");

-- CreateIndex
CREATE INDEX "registro_procedimiento_inscripcionId_estado_idx" ON "registro_procedimiento"("inscripcionId", "estado");

-- CreateIndex
CREATE INDEX "registro_procedimiento_programaResponsableId_estado_idx" ON "registro_procedimiento"("programaResponsableId", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "registro_procedimiento_residenteId_numero_key" ON "registro_procedimiento"("residenteId", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "valor_registro_registroId_campoId_key" ON "valor_registro"("registroId", "campoId");

-- CreateIndex
CREATE UNIQUE INDEX "tipo_actividad_nombre_key" ON "tipo_actividad"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "tipo_asistencia_nombre_key" ON "tipo_asistencia"("nombre");

-- CreateIndex
CREATE INDEX "actividad_academica_inscripcionId_fechaEvento_idx" ON "actividad_academica"("inscripcionId", "fechaEvento");

-- CreateIndex
CREATE UNIQUE INDEX "plantilla_evaluacion_nombre_version_key" ON "plantilla_evaluacion"("nombre", "version");

-- CreateIndex
CREATE UNIQUE INDEX "criterio_evaluacion_plantillaId_numero_key" ON "criterio_evaluacion"("plantillaId", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "opcion_criterio_criterioId_letra_key" ON "opcion_criterio"("criterioId", "letra");

-- CreateIndex
CREATE INDEX "periodo_evaluacion_fechaInicio_fechaFin_idx" ON "periodo_evaluacion"("fechaInicio", "fechaFin");

-- CreateIndex
CREATE UNIQUE INDEX "periodo_evaluacion_anioAcademico_alcance_numero_key" ON "periodo_evaluacion"("anioAcademico", "alcance", "numero");

-- CreateIndex
CREATE INDEX "evaluacion_programaResponsableId_periodoId_estado_idx" ON "evaluacion"("programaResponsableId", "periodoId", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "evaluacion_inscripcionId_periodoId_key" ON "evaluacion"("inscripcionId", "periodoId");

-- CreateIndex
CREATE UNIQUE INDEX "respuesta_criterio_evaluacionId_criterioId_key" ON "respuesta_criterio"("evaluacionId", "criterioId");

-- CreateIndex
CREATE INDEX "reapertura_evaluacion_evaluacionId_idx" ON "reapertura_evaluacion"("evaluacionId");

-- CreateIndex
CREATE INDEX "constancia_inscripcionId_idx" ON "constancia"("inscripcionId");

-- CreateIndex
CREATE UNIQUE INDEX "constancia_residenteId_numero_key" ON "constancia"("residenteId", "numero");

-- CreateIndex
CREATE INDEX "matriz_privilegios_estado_idx" ON "matriz_privilegios"("estado");

-- CreateIndex
CREATE UNIQUE INDEX "matriz_privilegios_programaId_cicloId_version_key" ON "matriz_privilegios"("programaId", "cicloId", "version");

-- CreateIndex
CREATE INDEX "seccion_privilegios_matrizId_orden_idx" ON "seccion_privilegios"("matrizId", "orden");

-- CreateIndex
CREATE INDEX "privilegio_seccionId_orden_idx" ON "privilegio"("seccionId", "orden");

-- CreateIndex
CREATE UNIQUE INDEX "nivel_privilegio_privilegioId_anio_key" ON "nivel_privilegio"("privilegioId", "anio");

-- CreateIndex
CREATE UNIQUE INDEX "ficha_privilegios_reemplazaAId_key" ON "ficha_privilegios"("reemplazaAId");

-- CreateIndex
CREATE INDEX "ficha_privilegios_estado_idx" ON "ficha_privilegios"("estado");

-- CreateIndex
CREATE UNIQUE INDEX "ficha_privilegios_inscripcionId_cicloId_version_key" ON "ficha_privilegios"("inscripcionId", "cicloId", "version");

-- CreateIndex
CREATE INDEX "item_ficha_privilegios_fichaId_orden_idx" ON "item_ficha_privilegios"("fichaId", "orden");

-- CreateIndex
CREATE INDEX "correo_enviado_creadoEn_idx" ON "correo_enviado"("creadoEn");

-- CreateIndex
CREATE INDEX "auditoria_entidad_entidadId_idx" ON "auditoria"("entidad", "entidadId");

-- CreateIndex
CREATE INDEX "auditoria_usuarioId_fecha_idx" ON "auditoria"("usuarioId", "fecha");

-- CreateIndex
CREATE INDEX "auditoria_fecha_idx" ON "auditoria"("fecha");

-- AddForeignKey
ALTER TABLE "usuario_rol" ADD CONSTRAINT "usuario_rol_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_acceso" ADD CONSTRAINT "token_acceso_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programa" ADD CONSTRAINT "programa_programaBaseId_fkey" FOREIGN KEY ("programaBaseId") REFERENCES "programa"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programa" ADD CONSTRAINT "programa_plantillaRegistroId_fkey" FOREIGN KEY ("plantillaRegistroId") REFERENCES "plantilla_registro"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programa_docente" ADD CONSTRAINT "programa_docente_programaId_fkey" FOREIGN KEY ("programaId") REFERENCES "programa"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programa_docente" ADD CONSTRAINT "programa_docente_docenteId_fkey" FOREIGN KEY ("docenteId") REFERENCES "usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inscripcion" ADD CONSTRAINT "inscripcion_residenteId_fkey" FOREIGN KEY ("residenteId") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inscripcion" ADD CONSTRAINT "inscripcion_programaId_fkey" FOREIGN KEY ("programaId") REFERENCES "programa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inscripcion" ADD CONSTRAINT "inscripcion_cicloIngresoId_fkey" FOREIGN KEY ("cicloIngresoId") REFERENCES "ciclo_lectivo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plantilla_registro" ADD CONSTRAINT "plantilla_registro_duplicadaDeId_fkey" FOREIGN KEY ("duplicadaDeId") REFERENCES "plantilla_registro"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seccion_registro" ADD CONSTRAINT "seccion_registro_plantillaId_fkey" FOREIGN KEY ("plantillaId") REFERENCES "plantilla_registro"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campo_registro" ADD CONSTRAINT "campo_registro_seccionId_fkey" FOREIGN KEY ("seccionId") REFERENCES "seccion_registro"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campo_registro" ADD CONSTRAINT "campo_registro_condicionCampoId_fkey" FOREIGN KEY ("condicionCampoId") REFERENCES "campo_registro"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registro_procedimiento" ADD CONSTRAINT "registro_procedimiento_residenteId_fkey" FOREIGN KEY ("residenteId") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registro_procedimiento" ADD CONSTRAINT "registro_procedimiento_inscripcionId_fkey" FOREIGN KEY ("inscripcionId") REFERENCES "inscripcion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registro_procedimiento" ADD CONSTRAINT "registro_procedimiento_plantillaId_fkey" FOREIGN KEY ("plantillaId") REFERENCES "plantilla_registro"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registro_procedimiento" ADD CONSTRAINT "registro_procedimiento_programaResponsableId_fkey" FOREIGN KEY ("programaResponsableId") REFERENCES "programa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registro_procedimiento" ADD CONSTRAINT "registro_procedimiento_revisadoPorId_fkey" FOREIGN KEY ("revisadoPorId") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "valor_registro" ADD CONSTRAINT "valor_registro_registroId_fkey" FOREIGN KEY ("registroId") REFERENCES "registro_procedimiento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "valor_registro" ADD CONSTRAINT "valor_registro_campoId_fkey" FOREIGN KEY ("campoId") REFERENCES "campo_registro"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "actividad_academica" ADD CONSTRAINT "actividad_academica_inscripcionId_fkey" FOREIGN KEY ("inscripcionId") REFERENCES "inscripcion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "actividad_academica" ADD CONSTRAINT "actividad_academica_tipoActividadId_fkey" FOREIGN KEY ("tipoActividadId") REFERENCES "tipo_actividad"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "actividad_academica" ADD CONSTRAINT "actividad_academica_tipoAsistenciaId_fkey" FOREIGN KEY ("tipoAsistenciaId") REFERENCES "tipo_asistencia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "criterio_evaluacion" ADD CONSTRAINT "criterio_evaluacion_plantillaId_fkey" FOREIGN KEY ("plantillaId") REFERENCES "plantilla_evaluacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opcion_criterio" ADD CONSTRAINT "opcion_criterio_criterioId_fkey" FOREIGN KEY ("criterioId") REFERENCES "criterio_evaluacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluacion" ADD CONSTRAINT "evaluacion_inscripcionId_fkey" FOREIGN KEY ("inscripcionId") REFERENCES "inscripcion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluacion" ADD CONSTRAINT "evaluacion_periodoId_fkey" FOREIGN KEY ("periodoId") REFERENCES "periodo_evaluacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluacion" ADD CONSTRAINT "evaluacion_plantillaId_fkey" FOREIGN KEY ("plantillaId") REFERENCES "plantilla_evaluacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluacion" ADD CONSTRAINT "evaluacion_programaResponsableId_fkey" FOREIGN KEY ("programaResponsableId") REFERENCES "programa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluacion" ADD CONSTRAINT "evaluacion_evaluadorId_fkey" FOREIGN KEY ("evaluadorId") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "respuesta_criterio" ADD CONSTRAINT "respuesta_criterio_evaluacionId_fkey" FOREIGN KEY ("evaluacionId") REFERENCES "evaluacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "respuesta_criterio" ADD CONSTRAINT "respuesta_criterio_criterioId_fkey" FOREIGN KEY ("criterioId") REFERENCES "criterio_evaluacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "respuesta_criterio" ADD CONSTRAINT "respuesta_criterio_opcionId_fkey" FOREIGN KEY ("opcionId") REFERENCES "opcion_criterio"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reapertura_evaluacion" ADD CONSTRAINT "reapertura_evaluacion_evaluacionId_fkey" FOREIGN KEY ("evaluacionId") REFERENCES "evaluacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reapertura_evaluacion" ADD CONSTRAINT "reapertura_evaluacion_habilitadaPorId_fkey" FOREIGN KEY ("habilitadaPorId") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "constancia" ADD CONSTRAINT "constancia_residenteId_fkey" FOREIGN KEY ("residenteId") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "constancia" ADD CONSTRAINT "constancia_inscripcionId_fkey" FOREIGN KEY ("inscripcionId") REFERENCES "inscripcion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "constancia" ADD CONSTRAINT "constancia_emitidaPorId_fkey" FOREIGN KEY ("emitidaPorId") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matriz_privilegios" ADD CONSTRAINT "matriz_privilegios_programaId_fkey" FOREIGN KEY ("programaId") REFERENCES "programa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matriz_privilegios" ADD CONSTRAINT "matriz_privilegios_cicloId_fkey" FOREIGN KEY ("cicloId") REFERENCES "ciclo_lectivo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matriz_privilegios" ADD CONSTRAINT "matriz_privilegios_copiadaDeId_fkey" FOREIGN KEY ("copiadaDeId") REFERENCES "matriz_privilegios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matriz_privilegios" ADD CONSTRAINT "matriz_privilegios_validadaPorId_fkey" FOREIGN KEY ("validadaPorId") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seccion_privilegios" ADD CONSTRAINT "seccion_privilegios_matrizId_fkey" FOREIGN KEY ("matrizId") REFERENCES "matriz_privilegios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "privilegio" ADD CONSTRAINT "privilegio_seccionId_fkey" FOREIGN KEY ("seccionId") REFERENCES "seccion_privilegios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nivel_privilegio" ADD CONSTRAINT "nivel_privilegio_privilegioId_fkey" FOREIGN KEY ("privilegioId") REFERENCES "privilegio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ficha_privilegios" ADD CONSTRAINT "ficha_privilegios_inscripcionId_fkey" FOREIGN KEY ("inscripcionId") REFERENCES "inscripcion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ficha_privilegios" ADD CONSTRAINT "ficha_privilegios_cicloId_fkey" FOREIGN KEY ("cicloId") REFERENCES "ciclo_lectivo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ficha_privilegios" ADD CONSTRAINT "ficha_privilegios_matrizOrigenId_fkey" FOREIGN KEY ("matrizOrigenId") REFERENCES "matriz_privilegios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ficha_privilegios" ADD CONSTRAINT "ficha_privilegios_creadaPorId_fkey" FOREIGN KEY ("creadaPorId") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ficha_privilegios" ADD CONSTRAINT "ficha_privilegios_reemplazaAId_fkey" FOREIGN KEY ("reemplazaAId") REFERENCES "ficha_privilegios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_ficha_privilegios" ADD CONSTRAINT "item_ficha_privilegios_fichaId_fkey" FOREIGN KEY ("fichaId") REFERENCES "ficha_privilegios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "correo_enviado" ADD CONSTRAINT "correo_enviado_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
