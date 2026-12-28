import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../../db/prisma.js';
import { authGuard } from '../../middlewares/auth.js';
const router = Router();
// Todas las rutas de arqueo requieren un usuario autenticado con JWT
router.use(authGuard);
/**
 * GET /api/arqueo
 * Query params:
 *  - desde: YYYY-MM-DD
 *  - hasta: YYYY-MM-DD
 *  - incluirCancelados: 'true' | 'false'
 *  - q: texto de búsqueda (cliente, rubro, producto, lote, cuenta)
 */
router.get('/', async (req, res) => {
    try {
        const { desde, hasta, incluirCancelados, q } = req.query;
        const where = {
            estado: incluirCancelados === 'false' ? 'PENDIENTE' : { not: 'ANULADO' },
        };
        if (desde || hasta) {
            where.fecha = {};
            if (desde)
                where.fecha.gte = new Date(`${desde}T00:00:00.000Z`);
            if (hasta)
                where.fecha.lte = new Date(`${hasta}T23:59:59.999Z`);
        }
        const pedidosRaw = await prisma.pedido.findMany({
            where,
            orderBy: { fecha: 'asc' },
            include: {
                lote: { select: { id: true, codigo: true, rubro: true } },
                abonos: { orderBy: { fechaPago: 'asc' } },
            },
        });
        const query = (q || '').trim().toUpperCase();
        const pedidos = query
            ? pedidosRaw.filter((p) => {
                const texto = [
                    p.cliente,
                    p.rubro,
                    p.producto || '',
                    p.otrosCortes || '',
                    p.cuenta,
                    p.lote?.codigo || '',
                ]
                    .join(' ')
                    .toUpperCase();
                return texto.includes(query);
            })
            : pedidosRaw;
        let totalFacturadoUsd = 0;
        let totalAbonadoUsd = 0;
        let saldoPendienteBcvUsd = 0;
        let saldoPendienteDivisaUsd = 0;
        for (const p of pedidos) {
            const total = Number(p.totalUsd);
            const abonado = Number(p.abonadoUsd);
            const saldo = Math.max(0, total - abonado);
            totalFacturadoUsd += total;
            totalAbonadoUsd += abonado;
            if (p.estado === 'PENDIENTE' && saldo > 0.000009) {
                if (p.cuenta === 'DIVISA')
                    saldoPendienteDivisaUsd += saldo;
                else
                    saldoPendienteBcvUsd += saldo;
            }
        }
        return res.json({
            desde: desde || '',
            hasta: hasta || '',
            resumen: {
                totalPedidos: pedidos.length,
                totalFacturadoUsd: Number(totalFacturadoUsd.toFixed(5)),
                totalAbonadoUsd: Number(totalAbonadoUsd.toFixed(5)),
                saldoPendienteBcvUsd: Number(saldoPendienteBcvUsd.toFixed(5)),
                saldoPendienteDivisaUsd: Number(saldoPendienteDivisaUsd.toFixed(5)),
            },
            pedidos,
        });
    }
    catch (error) {
        console.error('Error al generar arqueo:', error);
        return res.status(500).json({ error: 'No se pudo consultar el arqueo' });
    }
});
export default router;
//# sourceMappingURL=arqueo.routes.js.map