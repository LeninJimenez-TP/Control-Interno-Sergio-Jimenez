import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { authGuard, roleGuard } from '../../middlewares/auth.js';
const router = Router();
router.use(authGuard);
const crearLoteSchema = z.object({
    codigo: z.string().min(1),
    fechaCarga: z.string().min(1),
    rubro: z.enum(['CARNE', 'CERDO', 'QUESO']),
    kgVivoComprado: z.number().positive(),
    kgCanalTotal: z.number().positive(),
    costoCompraUsd: z.number().min(0),
    gastoInicialUsd: z.number().min(0).optional().default(0),
});
router.get('/', async (_req, res) => {
    const lotes = await prisma.loteCarga.findMany({
        orderBy: { fechaCarga: 'desc' },
        include: {
            gastos: { orderBy: { fecha: 'desc' } },
            pedidos: {
                where: { estado: { not: 'ANULADO' } },
                select: { id: true, totalUsd: true, abonadoUsd: true, estado: true },
            },
        },
    });
    const data = lotes.map((l) => {
        const gastosIndiv = l.gastos.reduce((acc, g) => acc + Number(g.montoUsd), 0);
        const totalGastos = Number(l.gastoInicialUsd) + gastosIndiv;
        const inversionTotal = Number(l.costoCompraUsd) + totalGastos;
        const ingresosTotales = l.pedidos.reduce((acc, p) => acc + Number(p.totalUsd), 0);
        const stockDisponibleCanal = Math.max(0, Number(l.kgCanalTotal) - Number(l.kgCanalDespachado));
        const rendimientoPct = Number(l.kgVivoComprado) > 0
            ? (Number(l.kgCanalDespachado) / Number(l.kgVivoComprado)) * 100
            : 0;
        const gananciaNeta = ingresosTotales - inversionTotal;
        return {
            ...l,
            totalGastos,
            inversionTotal,
            ingresosTotales,
            stockDisponibleCanal,
            rendimientoPct,
            gananciaNeta,
        };
    });
    return res.json({ lotes: data });
});
router.post('/', roleGuard('ADMIN', 'DESPACHO'), async (req, res) => {
    const parsed = crearLoteSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Datos de lote inválidos', details: parsed.error.flatten() });
    }
    const d = parsed.data;
    const lote = await prisma.$transaction(async (tx) => {
        const creado = await tx.loteCarga.create({
            data: {
                codigo: d.codigo.trim().toUpperCase(),
                fechaCarga: new Date(d.fechaCarga),
                rubro: d.rubro,
                kgVivoComprado: new Prisma.Decimal(d.kgVivoComprado),
                kgCanalTotal: new Prisma.Decimal(d.kgCanalTotal),
                costoCompraUsd: new Prisma.Decimal(d.costoCompraUsd),
                gastoInicialUsd: new Prisma.Decimal(d.gastoInicialUsd),
            },
        });
        await tx.auditLog.create({
            data: {
                usuarioId: req.user?.id ?? null,
                accion: 'CREAR_LOTE',
                entidad: 'LoteCarga',
                entidadId: creado.id,
                despuesJson: creado,
            },
        });
        return creado;
    });
    return res.status(201).json({ lote });
});
const gastoSchema = z.object({
    fecha: z.string().min(1),
    concepto: z.string().min(1),
    montoUsd: z.number().positive(),
});
router.post('/:id/gastos', roleGuard('ADMIN', 'DESPACHO'), async (req, res) => {
    const parsed = gastoSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Datos de gasto inválidos' });
    }
    const loteId = req.params.id;
    if (typeof loteId !== 'string') {
        return res.status(400).json({ error: 'ID de lote inválido' });
    }
    const lote = await prisma.loteCarga.findUnique({ where: { id: loteId } });
    if (!lote) {
        return res.status(404).json({ error: 'Lote no encontrado' });
    }
    const gasto = await prisma.$transaction(async (tx) => {
        const creado = await tx.loteGasto.create({
            data: {
                loteId,
                fecha: new Date(parsed.data.fecha),
                concepto: parsed.data.concepto.trim().toUpperCase(),
                montoUsd: new Prisma.Decimal(parsed.data.montoUsd),
                creadoPor: req.user?.id ?? null,
            },
        });
        await tx.auditLog.create({
            data: {
                usuarioId: req.user?.id ?? null,
                accion: 'CREAR_GASTO_LOTE',
                entidad: 'LoteGasto',
                entidadId: creado.id,
                despuesJson: creado,
            },
        });
        return creado;
    });
    return res.status(201).json({ gasto });
});
router.delete('/:id/gastos/:gastoId', roleGuard('ADMIN', 'DESPACHO'), async (req, res) => {
    const loteId = req.params.id;
    const gastoId = req.params.gastoId;
    if (typeof loteId !== 'string' || typeof gastoId !== 'string') {
        return res.status(400).json({ error: 'ID inválido' });
    }
    const gasto = await prisma.loteGasto.findFirst({
        where: { id: gastoId, loteId },
    });
    if (!gasto) {
        return res.status(404).json({ error: 'Gasto no encontrado' });
    }
    await prisma.$transaction(async (tx) => {
        await tx.loteGasto.delete({ where: { id: gastoId } });
        await tx.auditLog.create({
            data: {
                usuarioId: req.user?.id ?? null,
                accion: 'ELIMINAR_GASTO_LOTE',
                entidad: 'LoteGasto',
                entidadId: gastoId,
                antesJson: gasto,
            },
        });
    });
    return res.json({ ok: true });
});
router.delete('/:id', roleGuard('ADMIN'), async (req, res) => {
    const loteId = req.params.id;
    if (typeof loteId !== 'string') {
        return res.status(400).json({ error: 'ID de lote inválido' });
    }
    const lote = await prisma.loteCarga.findUnique({ where: { id: loteId } });
    if (!lote) {
        return res.status(404).json({ error: 'Lote no encontrado' });
    }
    await prisma.$transaction(async (tx) => {
        await tx.pedido.updateMany({
            where: { loteId },
            data: { loteId: null },
        });
        await tx.loteCarga.delete({ where: { id: loteId } });
        await tx.auditLog.create({
            data: {
                usuarioId: req.user?.id ?? null,
                accion: 'ELIMINAR_LOTE',
                entidad: 'LoteCarga',
                entidadId: loteId,
                antesJson: lote,
            },
        });
    });
    return res.json({ ok: true });
});
export default router;
//# sourceMappingURL=lotes.routes.js.map