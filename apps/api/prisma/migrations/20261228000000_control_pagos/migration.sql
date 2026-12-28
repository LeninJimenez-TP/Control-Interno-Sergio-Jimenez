-- CreateEnum
CREATE TYPE "BancoPago" AS ENUM ('MERCANTIL', 'BDV');

-- CreateTable
CREATE TABLE "PagoProveedor" (
    "id" TEXT NOT NULL,
    "empresa" TEXT NOT NULL,
    "banco" "BancoPago" NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "referencia" TEXT NOT NULL,
    "hora" TEXT,
    "cuentaOrigen" TEXT,
    "lote" TEXT,
    "proveedor" TEXT NOT NULL,
    "factura" TEXT,
    "concepto" TEXT NOT NULL,
    "montoBs" DECIMAL(18,2) NOT NULL,
    "comprobanteNombre" TEXT,
    "comprobanteTipo" TEXT,
    "comprobanteTamano" INTEGER,
    "comprobanteDataUrl" TEXT,
    "creadoPor" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PagoProveedor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PagoProveedor_referencia_key" ON "PagoProveedor"("referencia");

-- AddForeignKey
ALTER TABLE "PagoProveedor" ADD CONSTRAINT "PagoProveedor_creadoPor_fkey"
FOREIGN KEY ("creadoPor") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
