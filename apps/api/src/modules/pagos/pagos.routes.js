import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { authGuard, roleGuard } from '../../middlewares/auth.js';
const router = Router();
router.use(authGuard);
const pagoSchema = z.object({
    empresa: z.string().min(1),
    banco: z.enum(['MERCANTIL', 'BDV']),
    fecha: z.string().min(1),
    referencia: z.string().min(1),
    hora: z.string().optional(),
    cuentaOrigen: z.string().optional(),
    lote: z.string().optional(),
    proveedor: z.string().min(1),
    factura: z.string().optional(),
    concepto: z.string().min(1),
    montoBs: z.number().positive(),
    comprobanteDataUrl: z.string().optional(),
    comprobanteNombre: z.string().optional(),
    comprobanteTipo: z.string().optional(),
    comprobanteTamano: z.number().int().nonnegative().optional(),
});
function serializarPago(pago) {
    return {
        ...pago,
        fecha: pago.fecha.toISOString(),
        montoBs: Number(pago.montoBs),
        creadoEn: pago.creadoEn.toISOString(),
    };
}
router.get('/', async (_req, res) => {
    const pagos = await prisma.pagoProveedor.findMany({
        orderBy: { fecha: 'desc' },
    });
    return res.json({ pagos: pagos.map(serializarPago) });
});
router.post('/', roleGuard('ADMIN', 'CAJA'), async (req, res) => {
    const parsed = pagoSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Datos de pago inválidos', details: parsed.error.flatten() });
    }
    const d = parsed.data;
    const fecha = new Date(d.fecha);
    if (Number.isNaN(fecha.getTime())) {
        return res.status(400).json({ error: 'Fecha de pago inválida' });
    }
    const referencia = d.referencia.trim();
    const duplicado = await prisma.pagoProveedor.findFirst({
        where: { referencia: { equals: referencia, mode: 'insensitive' } },
        select: { id: true },
    });
    if (duplicado) {
        return res.status(409).json({ error: `La referencia "${referencia}" ya está registrada` });
    }
    let comprobanteDataUrl = null;
    if (d.comprobanteDataUrl) {
        const coincidencia = d.comprobanteDataUrl.match(/^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,(.+)$/);
        if (!coincidencia) {
            return res.status(400).json({ error: 'Comprobante inválido' });
        }
        const base64 = coincidencia[2];
        if (!base64) {
            return res.status(400).json({ error: 'Comprobante inválido' });
        }
        const tamano = Buffer.byteLength(base64, 'base64');
        if (tamano > 2 * 1024 * 1024) {
            return res.status(400).json({ error: 'El comprobante supera el máximo de 2 MB' });
        }
        comprobanteDataUrl = d.comprobanteDataUrl;
    }
    try {
        const pago = await prisma.$transaction(async (tx) => {
            const creado = await tx.pagoProveedor.create({
                data: {
                    empresa: d.empresa.trim(),
                    banco: d.banco,
                    fecha,
                    referencia,
                    hora: d.banco === 'MERCANTIL' ? d.hora?.trim() || null : null,
                    cuentaOrigen: d.banco === 'MERCANTIL' ? d.cuentaOrigen?.trim() || null : null,
                    lote: d.banco === 'BDV' ? d.lote?.trim() || null : null,
                    proveedor: d.proveedor.trim(),
                    factura: d.factura?.trim() || null,
                    concepto: d.concepto.trim(),
                    montoBs: new Prisma.Decimal(d.montoBs),
                    comprobanteNombre: d.comprobanteNombre?.trim() || null,
                    comprobanteTipo: d.comprobanteTipo || null,
                    comprobanteTamano: d.comprobanteTamano ?? null,
                    comprobanteDataUrl,
                    creadoPor: req.user?.id ?? null,
                },
            });
            await tx.auditLog.create({
                data: {
                    usuarioId: req.user?.id ?? null,
                    accion: 'REGISTRAR_PAGO_PROVEEDOR',
                    entidad: 'PagoProveedor',
                    entidadId: creado.id,
                    despuesJson: {
                        id: creado.id,
                        empresa: creado.empresa,
                        banco: creado.banco,
                        referencia: creado.referencia,
                        montoBs: Number(creado.montoBs),
                    },
                },
            });
            return creado;
        });
        return res.status(201).json({ pago: serializarPago(pago) });
    }
    catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
            return res.status(409).json({ error: `La referencia "${referencia}" ya está registrada` });
        }
        return res.status(500).json({ error: 'Error al registrar pago' });
    }
});
router.delete('/:id', roleGuard('ADMIN', 'CAJA'), async (req, res) => {
    const id = req.params.id;
    if (typeof id !== 'string') {
        return res.status(400).json({ error: 'ID de pago inválido' });
    }
    try {
        const eliminado = await prisma.pagoProveedor.delete({
            where: { id },
        });
        await prisma.auditLog.create({
            data: {
                usuarioId: req.user?.id ?? null,
                accion: 'ELIMINAR_PAGO_PROVEEDOR',
                entidad: 'PagoProveedor',
                entidadId: eliminado.id,
                antesJson: {
                    id: eliminado.id,
                    referencia: eliminado.referencia,
                    montoBs: Number(eliminado.montoBs),
                },
            },
        });
        return res.json({ ok: true });
    }
    catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
            return res.status(404).json({ error: 'Pago no encontrado' });
        }
        return res.status(500).json({ error: 'Error al eliminar pago' });
    }
});
router.delete('/', roleGuard('ADMIN'), async (req, res) => {
    const resultado = await prisma.pagoProveedor.deleteMany();
    await prisma.auditLog.create({
        data: {
            usuarioId: req.user?.id ?? null,
            accion: 'ELIMINAR_TODOS_PAGOS_PROVEEDOR',
            entidad: 'PagoProveedor',
            entidadId: 'TODOS',
            despuesJson: { eliminados: resultado.count },
        },
    });
    return res.json({ ok: true, eliminados: resultado.count });
});
export default router;
//# sourceMappingURL=pagos.routes.js.map