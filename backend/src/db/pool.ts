import { Pool } from 'pg';
import { env } from '../config/env';

export const pool = new Pool({ connectionString: env.databaseUrl });

export const query = <T = any>(text: string, params: unknown[] = []): Promise<T[]> =>
  pool.query(text, params).then((r) => r.rows as T[]);
