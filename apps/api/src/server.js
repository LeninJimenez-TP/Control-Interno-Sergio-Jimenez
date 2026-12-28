import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './modules/auth/auth.routes.js';
import lotesRoutes from './modules/lotes/lotes.routes.js';
import pedidosRoutes from './modules/pedidos/pedidos.routes.js';
import cobranzaRoutes from './modules/cobranza/cobranza.routes.js';
import arqueoRoutes from './modules/arqueo/arqueo.routes.js';
import pagosRoutes from './modules/pagos/pagos.routes.js';
import { prisma } from './db/prisma.js';
// Cargar variables de entorno desde .env
dotenv.config();
const app = express();
// Middlewares globales
app.use(cors());
app.use(express.json({ limit: '3mb' }));
// Endpoint de verificación de salud del servicio
app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'control-interno-sergio-api' });
});
// Rutas de módulos de negocio
app.use('/api/auth', authRoutes);
app.use('/api/lotes', lotesRoutes);
app.use('/api/pedidos', pedidosRoutes);
app.use('/api/cobranza', cobranzaRoutes);
app.use('/api/arqueo', arqueoRoutes);
app.use('/api/pagos', pagosRoutes);
// Manejador global de errores no capturados
app.use((err, _req, res, _next) => {
    console.error('Error no controlado en la API:', err);
    res.status(500).json({ error: 'Error interno del servidor' });
});
const PORT = Number(process.env.PORT) || 4000;
const server = app.listen(PORT, () => {
    console.log(`API corriendo en http://localhost:${PORT}`);
});
// Cierre ordenado de conexiones al detener el proceso
async function shutdown(signal) {
    try {
        console.log(`Recibida señal ${signal}. Cerrando servidor...`);
        server.close(async () => {
            await prisma.$disconnect();
            process.exit(0);
        });
    }
    catch (error) {
        console.error('Error durante el cierre ordenado:', error);
        process.exit(1);
    }
}
process.on('SIGINT', () => {
    void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
});
//# sourceMappingURL=server.js.map