-- Tratamientos admitidos: Dr., Dra., Lic. y Bq. (bioquímicos). Se normaliza lo que se haya cargado a mano.
UPDATE "usuario" SET "tratamiento" = 'Bq.' WHERE "tratamiento" IN ('Bioq.', 'Bioq', 'Bq', 'Bqca.', 'Bqco.');
UPDATE "usuario" SET "tratamiento" = 'Lic.' WHERE "tratamiento" IN ('Lic', 'Lic.a', 'Lica.');
