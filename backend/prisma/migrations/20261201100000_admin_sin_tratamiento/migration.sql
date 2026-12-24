-- El personal administrativo (solo rol Admin) no lleva tratamiento: se muestra solo el nombre.
UPDATE "usuario" u
SET "tratamiento" = ''
WHERE NOT EXISTS (
  SELECT 1 FROM "usuario_rol" r
  WHERE r."usuarioId" = u.id AND r.rol IN ('RESIDENTE', 'DOCENTE')
);
