// Data-retention CLI (ICR-139): creates the contact TTL index, backfills and prunes likes visitor
// timestamps, erases one person on request, and proves all of it end to end on staging.
//
//   pnpm --filter @idcr/web retention:staging <subcommand> [flags]
//
// Every subcommand is a dry run unless given --apply. The database comes from MONGODB_URI only.
// Bare `website` (production) needs --production, and --production --apply also needs an
// interactive confirmation that a non-interactive shell cannot give. Production runs are human-only.
// See docs/architecture/data-retention.md.
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";

import { type Db, MongoClient, ServerApiVersion } from "mongodb";

import {
  CONTACT_TTL_INDEX_NAME,
  CONTACT_TTL_SECONDS,
  ensureContactTtlIndex,
} from "../src/service/retention/contact-retention";
import {
  eraseByRequest,
  maskEmail,
  normalizeEmail,
} from "../src/service/retention/erase";
import {
  backfillLegacyLikeTimestamps,
  pruneExpiredLikeVisitors,
  VISITOR_RETENTION_MS,
} from "../src/service/retention/likes-retention";

const COMMANDS = [
  "contact-ttl",
  "backfill-likes",
  "prune-likes",
  "erase",
  "prove",
] as const;
export type Command = (typeof COMMANDS)[number];

export interface Flags {
  apply: boolean;
  production: boolean;
  email?: string;
  visitorId?: string;
}

export type ParsedArgs =
  | { ok: true; command: Command; flags: Flags }
  | { ok: false; reason: string };

export type TargetDecision =
  | { ok: true; production: boolean }
  | { ok: false; reason: string };

const DB_NAME = /^website(-(staging|test|qa|e2e))?$/;
const PRODUCTION_DB = "website";
const USAGE =
  "usage: data-retention <contact-ttl|backfill-likes|prune-likes|erase|prove> " +
  "[--apply] [--production] [--email <addr>] [--visitor-id <uuid>]";

export function parseArgs(argv: readonly string[]): ParsedArgs {
  const [command, ...rest] = argv;
  if (!command || !(COMMANDS as readonly string[]).includes(command)) {
    return { ok: false, reason: `unknown or missing subcommand. ${USAGE}` };
  }
  const flags: Flags = { apply: false, production: false };
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === "--apply") flags.apply = true;
    else if (arg === "--production") flags.production = true;
    else if (arg === "--email" || arg === "--visitor-id") {
      const value = rest[i + 1];
      if (!value || value.startsWith("--")) {
        return { ok: false, reason: `${arg} needs a value` };
      }
      if (arg === "--email") flags.email = value;
      else flags.visitorId = value;
      i += 1;
    } else {
      return { ok: false, reason: `unknown flag ${arg}. ${USAGE}` };
    }
  }
  if (command === "erase" && !flags.email && !flags.visitorId) {
    return { ok: false, reason: "erase needs --email, --visitor-id, or both" };
  }
  return { ok: true, command: command as Command, flags };
}

export function resolveTarget(
  dbName: string,
  command: Command,
  flags: Pick<Flags, "production">,
): TargetDecision {
  if (!DB_NAME.test(dbName)) {
    return {
      ok: false,
      reason: `database "${dbName}" is not a website database (website, or website-staging|test|qa|e2e)`,
    };
  }
  const isProduction = dbName === PRODUCTION_DB;
  if (command === "prove" && isProduction) {
    return {
      ok: false,
      reason: "prove writes probe data and never runs on production",
    };
  }
  if (isProduction && !flags.production) {
    return {
      ok: false,
      reason: "production database: pass --production to confirm the target",
    };
  }
  if (!isProduction && flags.production) {
    return {
      ok: false,
      reason: `--production does not match database "${dbName}"`,
    };
  }
  return { ok: true, production: isProduction };
}

export interface CliDeps {
  env: Record<string, string | undefined>;
  isTTY: boolean;
  createClient: (uri: string) => MongoClient;
  confirm: (question: string) => Promise<boolean>;
  log: (line: string) => void;
  error: (line: string) => void;
}

const realDeps = (): CliDeps => ({
  env: process.env,
  isTTY: Boolean(process.stdin.isTTY),
  createClient: (uri) =>
    new MongoClient(uri, {
      // Same options as src/service/database.service.ts and check-mongo-pool.mjs.
      serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
      },
      maxPoolSize: 10,
      maxIdleTimeMS: 60_000,
    }),
  confirm: async (question) => {
    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    try {
      return (await rl.question(question)).trim() === "website";
    } finally {
      rl.close();
    }
  },
  log: (line) => console.log(line),
  error: (line) => console.error(line),
});

const EXIT_OK = 0;
const EXIT_FAILED = 1;
const EXIT_REFUSED = 2;

export async function main(
  argv: readonly string[] = process.argv.slice(2),
  deps: CliDeps = realDeps(),
): Promise<number> {
  const parsed = parseArgs(argv);
  if (!parsed.ok) {
    deps.error(parsed.reason);
    return EXIT_REFUSED;
  }
  const { command, flags } = parsed;

  const uri = deps.env.MONGODB_URI;
  if (!uri) {
    deps.error("MONGODB_URI is not set.");
    return EXIT_REFUSED;
  }
  // Parsing the URI does not connect: the target is decided before any socket opens.
  const dbName = new MongoClient(uri).db().databaseName;
  const target = resolveTarget(dbName, command, flags);
  if (!target.ok) {
    deps.error(`Refusing to run: ${target.reason}.`);
    return EXIT_REFUSED;
  }
  if (target.production && flags.apply) {
    if (!deps.isTTY) {
      deps.error(
        "Refusing --production --apply: it needs an interactive terminal to confirm.",
      );
      return EXIT_REFUSED;
    }
    if (
      !(await deps.confirm(
        `PRODUCTION write (${command}). Type "website" to continue: `,
      ))
    ) {
      deps.error("Not confirmed. Nothing was changed.");
      return EXIT_REFUSED;
    }
  }

  deps.log(
    `database: ${dbName}  command: ${command}  mode: ${flags.apply ? "APPLY" : "dry run"}`,
  );
  const client = deps.createClient(uri);
  try {
    await client.connect();
    const db = client.db();
    return await run(command, flags, db, deps);
  } catch (error) {
    deps.error(
      `${command} failed: ${error instanceof Error ? error.message : "unknown error"}`,
    );
    return EXIT_FAILED;
  } finally {
    await client.close();
  }
}

async function run(
  command: Command,
  flags: Flags,
  db: Db,
  deps: CliDeps,
): Promise<number> {
  const now = new Date();
  const print = (value: unknown) => deps.log(JSON.stringify(value, null, 2));
  switch (command) {
    case "contact-ttl": {
      const result = await ensureContactTtlIndex(db, {
        now,
        apply: flags.apply,
      });
      print(result);
      if (typeof result.plan === "object") {
        deps.error(
          `An index on createdAt named "${result.plan.conflict}" already exists. Resolve it by hand.`,
        );
        return EXIT_FAILED;
      }
      return EXIT_OK;
    }
    case "backfill-likes":
      print(
        await backfillLegacyLikeTimestamps(db, { now, apply: flags.apply }),
      );
      return EXIT_OK;
    case "prune-likes":
      print(await pruneExpiredLikeVisitors(db, { now, apply: flags.apply }));
      return EXIT_OK;
    case "erase": {
      const result = await eraseByRequest(db, {
        email: flags.email,
        visitorId: flags.visitorId,
        apply: flags.apply,
      });
      print({
        email: flags.email ? maskEmail(normalizeEmail(flags.email)) : undefined,
        ...result,
      });
      return EXIT_OK;
    }
    case "prove":
      return prove(db, flags, deps);
  }
}

interface Check {
  readonly check: string;
  readonly pass: boolean;
  readonly detail: string;
}

const DAY = 86_400_000;
const TTL_POLL_MS = 5_000;
const TTL_POLL_LIMIT_MS = 180_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** End-to-end proof on a non-production database. Probe data only; cleaned up in `finally`. */
async function prove(db: Db, flags: Flags, deps: CliDeps): Promise<number> {
  if (!flags.apply) {
    deps.log(
      "prove writes probe documents and creates the contact TTL index. Re-run with --apply.",
    );
    return EXIT_OK;
  }
  const runId = randomUUID().slice(0, 8);
  const now = new Date();
  const checks: Check[] = [];
  const record = (check: string, pass: boolean, detail: string) =>
    checks.push({ check, pass, detail });

  const slugPrefix = `**retention-probe**/${runId}/`;
  const probeEmail = `retention-probe+${runId}@example.invalid`;
  const contact = db.collection("contact");
  const likes = db.collection("likes");
  const [
    oldVisitor,
    freshVisitor,
    legacyOldVisitor,
    legacyFreshVisitor,
    orphanId,
    keptVisitor,
  ] = [
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
  ];
  const cutoff = new Date(now.getTime() - VISITOR_RETENTION_MS);
  const probeSlugRegex = `^${slugPrefix.replace(/\*/g, "\\*")}`;
  const countOf = async (suffix: string) =>
    (await likes.findOne({ slug: `${slugPrefix}${suffix}` }))?.count;

  try {
    const index = await ensureContactTtlIndex(db, { now, apply: true });
    record(
      "TTL index",
      index.plan === "present" || (index.plan === "create" && index.created),
      `${CONTACT_TTL_INDEX_NAME}, ${CONTACT_TTL_SECONDS}s, plan ${JSON.stringify(index.plan)}`,
    );

    const probe = (createdAt: Date) => ({
      name: "retention probe",
      email: probeEmail,
      subject: "[ICR-139 retention probe]",
      message: "probe",
      createdAt,
    });
    const oldContact = await contact.insertOne(
      probe(new Date(now.getTime() - 731 * DAY)),
    );
    await contact.insertOne(probe(now));

    await likes.insertMany([
      {
        slug: `${slugPrefix}a`,
        count: 5,
        updatedAt: now,
        visitors: [oldVisitor, freshVisitor],
        visitorLikedAt: [
          { id: oldVisitor, at: new Date(now.getTime() - 400 * DAY) },
          { id: freshVisitor, at: new Date(now.getTime() - DAY) },
        ],
      },
      {
        slug: `${slugPrefix}b`,
        count: 2,
        updatedAt: new Date(now.getTime() - 400 * DAY),
        visitors: [legacyOldVisitor],
      },
      {
        slug: `${slugPrefix}c`,
        count: 3,
        updatedAt: new Date(now.getTime() - 10 * DAY),
        visitors: [legacyFreshVisitor],
      },
      {
        slug: `${slugPrefix}d`,
        count: 4,
        updatedAt: now,
        visitors: [keptVisitor],
        visitorLikedAt: [
          { id: orphanId, at: new Date(now.getTime() - 400 * DAY) },
          { id: keptVisitor, at: new Date(now.getTime() - 400 * DAY) },
          { id: keptVisitor, at: new Date(now.getTime() - DAY) },
        ],
      },
    ]);
    const before = [
      await countOf("a"),
      await countOf("b"),
      await countOf("c"),
      await countOf("d"),
    ];

    const prune1 = await pruneExpiredLikeVisitors(db, {
      now,
      apply: true,
      slugPrefix,
    });
    const docB = await likes.findOne({ slug: `${slugPrefix}b` });
    record(
      "prune: stale id removed, legacy ids kept before backfill",
      prune1.visitorsRemoved === 1 && docB?.visitors?.length === 1,
      `removed ${prune1.visitorsRemoved}`,
    );
    const docD = await likes.findOne({ slug: `${slugPrefix}d` });
    const docDEntries = Array.isArray(docD?.visitorLikedAt)
      ? docD.visitorLikedAt
      : [];
    record(
      "prune: orphaned and superseded old timestamps removed, kept visitor and count unchanged",
      docD?.count === 4 &&
        docD?.visitors?.length === 1 &&
        docD.visitors[0] === keptVisitor &&
        docDEntries.length === 1 &&
        docDEntries[0]?.id === keptVisitor &&
        docDEntries[0]?.at instanceof Date &&
        docDEntries[0].at >= cutoff,
      `visitors ${docD?.visitors?.length ?? 0}, entries ${docDEntries.length}, count ${docD?.count ?? "missing"}`,
    );

    const backfill1 = await backfillLegacyLikeTimestamps(db, {
      now,
      apply: true,
      slugPrefix,
    });
    const backfill2 = await backfillLegacyLikeTimestamps(db, {
      now,
      apply: true,
      slugPrefix,
    });
    record(
      "backfill: stamps legacy ids, second run adds nothing",
      backfill1.entriesAdded === 2 && backfill2.entriesAdded === 0,
      `first ${backfill1.entriesAdded}, second ${backfill2.entriesAdded}`,
    );

    const prune2 = await pruneExpiredLikeVisitors(db, {
      now,
      apply: true,
      slugPrefix,
    });
    const docA = await likes.findOne({ slug: `${slugPrefix}a` });
    const docBAfter = await likes.findOne({ slug: `${slugPrefix}b` });
    const docC = await likes.findOne({ slug: `${slugPrefix}c` });
    record(
      "prune: stale legacy id removed after backfill, fresh ids kept",
      prune2.visitorsRemoved === 1 &&
        docA?.visitors?.length === 1 &&
        docA.visitors[0] === freshVisitor &&
        docBAfter?.visitors?.length === 0 &&
        docC?.visitors?.[0] === legacyFreshVisitor,
      `removed ${prune2.visitorsRemoved}`,
    );
    const staleLeft = await likes.countDocuments({
      slug: { $regex: probeSlugRegex },
      "visitorLikedAt.at": { $lt: cutoff },
    });
    record(
      "prune: no probe document keeps an entry older than the cutoff",
      staleLeft === 0,
      `stale docs remaining ${staleLeft}`,
    );

    const after = [
      await countOf("a"),
      await countOf("b"),
      await countOf("c"),
      await countOf("d"),
    ];
    record(
      "counts unchanged by backfill and prune",
      JSON.stringify(before) === JSON.stringify(after),
      `before ${JSON.stringify(before)}, after ${JSON.stringify(after)}`,
    );

    const started = Date.now();
    let oldGone = false;
    while (Date.now() - started < TTL_POLL_LIMIT_MS) {
      oldGone =
        (await contact.countDocuments({ _id: oldContact.insertedId })) === 0;
      if (oldGone) break;
      await sleep(TTL_POLL_MS);
    }
    const freshLeft = await contact.countDocuments({ email: probeEmail });
    record(
      "TTL: old probe contact deleted, fresh one kept",
      oldGone && freshLeft === 1,
      `old gone: ${oldGone} after ${Math.round((Date.now() - started) / 1000)}s, fresh remaining ${freshLeft}`,
    );

    const erased = await eraseByRequest(db, {
      email: probeEmail.toUpperCase(),
      visitorId: freshVisitor,
      apply: true,
    });
    const docAErased = await likes.findOne({ slug: `${slugPrefix}a` });
    record(
      "erase: probe email and visitor removed, count kept",
      erased.contact.deleted === 1 &&
        erased.likes.modified === 1 &&
        docAErased?.visitors?.length === 0 &&
        docAErased.visitorLikedAt?.length === 0 &&
        docAErased.count === 5,
      `contact deleted ${erased.contact.deleted}, likes modified ${erased.likes.modified}`,
    );
  } catch (error) {
    record(
      "prove run",
      false,
      error instanceof Error ? error.message : "unknown error",
    );
  } finally {
    const leftoverContacts = await contact.deleteMany({ email: probeEmail });
    const leftoverLikes = await likes.deleteMany({
      slug: { $regex: probeSlugRegex },
    });
    record(
      "probes cleaned up",
      true,
      `contact removed ${leftoverContacts.deletedCount}, likes removed ${leftoverLikes.deletedCount}`,
    );
  }

  for (const row of checks) {
    deps.log(`${row.pass ? "PASS" : "FAIL"}  ${row.check}  (${row.detail})`);
  }
  const failed = checks.filter((row) => !row.pass).length;
  deps.log(
    failed === 0
      ? "prove: all checks passed"
      : `prove: ${failed} check(s) FAILED`,
  );
  return failed === 0 ? EXIT_OK : EXIT_FAILED;
}

// apps/web is CommonJS, so no top-level await and no import.meta: run only when invoked directly.
if (process.argv[1]?.endsWith("data-retention.ts")) {
  void main().then((code) => {
    process.exitCode = code;
  });
}
