#!/usr/bin/env node
// perm-dryrun — dry-run Claude Code permission rules before you run anything.
// Read-only: parses settings files, simulates matching, executes nothing.

import { createRequire } from "node:module";
import path from "node:path";
import os from "node:os";
import { settingsSources, loadSettingsFile } from "./settings.js";
import { dryRun } from "./verdict.js";

const require = createRequire(import.meta.url);
const pkg = require("../package.json");
const dim = (s) => `\x1b[2m${s}\x1b[0m`;
const bold = (s) => `\x1b[1m${s}\x1b[0m`;
const red = (s) => `\x1b[31m${s}\x1b[0m`;
const green = (s) => `\x1b[32m${s}\x1b[0m`;
const yellow = (s) => `\x1b[33m${s}\x1b[0m`;

function usage(code = 0) {
  console.log(`🧴 perm-dryrun v${pkg.version} — a dry run for Claude Code permission rules

Usage:
  perm-dryrun "<command>"            show which rule a Bash command matches and whether it lands in allow / ask / deny
  perm-dryrun --tool <name> "<input>"  simulate a non-Bash tool (for example WebFetch, mcp__x__y)
  perm-dryrun --list-rules          list every loaded rule and the file it comes from

Options:
  --cwd <dir>        project directory (default: current directory)
  --home <dir>       user home (tests, other users)
  --json             JSON output
  --no-color         plain text
  -h, --help         show this help
  -v, --version      print the version

Read-only: it runs no command and changes no file. Rule semantics follow
the Claude Code permissions documentation; this is a heuristic implementation, see the README for edge cases.`);
  process.exit(code);
}

function parseArgv(argv) {
  const flags = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") usage(0);
    if (a === "-v" || a === "--version") {
      console.log(pkg.version);
      process.exit(0);
    }
    if (a === "--json") flags.json = true;
    else if (a === "--no-color") flags.color = false;
    else if (a === "--cwd") flags.cwd = argv[++i];
    else if (a === "--home") flags.home = argv[++i];
    else if (a === "--list-rules") flags.listRules = true;
    else if (a === "--tool") flags.tool = argv[++i];
    else if (a.startsWith("--")) {
      console.error(`perm-dryrun: unknown option ${a}`);
      usage(1);
    } else flags._.push(a);
  }
  return flags;
}

function collectSources(flags) {
  const sources = settingsSources({
    projectDir: flags.cwd ? path.resolve(flags.cwd) : process.cwd(),
    home: flags.home || os.homedir(),
  });
  // drop absent sources entirely — a missing layer must not reach the report
  return sources
    .map((s) => ({ ...s, ...loadSettingsFile(s.file) }))
    .filter((s) => s.permissions || s.error);
}

function listRules(sources, color) {
  const d = (s) => (color ? dim(s) : s);
  for (const src of sources) {
    console.log(bold(`${src.label}  `) + d(src.file));
    if (src.error) {
      console.log(red(`  ⚠ ${src.error}`));
      continue;
    }
    for (const listName of ["deny", "ask", "allow"]) {
      for (const r of src.permissions[listName]) console.log(`  ${listName.padEnd(6)} ${r.raw}`);
    }
    const empty = ["allow", "ask", "deny"].every((l) => !src.permissions[l].length);
    if (empty) console.log(d("  (no rules)"));
  }
}

function colorFor(verdict, color) {
  const map = { deny: red, ask: yellow, allow: green, default: (s) => s };
  const paint = map[verdict] || ((s) => s);
  return color ? paint(verdict) : verdict;
}

const flags = parseArgv(process.argv.slice(2));
const color = flags.color !== false && process.stdout.isTTY;
const sources = collectSources(flags);

if (flags.listRules) {
  listRules(sources, color);
  process.exit(0);
}

const command = flags._.join(" ");
if (!command) {
  console.error('perm-dryrun: a command is required — perm-dryrun "npm run deploy"');
  process.exitCode = 1;
  process.exit(process.exitCode);
}

const tool = flags.tool || "Bash";
const result = dryRun(command, sources, { tool, specifier: command });

if (flags.json) {
  console.log(
    JSON.stringify(
      {
        sources: sources.map((s) => ({ label: s.label, file: s.file, error: s.error || undefined })),
        command,
        tool: result.tool,
        overall: result.overall,
        segments: result.segments,
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

console.log(bold(`🧴 perm-dryrun · ${result.tool}`));
console.log(dim(`   command: ${command}`));
console.log(
  `   verdict: ${colorFor(result.overall, color)}` +
    (result.overall === "ask" ? dim(" (needs confirmation)") : "") +
    (result.overall === "default" ? dim(" (no rule matched → Claude Code asks by default)") : ""),
);
console.log("");
for (const seg of result.segments) {
  console.log(`  ${colorFor(seg.verdict, color)}  ${seg.segment}`);
  console.log(dim(`      rule: ${seg.rule ?? "(no match → default behaviour)"}${seg.source ? ` ← ${seg.source}` : ""}`));
}
console.log("");
console.log(dim("   Heuristic implementation; edge cases are listed in the README. Claude Code itself has the final say."));
