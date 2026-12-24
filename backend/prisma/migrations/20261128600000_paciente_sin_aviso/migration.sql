-- La ayuda del campo Paciente ya no menciona "dato sensible" (la protección sigue igual).
UPDATE "campo_registro"
SET "ayuda" = 'Apellido y nombre del paciente.'
WHERE "ayuda" LIKE 'Apellido y nombre del paciente. Dato sensible%';
