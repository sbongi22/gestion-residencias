// Variables mínimas para que los módulos que leen la configuración se puedan importar en los tests.
import 'dotenv/config';
import { urlBaseDeTest } from './integration/url-base-test';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET ??= 'secreto-de-prueba-para-tests';
process.env.DATABASE_URL ??= 'postgresql://postgres:postgres@localhost:5432/residencias';
// Los tests de integración nunca usan la base de la demo.
process.env.DATABASE_URL_TEST = urlBaseDeTest();
