-- La matriz de privilegios generales no depende del ciclo lectivo: una por programa, con versiones.
-- Si había matrices de más de un ciclo, se renumeran las versiones en orden (ciclo y versión).
ALTER TABLE "matriz_privilegios" DROP CONSTRAINT "matriz_privilegios_cicloId_fkey";
DROP INDEX "matriz_privilegios_programaId_cicloId_version_key";

WITH orden AS (
  SELECT m.id, ROW_NUMBER() OVER (PARTITION BY m."programaId" ORDER BY c."fechaInicio", m.version) AS nueva
  FROM "matriz_privilegios" m JOIN "ciclo_lectivo" c ON c.id = m."cicloId"
)
UPDATE "matriz_privilegios" m SET version = orden.nueva FROM orden WHERE orden.id = m.id;

ALTER TABLE "matriz_privilegios" DROP COLUMN "cicloId";
CREATE UNIQUE INDEX "matriz_privilegios_programaId_version_key" ON "matriz_privilegios"("programaId", "version");

-- "Repite el año": al empezar el próximo ciclo, ese residente no pasa de año.
ALTER TABLE "inscripcion" ADD COLUMN "repiteAnio" BOOLEAN NOT NULL DEFAULT false;
