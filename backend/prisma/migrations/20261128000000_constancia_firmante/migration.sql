-- La constancia guarda quién la firma al emitirla (re-impresión idéntica aunque cambie el jefe/a).
ALTER TABLE "constancia" ADD COLUMN "firmante" TEXT, ADD COLUMN "cargoFirmante" TEXT;
UPDATE "constancia" c SET "firmante" = ci."nombreJefeDocencia", "cargoFirmante" = ci."cargoJefeDocencia"
FROM "configuracion_institucional" ci WHERE ci.id = 1;
UPDATE "constancia" SET "firmante" = '', "cargoFirmante" = '' WHERE "firmante" IS NULL;
ALTER TABLE "constancia" ALTER COLUMN "firmante" SET NOT NULL, ALTER COLUMN "cargoFirmante" SET NOT NULL;
