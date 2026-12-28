import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { authGuard, roleGuard } from '../../middlewares/auth.js';
const router = Router();
router.use(authGuard);
const TOLERANCIA_REDONDEO_USD = 0.00501;
const abonoSchema = z.object({
    fechaPago: z.string().min(1),
    cliente: z.string().min(1),
    pedidoId: z.string().optional(), // Si se omite o es 'AUTO', aplica FIFO
    moneda: z.enum(['BS', 'USD']),
    montoOriginal: z.number().positive(),
    tasaAplicada: z.number().positive(),
    referencia: z.string().optional().nullable(),
});
router.post('/abonos', roleGuard('ADMIN', 'CAJA'), async (req, res) => {
    const parsed = abonoSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Datos de abono inválidos' });
    }
    const d = parsed.data;
    const cliente = d.cliente.trim().toUpperCase();
    const equivSolicitadoUsd = d.moneda === 'BS'
        ? Number((d.montoOriginal / d.tasaAplicada).toFixed(5))
        : Number(d.montoOriginal.toFixed(5));
    try {
        const resultado = await prisma.$transaction(async (tx) => {
            const wherePedidos = {
                cliente,
                estado: 'PENDIENTE',
            };
            if (d.pedidoId && d.pedidoId !== 'AUTO') {
                wherePedidos.id = d.pedidoId;
            }
            const pendientes = await tx.pedido.findMany({
                where: wherePedidos,
                orderBy: { fecha: 'asc' },
            });
            const deudaTotal = pendientes.reduce((acc, p) => acc + Math.max(0, Number(p.totalUsd) - Number(p.abonadoUsd)), 0);
            if (deudaTotal <= 0.000009) {
                throw new Error('SIN_DEUDA');
            }
            if (equivSolicitadoUsd > deudaTotal + TOLERANCIA_REDONDEO_USD) {
                throw new Error(`SOBREPAGO:${deudaTotal.toFixed(5)}`);
            }
            let porAplicar = equivSolicitadoUsd;
            const abonosCreados = [];
            for (const p of pendientes) {
                if (porAplicar <= 0.000009)
                    break;
                const saldo = Math.max(0, Number(p.totalUsd) - Number(p.abonadoUsd));
                if (saldo <= 0.000009)
                    continue;
                const aplicado = Number(Math.min(saldo, porAplicar).toFixed(5));
                const nuevoAbonado = Number((Number(p.abonadoUsd) + aplicado).toFixed(5));
                const cancelado = Number(p.totalUsd) - nuevoAbonado <= 0.000009;
                await tx.pedido.update({
                    where: { id: p.id },
                    data: {
                        abonadoUsd: new Prisma.Decimal(nuevoAbonado),
                        estado: cancelado ? 'CANCELADO' : 'PENDIENTE',
                    },
                });
                const proporcion = aplicado / equivSolicitadoUsd;
                const montoOrigProp = Number((d.montoOriginal * proporcion).toFixed(5));
                const abono = await tx.abono.create({
                    data: {
                        pedidoId: p.id,
                        fechaPago: new Date(d.fechaPago),
                        moneda: d.moneda,
                        montoOriginal: new Prisma.Decimal(montoOrigProp),
                        tasaAplicada: new Prisma.Decimal(d.tasaAplicada),
                        equivalenteUsd: new Prisma.Decimal(aplicado),
                        referencia: d.referencia?.trim() || null,
                        registradoPor: req.user?.id ?? null,
                    },
                });
                await tx.auditLog.create({
                    data: {
                        usuarioId: req.user?.id ?? null,
                        accion: 'REGISTRAR_ABONO',
                        entidad: 'Abono',
                        entidadId: abono.id,
                        despuesJson: abono,
                    },
                });
                abonosCreados.push(abono);
                porAplicar = Number((porAplicar - aplicado).toFixed(5));
            }
            return { abonadoUsd: equivSolicitadoUsd, abonos: abonosCreados };
        });
        return res.status(201).json(resultado);
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'SIN_DEUDA')
            return res.status(400).json({ error: 'El cliente no tiene facturas pendientes' });
        if (msg.startsWith('SOBREPAGO:')) {
            return res.status(409).json({ error: `El abono supera la deuda permitida (${msg.split(':')[1]}$)` });
        }
        return res.status(500).json({ error: 'Error al registrar abono' });
    }
});
export default router;
//# sourceMappingURL=cobranza.routes.js.map