-- Los listados de registros ya no tienen columna "Detalle": se quita la marca "Columna en listados".
ALTER TABLE "campo_registro" DROP COLUMN "mostrarEnListado";
