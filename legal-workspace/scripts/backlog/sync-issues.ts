/**
 * Mirrors docs/tickets.csv into GitHub issues: one issue per LW ticket,
 * titled "LW-NNN · Title", with priority, milestone and status labels, closed
 * when the ticket is Done. tickets.csv is the source of truth; edit it, then
 * run this script. Issue bodies are generated and should not be edited.
 *
 * Usage (from legal-workspace/, with an authenticated GitHub CLI):
 *   npm run backlog:issues              # report differences; exit 1 if any
 *   npm run backlog:issues -- --apply   # create and update issues to match
 *
 * Every gh call receives an argument array, with bodies on standard input,
 * so no ticket text is ever interpreted by a shell.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const csvPath = path.join(appDirectory, "docs", "tickets.csv");
const HEADER = [
  "id",
  "priority",
  "milestone",
  "title",
  "status",
  "depends_on",
  "goal",
  "acceptance_1",
  "acceptance_2",
  "acceptance_3",
] as const;

interface Ticket {
  readonly id: string;
  readonly priority: string;
  readonly milestone: string;
  readonly title: string;
  readonly status: string;
  readonly dependsOn: readonly string[];
  readonly goal: string;
  readonly criteria: readonly string[];
}

interface Issue {
  readonly number: number;
  readonly title: string;
  readonly body: string;
  readonly state: "OPEN" | "CLOSED";
  readonly labels: readonly string[];
}

// ---------------------------------------------------------------------------
// CSV (RFC 4180: quoted fields, doubled quotes, line breaks inside quotes)
// ---------------------------------------------------------------------------

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }
  if (quoted) throw new Error("tickets.csv has an unterminated quoted field.");
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function loadTickets(): Ticket[] {
  const [header, ...rows] = parseCsv(readFileSync(csvPath, "utf8"));
  if (header === undefined || header.join(",") !== HEADER.join(",")) {
    throw new Error("tickets.csv does not have the expected header.");
  }
  return rows.map((cells) => {
    if (cells.length !== HEADER.length) {
      throw new Error(
        `tickets.csv row ${cells[0] ?? "?"} has ${cells.length} fields.`,
      );
    }
    const value = (name: (typeof HEADER)[number]) =>
      cells[HEADER.indexOf(name)] ?? "";
    return {
      id: value("id"),
      priority: value("priority"),
      milestone: value("milestone"),
      title: value("title"),
      status: value("status"),
      dependsOn: value("depends_on")
        .split(";")
        .filter((id) => id !== ""),
      goal: value("goal"),
      criteria: [
        value("acceptance_1"),
        value("acceptance_2"),
        value("acceptance_3"),
      ],
    };
  });
}

// ---------------------------------------------------------------------------
// GitHub CLI
// ---------------------------------------------------------------------------

function gh(args: readonly string[], input?: string): string {
  const result = spawnSync("gh", args, {
    encoding: "utf8",
    input,
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(
      `gh ${args.slice(0, 2).join(" ")} failed: ${result.stderr.trim()}`,
    );
  }
  return result.stdout;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseIssue(value: unknown): Issue {
  if (
    !isRecord(value) ||
    typeof value.number !== "number" ||
    typeof value.title !== "string" ||
    typeof value.body !== "string" ||
    (value.state !== "OPEN" && value.state !== "CLOSED") ||
    !Array.isArray(value.labels)
  ) {
    throw new Error("Unexpected issue data from gh.");
  }
  const labels = value.labels.map((label) => {
    if (!isRecord(label) || typeof label.name !== "string") {
      throw new Error("Unexpected label data from gh.");
    }
    return label.name;
  });
  return {
    number: value.number,
    title: value.title,
    body: value.body,
    state: value.state,
    labels,
  };
}

function listIssues(): Issue[] {
  const parsed: unknown = JSON.parse(
    gh([
      "issue",
      "list",
      "--state",
      "all",
      "--limit",
      "1000",
      "--json",
      "number,title,body,state,labels",
    ]),
  );
  if (!Array.isArray(parsed)) throw new Error("Unexpected issue list from gh.");
  return parsed.map(parseIssue);
}

// ---------------------------------------------------------------------------
// Expected issue content
// ---------------------------------------------------------------------------

const MANAGED_LABEL = /^(ticket|priority: .+|milestone: .+|status: .+)$/;

const LABEL_SPECS: Readonly<
  Record<string, { color: string; description: string }>
> = {
  ticket: {
    color: "0f766e",
    description: "Mirrors a ticket in docs/tickets.csv",
  },
  "priority: P0": { color: "b91c1c", description: "MVP" },
  "priority: P1": { color: "c2410c", description: "Expansion" },
  "priority: P2": { color: "a16207", description: "Future" },
  "status: done": { color: "15803d", description: "All criteria evidenced" },
  "status: ready": {
    color: "1d4ed8",
    description: "Dependencies met; may start",
  },
  "status: planned": {
    color: "6b7280",
    description: "Waiting on dependencies",
  },
};

function titleFor(ticket: Ticket): string {
  return `${ticket.id} · ${ticket.title}`;
}

function labelsFor(ticket: Ticket): string[] {
  return [
    "ticket",
    `priority: ${ticket.priority}`,
    `milestone: ${ticket.milestone}`,
    `status: ${ticket.status.toLowerCase()}`,
  ];
}

function bodyFor(ticket: Ticket, numbers: ReadonlyMap<string, number>): string {
  const dependencies =
    ticket.dependsOn.length === 0
      ? "None"
      : ticket.dependsOn
          .map((id) => {
            const number = numbers.get(id);
            return number === undefined ? id : `${id} (#${number})`;
          })
          .join(", ");
  return [
    "<!-- Generated from legal-workspace/docs/tickets.csv by npm run backlog:issues. Edit the CSV, not this issue. -->",
    `**Goal:** ${ticket.goal}`,
    `**Priority:** ${ticket.priority} · **Milestone:** ${ticket.milestone} · **Status:** ${ticket.status}`,
    `**Depends on:** ${dependencies}`,
    "### Acceptance criteria",
    ticket.criteria
      .map((criterion, index) => `${index + 1}. ${criterion}`)
      .join("\n"),
    "Scope and criteria are governed by `legal-workspace/docs/tickets.csv`; criterion evidence is recorded in `legal-workspace/DEVELOPMENT_STATUS.md`.",
  ].join("\n\n");
}

function expectedState(ticket: Ticket): Issue["state"] {
  return ticket.status === "Done" ? "CLOSED" : "OPEN";
}

function managed(labels: readonly string[]): string[] {
  return labels.filter((label) => MANAGED_LABEL.test(label)).sort();
}

function issueByTicket(issues: readonly Issue[]): Map<string, Issue> {
  const map = new Map<string, Issue>();
  for (const issue of issues) {
    const id = /^(LW-\d{3}) · /.exec(issue.title)?.[1];
    if (id === undefined) continue;
    if (map.has(id))
      throw new Error(`More than one issue is titled for ${id}.`);
    map.set(id, issue);
  }
  return map;
}

function differences(
  tickets: readonly Ticket[],
  issues: readonly Issue[],
): string[] {
  const byTicket = issueByTicket(issues);
  const numbers = new Map(
    [...byTicket].map(([id, issue]) => [id, issue.number]),
  );
  const problems: string[] = [];
  for (const ticket of tickets) {
    const issue = byTicket.get(ticket.id);
    if (issue === undefined) {
      problems.push(`${ticket.id}: no issue`);
      continue;
    }
    if (issue.title !== titleFor(ticket))
      problems.push(`${ticket.id}: title differs`);
    if (issue.body.trim() !== bodyFor(ticket, numbers).trim()) {
      problems.push(`${ticket.id}: body differs`);
    }
    if (
      managed(issue.labels).join("|") !==
      [...labelsFor(ticket)].sort().join("|")
    ) {
      problems.push(`${ticket.id}: labels differ`);
    }
    if (issue.state !== expectedState(ticket))
      problems.push(`${ticket.id}: state differs`);
  }
  const known = new Set(tickets.map((ticket) => ticket.id));
  for (const id of byTicket.keys()) {
    if (!known.has(id))
      problems.push(`${id}: issue has no ticket in tickets.csv`);
  }
  return problems;
}

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------

function ensureLabels(tickets: readonly Ticket[]): void {
  const names = new Set(tickets.flatMap(labelsFor));
  for (const name of names) {
    const spec = LABEL_SPECS[name] ?? {
      color: "4b5563",
      description: "Milestone in DEVELOPMENT_PLAN.md",
    };
    gh([
      "label",
      "create",
      name,
      "--color",
      spec.color,
      "--description",
      spec.description,
      "--force",
    ]);
  }
}

function apply(tickets: readonly Ticket[]): void {
  ensureLabels(tickets);
  let issues = listIssues();
  const existing = issueByTicket(issues);
  for (const ticket of tickets) {
    if (existing.has(ticket.id)) continue;
    const args = [
      "issue",
      "create",
      "--title",
      titleFor(ticket),
      "--body-file",
      "-",
    ];
    for (const label of labelsFor(ticket)) args.push("--label", label);
    const url = gh(args, bodyFor(ticket, new Map())).trim();
    console.log(`created ${ticket.id}: ${url}`);
  }

  issues = listIssues();
  const byTicket = issueByTicket(issues);
  const numbers = new Map(
    [...byTicket].map(([id, issue]) => [id, issue.number]),
  );
  for (const ticket of tickets) {
    const issue = byTicket.get(ticket.id);
    if (issue === undefined)
      throw new Error(`${ticket.id} has no issue after creation.`);
    const number = String(issue.number);
    const body = bodyFor(ticket, numbers);
    const wanted = labelsFor(ticket);
    const current = managed(issue.labels);
    const edit = ["issue", "edit", number];
    if (issue.title !== titleFor(ticket))
      edit.push("--title", titleFor(ticket));
    for (const label of wanted)
      if (!current.includes(label)) edit.push("--add-label", label);
    for (const label of current)
      if (!wanted.includes(label)) edit.push("--remove-label", label);
    const bodyChanged = issue.body.trim() !== body.trim();
    if (bodyChanged) edit.push("--body-file", "-");
    if (edit.length > 3) gh(edit, bodyChanged ? body : undefined);
    if (issue.state !== expectedState(ticket)) {
      gh(
        expectedState(ticket) === "CLOSED"
          ? ["issue", "close", number, "--reason", "completed"]
          : ["issue", "reopen", number],
      );
    }
  }
}

const tickets = loadTickets();
if (process.argv.includes("--apply")) {
  apply(tickets);
}
const problems = differences(tickets, listIssues());
for (const problem of problems) console.log(problem);
console.log(
  problems.length === 0
    ? `GitHub issues match tickets.csv (${tickets.length} tickets).`
    : `${problems.length} difference(s) between GitHub issues and tickets.csv.`,
);
process.exit(problems.length === 0 ? 0 : 1);
