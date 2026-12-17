import './config.js'; // loads the repo-root .env / .env.local
import { buildApp } from './app.js';
import { startDeadlineDigest } from './jobs/deadlineDigest.js';
import { prismaExec } from './jobs/prismaExec.js';

const app = await buildApp({ logger: true });
const port = Number(process.env.PORT ?? 3001);
await app.listen({ port, host: '0.0.0.0' });

// "After the Deadline Doctore get Email With Excel sheet" — hourly, in this process. On
// Neon the same job also runs from a Function Trigger; `digestSentAt` keeps it to one mail.
startDeadlineDigest(prismaExec);
