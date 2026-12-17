import 'dotenv/config';
import { buildApp } from './app.js';
import { startDeadlineDigest } from './jobs/deadlineDigest.js';

const app = await buildApp({ logger: true });
const port = Number(process.env.PORT ?? 3001);
await app.listen({ port, host: '0.0.0.0' });

// "After the Deadline Doctore get Email With Excel sheet" — hourly, in this process only.
startDeadlineDigest();
