import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { authGuard, roleGuard } from '../../middlewares/auth.js';
const router = Router();
router.use(authGuard);
const crearPedidoSchema = z.object({
    fecha: z.string().min(1),
    cliente: z.string().min(1),
    rubro: z.enum(['CARNE', 'CERDO', 'QUESO']),
    cuenta: z.enum(['BCV', 'DIVISA']),
    loteId: z.string().optional().nullable(),
    producto: z.string().optional().nullable(),
    otrosCortes: z.string().optional().nullable(),
    cantidad: z.number().positive(),
    unidad: z.enum(['kg', 'UND']),
    precioUsd: z.number().positive(),
});
router.get('/', async (req, res) => {
    const { desde, hasta, estado } = req.query;
    const where = {};
    if (estado && estado !== 'TODOS') {
        where.estado = estado;
    }
    else {
        where.estado = { not: 'ANULADO' };
    }
    if (desde || hasta) {
        where.fecha = {};
        if (desde)
            where.fecha.gte = new Date(`${desde}T00:00:00.000Z`);
        if (hasta)
            where.fecha.lte = new Date(`${hasta}T23:59:59.999Z`);
    }
    const pedidos = await prisma.pedido.findMany({
        where,
        orderBy: { fecha: 'desc' },
        include: {
            lote: { select: { id: true, codigo: true, rubro: true } },
            abonos: { orderBy: { fechaPago: 'asc' } },
        },
    });
    return res.json({ pedidos });
});
router.post('/', roleGuard('ADMIN', 'DESPACHO', 'CAJA'), async (req, res) => {
    const parsed = crearPedidoSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Datos de pedido inválidos', details: parsed.error.flatten() });
    }
    const d = parsed.data;
    const totalUsd = Number((d.cantidad * d.precioUsd).toFixed(5));
    try {
        const pedido = await prisma.$transaction(async (tx) => {
            if (d.loteId) {
                const lote = await tx.loteCarga.findUnique({ where: { id: d.loteId } });
                if (!lote) {
                    throw new Error('LOTE_NO_EXISTE');
                }
                const esExtra = Boolean(d.otrosCortes && d.otrosCortes.trim().length > 0);
                if (!esExtra && d.unidad === 'kg') {
                    const disponible = Number(lote.kgCanalTotal) - Number(lote.kgCanalDespachado);
                    if (d.cantidad > disponible + 0.000009) {
                        throw new Error(`STOCK_INSUFICIENTE:${disponible.toFixed(5)}`);
                    }
                    await tx.loteCarga.update({
                        where: { id: lote.id },
                        data: {
                            kgCanalDespachado: { increment: new Prisma.Decimal(d.cantidad) },
                        },
                    });
                }
            }
            const creado = await tx.pedido.create({
                data: {
                    fecha: new Date(d.fecha),
                    cliente: d.cliente.trim().toUpperCase(),
                    rubro: d.rubro,
                    cuenta: d.cuenta,
                    loteId: d.loteId || null,
                    producto: d.producto?.trim() || null,
                    otrosCortes: d.otrosCortes?.trim() || null,
                    cantidad: new Prisma.Decimal(d.cantidad),
                    unidad: d.unidad,
                    precioUsd: new Prisma.Decimal(d.precioUsd),
                    totalUsd: new Prisma.Decimal(totalUsd),
                    abonadoUsd: new Prisma.Decimal(0),
                    estado: 'PENDIENTE',
                },
            });
            await tx.auditLog.create({
                data: {
                    usuarioId: req.user?.id ?? null,
                    accion: 'CREAR_PEDIDO',
                    entidad: 'Pedido',
                    entidadId: creado.id,
                    despuesJson: creado,
                },
            });
            return creado;
        });
        return res.status(201).json({ pedido });
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'LOTE_NO_EXISTE')
            return res.status(404).json({ error: 'El lote seleccionado no existe' });
        if (msg.startsWith('STOCK_INSUFICIENTE:')) {
            return res.status(409).json({ error: `Stock insuficiente en lote. Disponible: ${msg.split(':')[1]} kg` });
        }
        return res.status(500).json({ error: 'Error al registrar pedido' });
    }
});
router.patch('/:id/anular', roleGuard('ADMIN'), async (req, res) => {
    const id = req.params.id;
    if (typeof id !== 'string') {
        return res.status(400).json({ error: 'ID de pedido inválido' });
    }
    const pedido = await prisma.pedido.findUnique({ where: { id } });
    if (!pedido)
        return res.status(404).json({ error: 'Pedido no encontrado' });
    const actualizado = await prisma.$transaction(async (tx) => {
        if (pedido.loteId && !pedido.otrosCortes && pedido.unidad === 'kg' && pedido.estado !== 'ANULADO') {
            await tx.loteCarga.update({
                where: { id: pedido.loteId },
                data: { kgCanalDespachado: { decrement: pedido.cantidad } },
            });
        }
        const upd = await tx.pedido.update({
            where: { id },
            data: { estado: 'ANULADO', anuladoEn: new Date() },
        });
        await tx.auditLog.create({
            data: {
                usuarioId: req.user?.id ?? null,
                accion: 'ANULAR_PEDIDO',
                entidad: 'Pedido',
                entidadId: id,
                antesJson: pedido,
                despuesJson: upd,
            },
        });
        return upd;
    });
    return res.json({ pedido: actualizado });
});
export default router;
//# sourceMappingURL=pedidos.routes.js.map