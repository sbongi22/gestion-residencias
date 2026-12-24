-- CreateEnum
CREATE TYPE "TipoAviso" AS ENUM ('ACTIVACION', 'EVALUACIONES', 'PRIVILEGIOS');

-- AlterTable
ALTER TABLE "usuario" ADD COLUMN     "cuil" TEXT,
ADD COLUMN     "matriculaProvincial" TEXT;

-- CreateTable
CREATE TABLE "aviso" (
    "id" SERIAL NOT NULL,
    "tipo" "TipoAviso" NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "enviadoPorId" INTEGER NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "detalle" TEXT,

    CONSTRAINT "aviso_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "aviso_tipo_usuarioId_fecha_idx" ON "aviso"("tipo", "usuarioId", "fecha");

-- CreateIndex
CREATE INDEX "aviso_fecha_idx" ON "aviso"("fecha");

-- AddForeignKey
ALTER TABLE "aviso" ADD CONSTRAINT "aviso_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aviso" ADD CONSTRAINT "aviso_enviadoPorId_fkey" FOREIGN KEY ("enviadoPorId") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
