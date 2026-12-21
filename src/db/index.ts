import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(
    process.env['DATABASE_URL']?.trim() ||
      (process.env['SQL_HOST']?.trim() &&
        process.env['SQL_USER']?.trim() &&
        process.env['SQL_DB_NAME']?.trim()),
  );
}

export const createPool = () => {
  if (!global._postgresPool) {
    const databaseUrl = process.env['DATABASE_URL']?.trim();
    const explicitSsl = process.env['SQL_SSL']?.trim().toLowerCase();
    const useSsl =
      explicitSsl === 'true'
        ? true
        : explicitSsl === 'false'
          ? false
          : Boolean(
              databaseUrl &&
                !/localhost|127\.0\.0\.1/i.test(databaseUrl) &&
                !/sslmode=disable/i.test(databaseUrl),
            );

    const baseOptions = {
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    };

    global._postgresPool = databaseUrl
      ? new Pool({
          connectionString: databaseUrl,
          ...baseOptions,
        })
      : new Pool({
          host: process.env['SQL_HOST'],
          user: process.env['SQL_USER'],
          password: process.env['SQL_PASSWORD'],
          database: process.env['SQL_DB_NAME'],
          port: process.env['SQL_PORT'] ? Number(process.env['SQL_PORT']) : undefined,
          ...baseOptions,
        });

    global._postgresPool.on('error', (err, _client) => {
      // Suppress or gracefully log idle connection termination from cloud proxy / serverless timeouts
      if (err instanceof Error && err.message.includes('Connection terminated unexpectedly')) {
        return;
      }
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
