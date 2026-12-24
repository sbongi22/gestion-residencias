-- Decisión de Docencia: los registros solo se validan (no hay rechazo).
-- Los rechazados que hubiera vuelven a quedar a validar por el docente.
UPDATE "registro_procedimiento" SET "estado" = 'PENDIENTE', "revisadoPorId" = NULL, "fechaRevision" = NULL WHERE "estado" = 'RECHAZADO';

-- AlterEnum
BEGIN;
CREATE TYPE "EstadoRegistro_new" AS ENUM ('PENDIENTE', 'VALIDADO');
ALTER TABLE "registro_procedimiento" ALTER COLUMN "estado" DROP DEFAULT;
ALTER TABLE "registro_procedimiento" ALTER COLUMN "estado" TYPE "EstadoRegistro_new" USING ("estado"::text::"EstadoRegistro_new");
ALTER TYPE "EstadoRegistro" RENAME TO "EstadoRegistro_old";
ALTER TYPE "EstadoRegistro_new" RENAME TO "EstadoRegistro";
DROP TYPE "EstadoRegistro_old";
ALTER TABLE "registro_procedimiento" ALTER COLUMN "estado" SET DEFAULT 'PENDIENTE';
COMMIT;

-- AlterTable
ALTER TABLE "registro_procedimiento" DROP COLUMN "motivoRechazo";
