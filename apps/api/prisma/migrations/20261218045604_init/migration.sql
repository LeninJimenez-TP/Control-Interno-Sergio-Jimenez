-- CreateEnum
CREATE TYPE "RolUsuario" AS ENUM ('ADMIN', 'CAJA', 'DESPACHO');

-- CreateEnum
CREATE TYPE "Rubro" AS ENUM ('CARNE', 'CERDO', 'QUESO');

-- CreateEnum
CREATE TYPE "TipoCuenta" AS ENUM ('BCV', 'DIVISA');

-- CreateEnum
CREATE TYPE "MonedaPago" AS ENUM ('BS', 'USD');

-- CreateEnum
CREATE TYPE "EstadoPedido" AS ENUM ('PENDIENTE', 'CANCELADO', 'ANULADO');

-- CreateTable
CREATE TABLE "Usuario" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "responsableNombre" TEXT NOT NULL,
    "rol" "RolUsuario" NOT NULL DEFAULT 'CAJA',
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoteCarga" (
    "id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "fechaCarga" TIMESTAMP(3) NOT NULL,
    "rubro" "Rubro" NOT NULL,
    "kgVivoComprado" DECIMAL(18,5) NOT NULL,
    "kgCanalTotal" DECIMAL(18,5) NOT NULL,
    "kgCanalDespachado" DECIMAL(18,5) NOT NULL DEFAULT 0,
    "costoCompraUsd" DECIMAL(18,5) NOT NULL,
    "gastoInicialUsd" DECIMAL(18,5) NOT NULL DEFAULT 0,
    "estado" TEXT NOT NULL DEFAULT 'ABIERTO',
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoteCarga_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoteGasto" (
    "id" TEXT NOT NULL,
    "loteId" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "concepto" TEXT NOT NULL,
    "montoUsd" DECIMAL(18,5) NOT NULL,
    "creadoPor" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoteGasto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pedido" (
    "id" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "cliente" TEXT NOT NULL,
    "rubro" "Rubro" NOT NULL,
    "cuenta" "TipoCuenta" NOT NULL,
    "loteId" TEXT,
    "producto" TEXT,
    "otrosCortes" TEXT,
    "cantidad" DECIMAL(18,5) NOT NULL,
    "unidad" TEXT NOT NULL,
    "precioUsd" DECIMAL(18,5) NOT NULL,
    "totalUsd" DECIMAL(18,5) NOT NULL,
    "abonadoUsd" DECIMAL(18,5) NOT NULL DEFAULT 0,
    "estado" "EstadoPedido" NOT NULL DEFAULT 'PENDIENTE',
    "anuladoEn" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Pedido_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Abono" (
    "id" TEXT NOT NULL,
    "pedidoId" TEXT NOT NULL,
    "fechaPago" TIMESTAMP(3) NOT NULL,
    "moneda" "MonedaPago" NOT NULL,
    "montoOriginal" DECIMAL(18,5) NOT NULL,
    "tasaAplicada" DECIMAL(18,5) NOT NULL,
    "equivalenteUsd" DECIMAL(18,5) NOT NULL,
    "referencia" TEXT,
    "registradoPor" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Abono_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TasaCambio" (
    "id" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "fuente" TEXT NOT NULL DEFAULT 'BCV',
    "valorBsUsd" DECIMAL(18,5) NOT NULL,
    "registradoPor" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TasaCambio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT,
    "accion" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidadId" TEXT NOT NULL,
    "antesJson" JSONB,
    "despuesJson" JSONB,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_username_key" ON "Usuario"("username");

-- CreateIndex
CREATE UNIQUE INDEX "LoteCarga_codigo_key" ON "LoteCarga"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "TasaCambio_fecha_key" ON "TasaCambio"("fecha");

-- AddForeignKey
ALTER TABLE "LoteGasto" ADD CONSTRAINT "LoteGasto_loteId_fkey" FOREIGN KEY ("loteId") REFERENCES "LoteCarga"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoteGasto" ADD CONSTRAINT "LoteGasto_creadoPor_fkey" FOREIGN KEY ("creadoPor") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pedido" ADD CONSTRAINT "Pedido_loteId_fkey" FOREIGN KEY ("loteId") REFERENCES "LoteCarga"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Abono" ADD CONSTRAINT "Abono_pedidoId_fkey" FOREIGN KEY ("pedidoId") REFERENCES "Pedido"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Abono" ADD CONSTRAINT "Abono_registradoPor_fkey" FOREIGN KEY ("registradoPor") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TasaCambio" ADD CONSTRAINT "TasaCambio_registradoPor_fkey" FOREIGN KEY ("registradoPor") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
