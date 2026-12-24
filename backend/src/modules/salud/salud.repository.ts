import type { PrismaClient } from '../../generated/prisma/client';

export interface SaludRepository {
  baseDisponible(): Promise<boolean>;
}

export class PrismaSaludRepository implements SaludRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async baseDisponible(): Promise<boolean> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
