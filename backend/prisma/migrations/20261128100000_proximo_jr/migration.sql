-- Marca de "Próximo JR": al iniciar el ciclo siguiente el residente pasa a jefe de residentes.
ALTER TABLE "inscripcion" ADD COLUMN "proximoJR" BOOLEAN NOT NULL DEFAULT false;
