-- Avisos también a docentes (evaluaciones sin cargar, registros a validar, privilegios generales sin firmar)
ALTER TYPE "TipoAviso" ADD VALUE 'DOCENTE_EVALUACIONES';
ALTER TYPE "TipoAviso" ADD VALUE 'DOCENTE_REGISTROS';
ALTER TYPE "TipoAviso" ADD VALUE 'DOCENTE_PRIVILEGIOS';

-- Marca de impresión de las evaluaciones cerradas (para saber cuáles ya van al legajo)
ALTER TABLE "evaluacion" ADD COLUMN "fechaImpresion" TIMESTAMP(3);
