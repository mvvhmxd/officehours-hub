import { fileURLToPath } from 'node:url';
import { config as loadEnv } from 'dotenv';

/**
 * Environment, loaded from the repository root rather than the workspace, because that is
 * where `neon env pull` writes `.env.local` and where `.env` lives. Values already in the
 * process environment win: a deployed Neon Function gets `DATABASE_URL` injected and has no
 * files to read.
 */
const root = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url));
for (const file of ['.env', '.env.local']) loadEnv({ path: root(file) });

export const isProd = () => process.env.NODE_ENV === 'production';
