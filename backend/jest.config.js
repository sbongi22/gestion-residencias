/** @type {import('jest').Config} */
const base = {
  testEnvironment: 'node',
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json' }],
  },
  // El cliente de Prisma generado importa con extensión .js (moduleResolution node16): apunta al .ts
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  setupFiles: ['<rootDir>/tests/setup-env.ts'],
  clearMocks: true,
};

module.exports = {
  projects: [
    // Sin base de datos: services con repositorios simulados y reglas de dominio.
    { ...base, displayName: 'unit', testMatch: ['<rootDir>/tests/unit/**/*.test.ts'] },
    // Contra PostgreSQL real, en una base de test aparte (ver tests/integration/preparar-base.ts).
    {
      ...base,
      displayName: 'integracion',
      testMatch: ['<rootDir>/tests/integration/**/*.test.ts'],
      globalSetup: '<rootDir>/tests/integration/preparar-base.ts',
    },
  ],
};
