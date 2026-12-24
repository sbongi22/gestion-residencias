import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

/** Crea un cliente de Prisma conectado a PostgreSQL mediante el driver adapter de pg. */
export function crearPrismaClient(connectionString: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

let instancia: PrismaClient | undefined;

/** Cliente compartido por la aplicación (se crea una sola vez). */
export function obtenerPrisma(): PrismaClient {
  if (!instancia) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL no está definida');
    instancia = crearPrismaClient(url);
  }
  return instancia;
}

export async function desconectarPrisma(): Promise<void> {
  await instancia?.$disconnect();
  instancia = undefined;
}
