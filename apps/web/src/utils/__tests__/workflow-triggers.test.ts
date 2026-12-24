// @vitest-environment node
//
// Guards `.github/workflows/*.{yml,yaml}` against automatic triggers (ICR-262, Yoke Spec DL-627).
// Mirrors `plugins/yoke/lib/workflow-triggers.mjs` rule-for-rule so local tests and `yoke doctor`
// agree on which workflow triggers start on their own and which syntax forms are unreadable.

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

interface WorkflowTrigger {
  event: string;
  filters: string[];
}

type ReadWorkflowTriggersResult =
  | { ok: true; triggers: WorkflowTrigger[] }
  | { ok: false; reason: string };

const ON_KEY = /^(?:on|"on"|'on')\s*:(.*)$/;

function stripComment(s: string): string {
  let quote: string | null = null;
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (quote) {
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === "#" && (i === 0 || /\s/.test(s[i - 1] ?? ""))) {
      return s.slice(0, i);
    }
  }
  return s;
}

function unquote(s: string): string {
  const t = s.trim();
  if (
    t.length >= 2 &&
    (t[0] === '"' || t[0] === "'") &&
    t[t.length - 1] === t[0]
  ) {
    return t.slice(1, -1);
  }
  return t;
}

const unreadable = (reason: string): ReadWorkflowTriggersResult => ({
  ok: false,
  reason,
});

const bad = (s: string): boolean => /^[&*|>{!]/.test(s);

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

function readWorkflowTriggers(text: unknown): ReadWorkflowTriggersResult {
  if (typeof text !== "string") {
    return unreadable("the workflow text is not a string");
  }
  const lines = text.replace(/\r\n?/g, "\n").split("\n").map(stripComment);
  const at = lines.findIndex((l) => ON_KEY.test(l));
  if (at === -1) return unreadable("no top-level `on:` key");
  const onMatch = ON_KEY.exec(lines[at] ?? "");
  const rest = (onMatch?.[1] ?? "").trim();

  if (rest) {
    if (bad(rest)) {
      return unreadable("`on:` is an alias, a block scalar or a flow map");
    }
    if (rest.startsWith("[")) {
      if (!rest.endsWith("]")) {
        return unreadable("`on:` flow list is not closed on its line");
      }
      const events = rest.slice(1, -1).split(",").map(unquote).filter(Boolean);
      if (events.some(bad)) {
        return unreadable("`on:` flow list holds an alias or a map");
      }
      return {
        ok: true,
        triggers: events.map((event) => ({ event, filters: [] })),
      };
    }
    return { ok: true, triggers: [{ event: unquote(rest), filters: [] }] };
  }

  // Block form: lines after `on:` that are indented past column 0.
  const block: string[] = [];
  for (let i = at + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (!line.trim()) continue;
    if (indentOf(line) === 0) break;
    block.push(line);
  }
  const firstLine = block[0];
  if (firstLine === undefined) return unreadable("`on:` has no value");
  const base = indentOf(firstLine);
  const triggers: WorkflowTrigger[] = [];

  if (/^\s*-\s/.test(firstLine) || firstLine.trim() === "-") {
    for (const line of block) {
      if (indentOf(line) !== base) continue;
      const item = line.trim().replace(/^-\s*/, "").trim();
      if (!item || bad(item) || item.includes(":")) {
        return unreadable(
          "`on:` block list holds an item that is not an event name",
        );
      }
      triggers.push({ event: unquote(item), filters: [] });
    }
    return { ok: true, triggers };
  }

  let current: WorkflowTrigger | null = null;
  let childIndent: number | null = null;
  for (const line of block) {
    const ind = indentOf(line);
    const body = line.trim();
    if (ind === base) {
      const m = /^("[^"]*"|'[^']*'|[^\s:]+)\s*:(.*)$/.exec(body);
      if (!m?.[1]) {
        return unreadable("`on:` block map holds a line that is not `event:`");
      }
      const value = (m[2] ?? "").trim();
      if (value && bad(value)) {
        return unreadable(
          `event ${unquote(m[1])} has an alias, a block scalar or a flow map`,
        );
      }
      current = { event: unquote(m[1]), filters: [] };
      childIndent = null;
      triggers.push(current);
    } else if (ind > base && current) {
      if (childIndent === null) childIndent = ind;
      if (ind !== childIndent) continue;
      const m = /^(?:-\s+)?("[^"]*"|'[^']*'|[^\s:]+)\s*:/.exec(body);
      if (m?.[1]) current.filters.push(unquote(m[1]));
    } else {
      return unreadable(
        "`on:` block is indented in a way this reader does not know",
      );
    }
  }
  if (triggers.length === 0) return unreadable("`on:` has no events");
  return { ok: true, triggers };
}

function startsOnItsOwn(trigger: WorkflowTrigger): boolean {
  const { event, filters = [] } = trigger;
  if (
    event === "workflow_dispatch" ||
    event === "workflow_call" ||
    event === "release"
  ) {
    return false;
  }
  if (event === "push") {
    const named = (f: string) => filters.includes(f);
    const tagsOnly =
      (named("tags") || named("tags-ignore")) &&
      !named("branches") &&
      !named("branches-ignore");
    if (tagsOnly) return false;
  }
  return true;
}

function automaticTriggers(text: unknown): string[] | null {
  const read = readWorkflowTriggers(text);
  if (!read.ok) return null;
  return [
    ...new Set(read.triggers.filter(startsOnItsOwn).map((t) => t.event)),
  ].sort();
}

const WORKFLOWS_DIR = fileURLToPath(
  new URL("../../../../../.github/workflows/", import.meta.url),
);

const EXPECTED_WORKFLOWS = [
  "claude-code-review.yml",
  "claude.yml",
  "design-system.yml",
  "pr.yml",
  "release.yml",
  "trace-guard.yml",
];

describe("workflow-triggers parser (DL-627 / ICR-262)", () => {
  const eventsOf = (text: string): string[] => {
    const read = readWorkflowTriggers(text);
    expect(read.ok).toBe(true);
    return read.ok ? read.triggers.map((t) => t.event) : [];
  };

  it("reads scalar, flow list, block map, and block list `on:` forms", () => {
    expect(eventsOf("on: push\njobs: {}\n")).toEqual(["push"]);
    expect(eventsOf("on: [push, pull_request]\n")).toEqual([
      "push",
      "pull_request",
    ]);
    expect(
      eventsOf("on:\n  pull_request:\n  push:\n    branches: [main]\n"),
    ).toEqual(["pull_request", "push"]);
    expect(eventsOf("on:\n  - push\n  - workflow_dispatch\n")).toEqual([
      "push",
      "workflow_dispatch",
    ]);
  });

  it("reads quoted top-level `on` keys", () => {
    expect(eventsOf('"on":\n  push:\n')).toEqual(["push"]);
    expect(eventsOf("'on': workflow_dispatch\n")).toEqual([
      "workflow_dispatch",
    ]);
  });

  it("ignores comments (preserving `#` inside quotes) and blank lines", () => {
    const text = [
      "# top comment",
      'name: "CI #1"',
      "",
      "on: # inline comment",
      "  # nested comment",
      "",
      "  push: # push comment",
      "    branches: [main] # branch comment",
      "",
      "jobs:",
      "  a:",
      "    on: nope",
      "",
    ].join("\n");
    expect(readWorkflowTriggers(text)).toEqual({
      ok: true,
      triggers: [{ event: "push", filters: ["branches"] }],
    });
  });

  it("extracts child filter keys including schedule `- cron:` list items", () => {
    const text = [
      "on:",
      "  issues:",
      "    types: [opened]",
      "  schedule:",
      '    - cron: "0 8 * * 1"',
      "  workflow_dispatch:",
      "",
    ].join("\n");
    expect(readWorkflowTriggers(text)).toEqual({
      ok: true,
      triggers: [
        { event: "issues", filters: ["types"] },
        { event: "schedule", filters: ["cron"] },
        { event: "workflow_dispatch", filters: [] },
      ],
    });
  });

  it("allows workflow_dispatch, workflow_call, release, and tag-only push", () => {
    expect(startsOnItsOwn({ event: "workflow_dispatch", filters: [] })).toBe(
      false,
    );
    expect(startsOnItsOwn({ event: "workflow_call", filters: [] })).toBe(false);
    expect(startsOnItsOwn({ event: "release", filters: [] })).toBe(false);
    expect(
      automaticTriggers(
        "on:\n  workflow_dispatch:\n  workflow_call:\n  release:\n",
      ),
    ).toEqual([]);
    const dispatchWithInputs = [
      "on:",
      "  workflow_dispatch:",
      "    inputs:",
      "      pr_number:",
      '        description: "Pull request number"',
      "        required: false",
      '        default: ""',
      "        type: string",
      "",
    ].join("\n");
    expect(readWorkflowTriggers(dispatchWithInputs)).toEqual({
      ok: true,
      triggers: [{ event: "workflow_dispatch", filters: ["inputs"] }],
    });
    expect(automaticTriggers(dispatchWithInputs)).toEqual([]);
    expect(automaticTriggers(`${dispatchWithInputs}  pull_request:\n`)).toEqual(
      ["pull_request"],
    );
    expect(automaticTriggers('on:\n  push:\n    tags: ["v*"]\n')).toEqual([]);
    expect(
      automaticTriggers("on:\n  push:\n    tags-ignore: [beta]\n"),
    ).toEqual([]);
    expect(
      automaticTriggers(
        'on:\n  push:\n    tags: ["v*"]\n    paths: ["src/**"]\n',
      ),
    ).toEqual([]);
    expect(
      automaticTriggers(
        'on:\n  push:\n    tags-ignore: [beta]\n    paths-ignore: ["docs/**"]\n',
      ),
    ).toEqual([]);
  });

  it("flags branch pushes, unfiltered pushes, pull requests, schedules, and comment/issue events", () => {
    expect(automaticTriggers("on: push\n")).toEqual(["push"]);
    expect(automaticTriggers("on:\n  push:\n    branches: [main]\n")).toEqual([
      "push",
    ]);
    expect(
      automaticTriggers("on:\n  push:\n    branches-ignore: [docs]\n"),
    ).toEqual(["push"]);
    expect(
      automaticTriggers("on:\n  push:\n    tags: [v1]\n    branches: [main]\n"),
    ).toEqual(["push"]);
    expect(automaticTriggers('on:\n  push:\n    paths: ["src/**"]\n')).toEqual([
      "push",
    ]);
    expect(
      automaticTriggers(
        [
          "on:",
          "  workflow_dispatch:",
          "  pull_request:",
          "  pull_request_target:",
          "  schedule:",
          '    - cron: "0 0 * * *"',
          "  issue_comment:",
          "  issues:",
          "  pull_request_review:",
          "  pull_request_review_comment:",
          "  repository_dispatch:",
          "",
        ].join("\n"),
      ),
    ).toEqual([
      "issue_comment",
      "issues",
      "pull_request",
      "pull_request_review",
      "pull_request_review_comment",
      "pull_request_target",
      "repository_dispatch",
      "schedule",
    ]);
  });

  it("returns automatic triggers sorted and deduplicated", () => {
    expect(automaticTriggers("on: [push, pull_request, push]\n")).toEqual([
      "pull_request",
      "push",
    ]);
  });

  it("returns ok: false and null for unreadable `on:` syntax (never an empty list)", () => {
    const unreadableCases = [
      "name: X\njobs: {}\n",
      "on: { push: {} }\n",
      "on: *triggers\n",
      "on: &t push\n",
      "on: |\n  push\n",
      "on: >\n  push\n",
      "on: !custom push\n",
      "on:\n  push: { branches: [main] }\n",
      "on:\n  push: *alias\n",
      "on:\n",
      "on: [push\n",
      "on: [*alias]\n",
      "on:\n  - push: main\n",
      "on:\n  - *alias\n",
      "on:\n  -\n",
      "on:\n  not-a-mapping-key\n",
      "on:\n    push:\n  pull_request:\n",
    ];
    for (const text of unreadableCases) {
      expect(readWorkflowTriggers(text).ok, text).toBe(false);
      expect(automaticTriggers(text), text).toBeNull();
    }
    expect(readWorkflowTriggers(undefined).ok).toBe(false);
    expect(automaticTriggers(undefined)).toBeNull();
  });
});

function assertManualOnlyWorkflow(file: string, text: string): void {
  const read = readWorkflowTriggers(text);
  expect(
    read.ok,
    `${file}: unreadable \`on:\` syntax cannot be treated as safe (${read.ok ? "" : read.reason})`,
  ).toBe(true);
  expect(
    automaticTriggers(text),
    `${file}: must use manual triggers only (DL-627 / ICR-262)`,
  ).toEqual([]);
}

describe("repository .github/workflows/ manual-trigger invariant (ICR-262)", () => {
  it("contains all expected workflows and none starts on its own", () => {
    const files = readdirSync(WORKFLOWS_DIR)
      .filter((f) => /\.ya?ml$/i.test(f))
      .sort();

    expect(files).toEqual(expect.arrayContaining(EXPECTED_WORKFLOWS));

    for (const file of files) {
      const text = readFileSync(path.join(WORKFLOWS_DIR, file), "utf8");
      assertManualOnlyWorkflow(file, text);
    }
  });

  it("rejects an automatic trigger mutated into scalar or block-form manual workflow fixtures", () => {
    const scalarFixture = [
      "name: Manual Scalar Workflow",
      "",
      "on: workflow_dispatch",
      "",
      "jobs:",
      "  check:",
      "    runs-on: ubuntu-latest",
      "    steps:",
      "      - run: echo ok",
      "",
    ].join("\n");

    const blockFixture = [
      "name: Manual Block Workflow",
      "",
      "on:",
      "  workflow_dispatch:",
      "    inputs:",
      "      pr_number:",
      '        description: "Optional PR number"',
      "        required: false",
      '        default: ""',
      "        type: string",
      "",
      "jobs:",
      "  check:",
      "    runs-on: ubuntu-latest",
      "    steps:",
      "      - run: echo ok",
      "",
    ].join("\n");

    assertManualOnlyWorkflow("scalar-fixture.yml", scalarFixture);
    assertManualOnlyWorkflow("block-fixture.yml", blockFixture);

    const mutatedScalar = scalarFixture.replace(
      /^on: workflow_dispatch$/m,
      "on: [workflow_dispatch, pull_request]",
    );
    expect(mutatedScalar).not.toBe(scalarFixture);
    expect(automaticTriggers(mutatedScalar)).toEqual(["pull_request"]);
    expect(() =>
      assertManualOnlyWorkflow("scalar-fixture.yml", mutatedScalar),
    ).toThrow(/must use manual triggers only/);

    const mutatedBlock = blockFixture.replace(
      /^on:\n/m,
      "on:\n  pull_request:\n",
    );
    expect(mutatedBlock).not.toBe(blockFixture);
    expect(automaticTriggers(mutatedBlock)).toEqual(["pull_request"]);
    expect(() =>
      assertManualOnlyWorkflow("block-fixture.yml", mutatedBlock),
    ).toThrow(/must use manual triggers only/);

    const mutatedUnreadable = scalarFixture.replace(
      /^on: workflow_dispatch$/m,
      "on: { pull_request: {} }",
    );
    expect(mutatedUnreadable).not.toBe(scalarFixture);
    expect(() =>
      assertManualOnlyWorkflow("scalar-fixture.yml", mutatedUnreadable),
    ).toThrow(/unreadable `on:` syntax/);
  });
});
