-- Turnos fijos sin numeración ni fecha de cierre (decisión de Docencia):
-- se identifican por el mes y quedan abiertos desde el día 1 del mes en adelante.
ALTER TABLE "periodo_evaluacion" ADD COLUMN "mes" INTEGER;
UPDATE "periodo_evaluacion" SET "mes" = EXTRACT(MONTH FROM "fechaInicio")::INTEGER;
ALTER TABLE "periodo_evaluacion" ALTER COLUMN "mes" SET NOT NULL;
UPDATE "periodo_evaluacion" SET "fechaInicio" = date_trunc('month', "fechaInicio")::DATE;

DROP INDEX "periodo_evaluacion_anioAcademico_alcance_numero_key";
DROP INDEX "periodo_evaluacion_fechaInicio_fechaFin_idx";
ALTER TABLE "periodo_evaluacion" DROP COLUMN "numero", DROP COLUMN "fechaFin";

CREATE UNIQUE INDEX "periodo_evaluacion_anioAcademico_alcance_mes_key" ON "periodo_evaluacion"("anioAcademico", "alcance", "mes");
CREATE INDEX "periodo_evaluacion_fechaInicio_idx" ON "periodo_evaluacion"("fechaInicio");
