import 'dotenv/config';
import jwt from 'jsonwebtoken';
export function authGuard(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Token no proporcionado' });
    }
    const token = authHeader.slice(7);
    try {
        const secret = process.env.JWT_SECRET;
        if (!secret) {
            return res.status(500).json({ error: 'JWT_SECRET no configurado' });
        }
        const payload = jwt.verify(token, secret);
        req.user = payload;
        next();
    }
    catch {
        return res.status(401).json({ error: 'Token inválido o expirado' });
    }
}
export function roleGuard(...rolesPermitidos) {
    return (req, res, next) => {
        if (!req.user || !rolesPermitidos.includes(req.user.rol)) {
            return res.status(403).json({ error: 'No tienes permisos para esta acción' });
        }
        next();
    };
}
//# sourceMappingURL=auth.js.map