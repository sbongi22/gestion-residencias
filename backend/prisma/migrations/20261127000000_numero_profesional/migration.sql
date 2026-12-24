-- El "PF" de la nómina es el número de profesional, no una matrícula provincial.
ALTER TABLE "usuario" RENAME COLUMN "matriculaProvincial" TO "numeroProfesional";
