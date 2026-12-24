-- La plantilla ya no tiene "estilo": la presentación sale de los campos (secciones numéricas en grilla, cantidades en cero ocultas).
ALTER TABLE "plantilla_registro" DROP COLUMN "estilo";
DROP TYPE "EstiloPlantilla";
