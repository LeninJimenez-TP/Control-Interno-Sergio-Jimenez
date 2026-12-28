import { PrismaClient, RolUsuario } from '@prisma/client';
import bcrypt from 'bcryptjs';
const prisma = new PrismaClient();
async function main() {
    const passwordHash = await bcrypt.hash('1234', 10);
    await prisma.usuario.upsert({
        where: { username: 'NORELYS' },
        update: { passwordHash, rol: RolUsuario.ADMIN, activo: true },
        create: {
            username: 'NORELYS',
            passwordHash,
            responsableNombre: 'NORELYS JIMENEZ',
            rol: RolUsuario.ADMIN,
            activo: true,
        },
    });
    await prisma.usuario.upsert({
        where: { username: 'SERGIO' },
        update: { passwordHash, rol: RolUsuario.ADMIN, activo: true },
        create: {
            username: 'SERGIO',
            passwordHash,
            responsableNombre: 'SERGIO',
            rol: RolUsuario.ADMIN,
            activo: true,
        },
    });
    console.log('Seed completado.');
}
main()
    .catch((e) => {
    console.error(e);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
//# sourceMappingURL=seed.js.map