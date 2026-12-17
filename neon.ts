import { defineConfig } from "@neon/config/v1";

/**
 * Neon services for OfficeHours Hub — infrastructure as code.
 *
 * `neon deploy` reconciles the branch with this file. What each service is for:
 *
 * - **Postgres** — every project has it. The schema is Prisma's
 *   (`server/prisma/migrations`), applied with `prisma migrate deploy` over
 *   `DATABASE_URL_UNPOOLED`; the API queries over the pooled `DATABASE_URL`.
 * - **buckets.pictures** — profile pictures and team pictures. Rows keep the object key and
 *   the API signs a URL on read (`server/src/storage.ts`). Private, so a student's photo is
 *   not readable by URL alone. (`neon init` created a `public_read` bucket named `uploads`,
 *   and a bucket's access level is fixed at creation, so this one was made instead; `uploads`
 *   was verified empty and unreferenced, then deleted.)
 * - **functions.digest** — the deadline spreadsheet job, run by the trigger below, next to
 *   the data and without a process that has to stay alive.
 * - **auth / aiGateway / preview.realtime** — provisioned, not wired into the app. The hub
 *   already has its own sessions (cookie + CSRF + bcrypt), has nothing to ask a model, and
 *   nothing on screen that has to update without a reload. Wiring any of them is a product
 *   decision, not a configuration one.
 */
export default defineConfig({
  preview: {
    realtime: true,
  },
  auth: true,
  aiGateway: true,
  functions: {
    digest: {
      name: "Deadline digest",
      source: "./server/functions/digest.ts",
      env: {
        // Lets a human run the job by hand; the trigger authenticates itself.
        DIGEST_SECRET: { value: process.env.DIGEST_SECRET, required: true },
      },
    },
  },
  buckets: {
    // Private: pictures are read through a signed URL the API mints, not anonymously.
    pictures: { access: "private" },
  },
  triggers: {
    "deadline-digest-hourly": {
      type: "schedule",
      function: "digest",
      // Every hour, on the hour, UTC.
      cron: "0 * * * *",
    },
  },
  // Branch policy: per-branch tuning
  branch: (branch) => {
    if (branch.isDefault) {
      // Default branch: no overrides, uses project defaults
      return {};
    }
    if (!branch.exists) {
      // New non-default branches: auto-expire
      // Run `neon checkout <name>` to create a new branch with these settings
      return { ttl: "7d" };
    }
    // Existing branch: no changes
    return {};
  },
});
