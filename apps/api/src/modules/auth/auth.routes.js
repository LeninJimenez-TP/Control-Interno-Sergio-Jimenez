import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { authGuard } from '../../middlewares/auth.js';
const router = Router();
const loginSchema = z.object({
    username: z.string().min(1),
    password: z.string().min(1),
});
router.post('/login', async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Usuario y contraseña requeridos' });
    }
    try {
        const username = parsed.data.username.trim().toUpperCase();
        const user = await prisma.usuario.findUnique({ where: { username } });
        if (!user || !user.activo) {
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }
        const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!ok) {
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }
        const secret = process.env.JWT_SECRET;
        if (!secret) {
            return res.status(500).json({ error: 'JWT_SECRET no configurado' });
        }
        const token = jwt.sign({
            id: user.id,
            username: user.username,
            rol: user.rol,
            responsableNombre: user.responsableNombre,
        }, secret, { expiresIn: '12h' });
        return res.json({
            token,
            user: {
                id: user.id,
                username: user.username,
                responsableNombre: user.responsableNombre,
                rol: user.rol,
            },
        });
    }
    catch (error) {
        console.error('Error en login:', error);
        return res.status(500).json({ error: 'Error al iniciar sesión' });
    }
});
router.get('/me', authGuard, (req, res) => {
    return res.json({ user: req.user });
});
export default router;
//# sourceMappingURL=auth.routes.js.map