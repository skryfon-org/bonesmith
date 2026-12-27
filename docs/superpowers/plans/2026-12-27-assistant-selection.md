# Assistant Selection (`--assistant`) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users pick `--assistant kiro|claude|codex` and get agent files for that tool only, generated from the existing layer content.

**Architecture:** `assistant` becomes an ordinary axis whose layers set `assistantFormat`. Render keeps composing the Kiro-shaped source in memory. A writer chosen by `assistantFormat` then either keeps it (`kiro`) or converts it and drops the `.kiro/` entries (`claude`, `codex`).

**Tech Stack:** TypeScript 6.0.3 on Node >= 24.11 (type stripping), zod, vitest. New dev dependency: `smol-toml` 1.9.1 (tests only).

**Spec:** `docs/superpowers/specs/2026-12-27-assistant-selection-design.md`

**Start condition:** v1 is released. Before Task 1, branch from the released `main` and re-check the formats in the spec's section 9 against the current docs.

## Global Constraints

- Output for `kiro` is byte-identical to v1.
- Core never compares `choices.assistant`; it looks up the writer by `assistantFormat`.
- Exactly one selected layer sets `assistantFormat`; none or two is an error.
- No new runtime dependencies. Dev dependencies are pinned exactly.
- Writers are pure: no network, processes or file system.
- `CLAUDE.md` under 200 lines; `AGENTS.md` under 32 KiB (32768 bytes).
- Errors are `BonesmithError`s that name the file or layer and the fix.
- Source imports use `.ts` extensions; no `any`.
- Unit, snapshot and lint tests spawn no processes and use no network.
- Every task ends with `npm run typecheck && npm run lint && npm test` passing before its commit.

## Review Focus

1. A v1 script that passes every flag, without `--yes` or a terminal: must still work and produce `.kiro/` (Task 5).
2. Guidance containing a code block with `# comment` lines: comments must not become headings (Task 3).
3. A description or glob with `: `, quotes or a leading `*`: must still be valid YAML and TOML (Tasks 3 and 4).
4. A layer that ships its own `CLAUDE.md`, `AGENTS.md` or `.mcp.json`: a `FILE_COLLISION`, never a silent overwrite (Tasks 3 and 4).
5. A layer that later adds another always-loaded steering file: it must appear in the main file, not vanish (Task 3).

## File Structure

| File | Responsibility |
|---|---|
| `src/assistants/types.ts` | `AssistantWriter`, `AssistantInput` |
| `src/assistants/index.ts` | `WRITERS` registry, `selectWriter` |
| `src/assistants/kiro.ts` | Kiro writer |
| `src/assistants/guidance.ts` | Shared conversion: front matter, headings, references, main file, prompts |
| `src/assistants/claude.ts`, `src/assistants/codex.ts` | The two new writers |
| `src/kiro.ts` | Stays the composer of source content; `buildAgents` becomes `composeAgents` |
| `templates/assistant/{kiro,claude,codex}/layer.json` | Options and their wording patches |

---

### Task 1: Freeze today's Kiro output

**Files:**
- Create: `test/snapshot/kiro-baseline.test.ts`, `test/snapshot/__snapshots__/kiro-baseline.snap`
- Create: `test/snapshot/combos.ts` (combination lists, moved out of `app.test.ts` and `library.test.ts`)
- Modify: `test/snapshot/app.test.ts`, `test/snapshot/library.test.ts`

**Interfaces:**
- Produces, in `test/snapshot/combos.ts`:
  - `interface Combo { key: string; selections: Record<string, string> }`
  - `appCombos: readonly Combo[]` (84), `libraryCombos: readonly Combo[]` (14), same keys and order as today
  - `renderCombo(combo: Combo): RenderedProject`, cached, using `pmVars("npm", "demo-app")` for apps and `"demo-lib"` for libraries. Task 5 adds a second parameter.

- [ ] **Step 1: Extract `combos.ts`** and use it in both existing suites. Run `npx vitest run --project snapshot`. Expected: PASS with no snapshot changes.

- [ ] **Step 2: Write the baseline test**

```ts
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

it("kiro output matches v1", async () => {
  const lines = [...appCombos, ...libraryCombos].flatMap((c) => [
    `## ${c.selections.type} ${c.key}`,
    ...[...renderCombo(c).tree].map(([path, e]) =>
      path.startsWith(".kiro/") || path === "README.md" ? `${path} ${sha(e.bytes)}` : path),
  ]);
  await expect(`${lines.join("\n")}\n`).toMatchFileSnapshot("__snapshots__/kiro-baseline.snap");
});
```

- [ ] **Step 3: Create the snapshot** with `npx vitest run --project snapshot -u`, then run again without `-u`. Expected: PASS. No later task may run `-u` on this file.

- [ ] **Step 4: Commit** `test: freeze v1 kiro output for every combination`

---

### Task 2: Writer interface and the Kiro writer

**Files:**
- Create: `src/assistants/types.ts`, `src/assistants/index.ts`, `src/assistants/kiro.ts`, `test/unit/assistants.test.ts`
- Modify: `src/layers.ts` (manifest schema), `src/kiro.ts`, `src/render.ts`, `test/unit/kiro.test.ts`
- Modify: `templates/base/layer.json` and `test/fixtures/templates-{basic,render,bad-anchor}/base/layer.json` (add `"assistantFormat": "kiro"`)
- Regenerate: `templates/layer.schema.json` (`npm run schema`)

**Interfaces:**
- Produces, in `src/layers.ts`: `ASSISTANT_FORMATS = ["kiro"] as const`, `type AssistantFormat = (typeof ASSISTANT_FORMATS)[number]`, and an optional top-level manifest field `assistantFormat` (not allowed in variants).
- Produces, in `src/kiro.ts`:

```ts
export interface ComposedAgent { portable: boolean; file: string; agent: KiroAgent } // file: source path, for errors
export function composeAgents(
  sources: ReadonlyMap<string, AgentSource>, contribs: readonly Contribution[],
  servers: MergedServers, tree: VirtualTree,
): ComposedAgent[];
export function mcpSection(servers: MergedServers, pinned: ReadonlyMap<string, string>, note?: string): string | undefined;
```

- Produces, in `src/assistants/types.ts`:

```ts
export interface AssistantInput { tree: VirtualTree; agents: readonly ComposedAgent[]; servers: MergedServers }
export interface AssistantWriter {
  guidanceDir: string;            // value of {{guidanceDir}}
  guidanceName: string;           // value of {{guidanceName}}
  mcpNote: string | undefined;    // appended to the `mcp` section when there are servers
  keepSource: boolean;            // false: render deletes every `.kiro/` entry
  write(input: AssistantInput): Map<string, string>; // output path -> text; must not mutate the input
}
```

- Produces, in `src/assistants/index.ts`: `WRITERS: Record<AssistantFormat, AssistantWriter>` and `selectWriter(layers: readonly ResolvedLayer[]): AssistantWriter`.

- [ ] **Step 1: Write failing tests** in `test/unit/assistants.test.ts`

```ts
it("needs exactly one layer with assistantFormat", () => {
  const { assistantFormat: _, ...base } = manifest("base");
  expect(renderFails("LAYER_INVALID", { "base/layer.json": base }).message)
    .toBe("No selected layer sets `assistantFormat`.");
  const ui = { ...manifest("ui/u"), assistantFormat: "kiro" };
  expect(renderFails("LAYER_INVALID", { "ui/u/layer.json": ui }).message)
    .toBe("`assistantFormat` is set by both `base` and `ui/u`.");
});

it("strips portable and substitutes the guidance placeholders", () => {
  const reviewer = { name: "reviewer", description: "Checks {{guidanceName}}.", prompt: "See {{guidanceDir}}.", tools: ["read"], portable: true };
  const out = json(renderWith({ "base/kiro/agents/reviewer.json": reviewer }, { ...APP, ui: "none" }), ".kiro/agents/reviewer.json");
  expect(out).toEqual({ name: "reviewer", description: "Checks steering.", prompt: "See .kiro/steering.", tools: ["read"] });
});

it("appends the note to the mcp section", () => {
  const entry = { command: "npx", args: ["--no", "@u/mcp@2.0.0"], pin: "@u/mcp@2.0.0" };
  expect(mcpSection(new Map([["u", { entry, from: "ui/u" }]]), new Map(), "Note.")).toBe("## MCP servers\n\n- `u`: `@u/mcp@2.0.0`\n\nNote.");
});
```

- [ ] **Step 2: Run** `npx vitest run test/unit/assistants.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement.**
  - The agent schema accepts `portable: z.boolean().optional()`. `composeAgents` keeps every check `buildAgents` makes today, for all agents, portable or not.
  - Kiro writer: `guidanceDir: ".kiro/steering"`, `guidanceName: "steering"`, `mcpNote: undefined`, `keepSource: true`. `write` returns every agent as `.kiro/agents/<name>.json` plus `.kiro/settings/mcp.json`, serialized as today.
  - `renderFiles`: call `selectWriter` first, pass `mcpNote` to `mcpSection`, and replace step 5 with: compose agents, call `write`, delete `.kiro/` entries when `keepSource` is false, then insert the output. A path already in the tree is a `FILE_COLLISION` whose message says the file is generated and whose fix is to remove it from that layer.
  - Add `guidanceDir` and `guidanceName` to the placeholders used in step 6.
  - Move existing `kiro.test.ts` assertions along with any renamed function; don't weaken them.

- [ ] **Step 4: Run** `npm run schema`, then the global checks. Expected: PASS, with `kiro-baseline.snap` unchanged.

- [ ] **Step 5: Commit** `refactor: route assistant output through writers`

---

### Task 3: Shared conversion and the Claude Code writer

**Files:**
- Create: `src/assistants/guidance.ts`, `src/assistants/claude.ts`, `test/unit/guidance.test.ts`, `test/unit/claude.test.ts`
- Modify: `src/layers.ts` (`ASSISTANT_FORMATS` gains `"claude"`), `src/assistants/index.ts`, `test/helpers/render.ts`

**Interfaces:**
- Consumes: `AssistantWriter`, `AssistantInput`, `ComposedAgent` (Task 2).
- Produces, in `src/assistants/guidance.ts`:

```ts
export interface Guidance { name: string; always: boolean; patterns: string[]; body: string } // name without .md
export function parseSteering(path: string, text: string): Guidance;
export function readGuidance(tree: VirtualTree): Guidance[];              // every .kiro/steering/*.md, sorted by name
export function demoteHeadings(markdown: string): string;                 // one level, not inside ``` or ~~~ fences
export interface Targets { mainFile: string; dir: string }                // e.g. { mainFile: "CLAUDE.md", dir: ".claude/rules" }
export function rewriteRefs(text: string, guidance: readonly Guidance[], t: Targets): string;
export function mainFile(guidance: readonly Guidance[], t: Targets): string;
export function agentPrompt(a: ComposedAgent, guidance: readonly Guidance[], t: Targets): string;
```

- Produces, in `test/helpers/render.ts`: `asFormat(format: string, changes?: Changes): Changes`, which returns the changes with the fixture base manifest's `assistantFormat` replaced.

- [ ] **Step 1: Write failing tests for `guidance.ts`**

```ts
it("parses both inclusion modes", () => {
  expect(parseSteering("a/ui.md", '---\ninclusion: fileMatch\nfileMatchPattern: ["src/**", "x.json"]\n---\n\n# UI\n'))
    .toEqual({ name: "ui", always: false, patterns: ["src/**", "x.json"], body: "# UI" });
  expect(parseSteering("a/ui.md", '---\ninclusion: fileMatch\nfileMatchPattern: "src/**"\n---\n\n# UI\n').patterns).toEqual(["src/**"]);
  expect(parseSteering("a/tech.md", "---\ninclusion: always\n---\n\n# Tech\n\n<!-- bonesmith:sections -->\n"))
    .toEqual({ name: "tech", always: true, patterns: [], body: "# Tech" });
});

it.each([
  ["no front matter", "# UI\n"],
  ["unknown key", "---\ninclusion: always\ntitle: x\n---\n\n# UI\n"],
  ["unsupported inclusion", "---\ninclusion: manual\n---\n\n# UI\n"],
  ["fileMatch without a pattern", "---\ninclusion: fileMatch\n---\n\n# UI\n"],
  ["unquoted pattern", "---\ninclusion: fileMatch\nfileMatchPattern: src/**\n---\n\n# UI\n"],
])("rejects %s, naming the file", (_, text) => {
  const err = catchError(() => parseSteering(".kiro/steering/ui.md", text)) as BonesmithError;
  expect(err.code).toBe("LAYER_INVALID");
  expect(err.message).toContain(".kiro/steering/ui.md");
});

it("demotes headings outside code fences only", () => {
  expect(demoteHeadings("# A\n\n```sh\n# comment\n```\n\n## B")).toBe("## A\n\n```sh\n# comment\n```\n\n### B");
});

it("puts every always-loaded file in the main file: product, tech, structure, then the rest", () => {
  const g = (name: string, body: string): Guidance => ({ name, always: true, patterns: [], body });
  const out = mainFile(
    [g("extra", "# Extra"), g("product", "# Product\n\nSee `tech.md` and `ui.md`."), g("structure", "# Structure"), g("tech", "# Tech"),
     { name: "ui", always: false, patterns: ["src/**"], body: "# UI" }],
    { mainFile: "CLAUDE.md", dir: ".claude/rules" });
  expect(out).toBe("# {{name}}\n\n## Product\n\nSee `CLAUDE.md` and `.claude/rules/ui.md`.\n\n## Tech\n\n## Structure\n\n## Extra\n");
});
```

  For `agentPrompt`, assert that a prompt `"Review."` with resources for `tech.md` (always) and `ui.md` (fileMatch) gives ``"Review.\n\nRead first:\n\n- `.claude/rules/ui.md`"``; that with only always-loaded resources it gives `"Review."`; and that a resource that isn't exactly one steering file (`file://src/**`) throws `LAYER_INVALID` naming `ComposedAgent.file`.

- [ ] **Step 2: Run** `npx vitest run test/unit/guidance.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement `guidance.ts`.** `parseSteering` accepts only the keys `inclusion` and `fileMatchPattern`, reads the pattern with `JSON.parse` (string or non-empty string array), and returns the body after `stripAnchors` and trimming. `rewriteRefs` replaces only backticked `` `<name>.md` `` for names in `guidance`.

- [ ] **Step 4: Run it again.** Expected: PASS.

- [ ] **Step 5: Write failing tests for the writer** in `test/unit/claude.test.ts`, on the render fixture with `asFormat("claude", { "base/kiro/agents/reviewer.json": reviewer })`. The reviewer is `portable`, has tools `["read", "grep", "glob", "code", "shell"]`, resources `tech.md`, and description `Reviews "UI": fast.`

```ts
it("writes exactly the Claude Code files", () => {
  const paths = [...project.tree.keys()].filter((p) => /^(\.kiro|\.claude|CLAUDE|\.mcp)/.test(p));
  expect(paths).toEqual([".claude/agents/reviewer.md", ".claude/rules/ui.md", ".mcp.json", "CLAUDE.md"]);
});
it("scopes rules with quoted paths", () => {
  expect(text(project, ".claude/rules/ui.md")).toBe('---\npaths:\n  - "src/**"\n---\n\n# U\n');
});
it("maps tools and quotes the description", () => {
  expect(text(project, ".claude/agents/reviewer.md")).toMatch(
    /^---\nname: reviewer\ndescription: "Reviews \\"UI\\": fast\."\ntools: Read, Grep, Glob, Bash\n---\n\n/);
});
it("types url servers as http and drops Bonesmith fields", () => {
  // LIB selections: servers `s` (url) and `u` (command)
  expect(json(library, ".mcp.json")).toEqual({ mcpServers: {
    s: { type: "http", url: expect.stringMatching(/^http:\/\/localhost/) },
    u: { command: "npx", args: ["--no", "@u/mcp@2.0.0"] } } });
});
```

  Also assert: tool `write` gives `Edit, Write`; an unmapped tool (`web`) throws `LAYER_INVALID` naming the tool and the agent file; `ui: "none"` writes no `.mcp.json`; `CLAUDE.md` contains the MCP note when there are servers and not otherwise; and a layer shipping `files/CLAUDE.md` or `files/.mcp.json` throws `FILE_COLLISION`.

- [ ] **Step 6: Run** `npx vitest run test/unit/claude.test.ts`. Expected: FAIL.

- [ ] **Step 7: Implement `claude.ts`.**
  - `guidanceDir: ".claude/rules"`, `guidanceName: "guidance"`, `keepSource: false`.
  - `mcpNote`: ``Claude Code asks for approval before it first uses the servers in `.mcp.json`.``
  - Tools: `read` → `Read`, `grep` → `Grep`, `glob` → `Glob`, `shell` → `Bash`, `write` → `Edit`, `Write`; `code` is dropped.
  - Only `portable` agents are written. Rule bodies and prompts go through `rewriteRefs`. YAML strings are written with `JSON.stringify`.

- [ ] **Step 8: Run** `npm run schema`, then the global checks. Expected: PASS.

- [ ] **Step 9: Commit** `feat: add Claude Code writer`

---

### Task 4: Codex writer

**Files:**
- Create: `src/assistants/codex.ts`, `test/unit/codex.test.ts`
- Modify: `src/layers.ts` (`ASSISTANT_FORMATS` gains `"codex"`), `src/assistants/index.ts`, `package.json`, `package-lock.json`

**Interfaces:**
- Consumes: everything `guidance.ts` exports, and `asFormat` (Task 3).
- Produces: the `codex` entry in `WRITERS`.

- [ ] **Step 1: Run** `npm install -D smol-toml@1.9.1`. Check that `package.json` has `"smol-toml": "1.9.1"`.

- [ ] **Step 2: Write failing tests** with the same fixture set-up as Task 3, parsing TOML with `parse` from `smol-toml`

```ts
it("writes exactly the Codex files", () => {
  const paths = [...project.tree.keys()].filter((p) => /^(\.kiro|\.codex|AGENTS|docs\/)/.test(p));
  expect(paths).toEqual([".codex/agents/reviewer.toml", ".codex/config.toml", "AGENTS.md", "docs/agents/ui.md"]);
});
it("ends AGENTS.md with the guidance index", () => {
  expect(text(project, "AGENTS.md").endsWith(
    "## Guidance by area\n\nBefore changing files that match, read the guidance file.\n\n" +
    "| Files | Read |\n|---|---|\n| `src/**` | `docs/agents/ui.md` |\n")).toBe(true);
});
it("writes guidance without front matter", () => {
  expect(text(project, "docs/agents/ui.md")).toBe("# U\n");
});
it("writes a valid agent file with only the supported fields", () => {
  const agent = parse(text(project, ".codex/agents/reviewer.toml"));
  expect(Object.keys(agent)).toEqual(["name", "description", "developer_instructions"]);
  expect(agent.description).toBe('Reviews "UI": fast.');
});
it("writes command and url servers", () => {
  expect(parse(text(library, ".codex/config.toml"))).toEqual({ mcp_servers: {
    s: { url: expect.stringMatching(/^http:\/\/localhost/) },
    u: { command: "npx", args: ["--no", "@u/mcp@2.0.0"] } } });
});
```

  Also assert: no `.codex/config.toml` without servers; no index section when there is no file-scoped guidance; the MCP note appears only with servers; a multi-line prompt survives a TOML round trip; and a layer shipping `files/AGENTS.md` throws `FILE_COLLISION`.

- [ ] **Step 3: Run** `npx vitest run test/unit/codex.test.ts`. Expected: FAIL.

- [ ] **Step 4: Implement `codex.ts`.**
  - `guidanceDir: "docs/agents"`, `guidanceName: "guidance"`, `keepSource: false`.
  - `mcpNote`: ``Codex loads the servers in `.codex/config.toml` only when the project is trusted.``
  - TOML strings are written with `JSON.stringify`. `tools` is ignored. Index rows are sorted by file name, with patterns joined as `` `a`, `b` ``.

- [ ] **Step 5: Run** `npm run schema`, then the global checks. Expected: PASS.

- [ ] **Step 6: Commit** `feat: add Codex writer`

---

### Task 5: The `--assistant` option

**Files:**
- Create: `templates/assistant/{kiro,claude,codex}/layer.json`
- Modify: `templates/axes.json`, `src/axes.ts`, `src/cli.ts` (`collectSelections` and the description in `parseArgs`)
- Modify: `templates/base/layer.json` (remove `assistantFormat`), `templates/base/files/README.md`, `templates/base/kiro/steering/structure.md`, `templates/base/kiro/agents/reviewer.json`
- Modify: `test/snapshot/combos.ts`, `test/unit/{axes,cli,templates}.test.ts`, `test/matrix/{combinations,coverage.test}.ts`
- Regenerate: `README.md` (`npm run readme`), `templates/layer.schema.json`

**Interfaces:**
- Consumes: the three `assistantFormat` values.
- Produces: `AxisDefinition.optional: boolean`, from an optional `optional` key in `axes.json` (default `false`). `renderCombo(combo: Combo, assistant = "kiro"): RenderedProject` adds `assistant` to the selections and to its cache key; `Combo.key` doesn't change.

- [ ] **Step 1: Write failing CLI tests**

```ts
it("uses an optional axis's default when it can't prompt", async () => {
  const axes = JSON.parse(readFileSync(join(basicRoot, "axes.json"), "utf8"));
  axes.axes.state.optional = true;
  const templatesRoot = variantTree({ "axes.json": axes });
  const r = await runCli(["my-app", "--type", "app", "--toolchain", "b", "--routing", "r2", "--ui", "m", "--styling", "mod", "--pm", "npm"], { templatesRoot });
  expect(r.code).toBe(0);
});

it("a full v1 command without a terminal still works and writes .kiro/", async () => {
  const r = await runCli(["my-app", "--type", "app", "--toolchain", "vite", "--routing", "react-router", "--state", "none", "--ui", "none", "--styling", "tailwind", "--pm", "npm"], { templatesRoot: templatesRoot() });
  expect(r.code).toBe(0);
  expect(existsSync(join(r.cwd, "my-app/.kiro/steering/tech.md"))).toBe(true);
});
```

  Update the `templates/axes.json` test: defaults gain `assistant: "kiro"`; `promptOrder` and `renderOrder` both end with `"assistant"`.

- [ ] **Step 2: Run** `npx vitest run test/unit/cli.test.ts test/unit/axes.test.ts`. Expected: FAIL.

- [ ] **Step 3: Add the axis.** Entry: `{ "flag": "--assistant", "message": "AI assistant", "default": "kiro", "optional": true }`. In `collectSelections`, a missing axis takes its default when `parsed.yes || (!interactive && axis.optional)`. A terminal still gets the prompt.

- [ ] **Step 4: Add the layers.** Each has `label`, `hint`, `assistantFormat` and two patches at anchor `assistant`:

| Layer | label | hint | `README.md` patch | `.kiro/steering/structure.md` patch |
|---|---|---|---|---|
| `kiro` | Kiro | steering, agents and MCP in .kiro/ | today's last line, verbatim | today's `.kiro/` bullet, verbatim |
| `claude` | Claude Code | CLAUDE.md, .claude/ rules and a reviewer agent | ``Project conventions for Claude Code live in `CLAUDE.md` and `.claude/rules/`; agents are in `.claude/agents/`.`` | ``- `CLAUDE.md`, `.claude/`: guidance, rules and agents for Claude Code.`` |
| `codex` | Codex | AGENTS.md, guidance files and a reviewer agent; also works for other AGENTS.md tools | ``Project conventions for AI agents live in `AGENTS.md` and `docs/agents/`; Codex agents are in `.codex/agents/`.`` | ``- `AGENTS.md`, `docs/agents/`, `.codex/`: guidance and agents for Codex and other AI assistants.`` |

  In `base`, replace those two original lines with `<!-- bonesmith:assistant -->`.

- [ ] **Step 5: Update the reviewer:** add `"portable": true`, change "against its steering" to "against its {{guidanceName}}" in the description, and `.kiro/steering` to `{{guidanceDir}}` in the prompt. Leave `resources` alone: writers map those paths.

- [ ] **Step 6: Update the remaining text.** CLI description: `Scaffold a React project with a matching AI assistant setup.` Add `assistant: "kiro"` to selections in `templates.test.ts` where a layer list is compared. Run `npm run schema && npm run readme`.

- [ ] **Step 7: Assign assistants to the matrix combinations** (a new last selection in the `app` and `lib` helpers; ids and package managers don't change):

| Assistant | Combinations |
|---|---|
| `kiro` | `app-vite-mui`, `app-vp-rtk-cssinjs`, `lib-vp-mui`, `lib-vite-cssinjs` |
| `claude` | `app-vp-shadcn`, `app-vite-mantine-cssinjs`, `app-vp-mui`, `lib-vite-tailwind`, `lib-vp-cssinjs` |
| `codex` | `app-vp-mantine`, `app-vite-tailwind`, `app-vite-shadcn`, `lib-vp-shadcn`, `lib-vite-mantine` |

  In `coverage.test.ts`, add `"assistant"` to the library axis list `["styling", "ui", "toolchain"]`. The app rule covers the new axis by itself.

- [ ] **Step 8: Run the global checks.** Expected: PASS, with `kiro-baseline.snap` and both app snapshots unchanged. If the baseline differs, fix the patch wording or position; don't update it.

- [ ] **Step 9: Commit** `feat: add --assistant kiro|claude|codex`

---

### Task 6: Check every combination for Claude Code and Codex

**Files:**
- Create: `test/snapshot/assistant-checks.ts`, `test/snapshot/assistants.test.ts`

**Interfaces:**
- Consumes: `appCombos`, `libraryCombos`, `renderCombo` (Tasks 1 and 5).

- [ ] **Step 1: Write the tests**, running all 98 combinations for `claude` and for `codex`. For each project:
  - **Exact files.** Topics are `styling` and `testing`, plus `routing` (apps), `state` (when not `none`), `ui` (when not `none`), and `library` and `storybook` (libraries). The assistant files must equal the main file, one file per topic, the reviewer, and the MCP file only when servers are expected (`storybook` for libraries, plus the UI library's own).
  - **Same project.** Every path outside the assistant's own files equals the `kiro` project's paths outside `.kiro/`, and `package.json` is identical.
  - **Nothing left over.** No `.kiro/` path. Across the assistant's files and `README.md`, no match for `/\.kiro|\bsteering\b|`(product|tech|structure)\.md`|bonesmith:[a-z]|\{\{\w+\}\}/i`. (The README's "create-bonesmith: React 19" is fine, hence `[a-z]`.)
  - **Parses.** YAML front matter with `yaml`, TOML with `smol-toml`, JSON with `JSON.parse`. Claude rules have a non-empty `paths` list; the Claude reviewer's `tools` has neither `Edit` nor `Write`.
  - **Links resolve.** Every index row and "Read first" path is in the tree, and every topic file has an index row (Codex).
  - **MCP.** Server names match exactly, and every `args` server has an exact version.
  - **Size.** `CLAUDE.md` under 200 lines; `AGENTS.md` under 32768 bytes.

- [ ] **Step 2: Prove the checks can fail.** Temporarily change the backticked reference rewrite in `rewriteRefs` to a no-op and run `npx vitest run --project snapshot`. Expected: FAIL on `` `tech.md` `` in the product text. Revert it.

- [ ] **Step 3: Run the global checks.** Expected: PASS. Fix failures in the writers or templates, never by loosening a check.

- [ ] **Step 4: Commit** `test: check claude and codex output for every combination`

---

### Task 7: Matrix, docs and a real-tool check

**Files:**
- Modify: `CLAUDE.md`, `README.md`, `package.json` (`description`, `keywords`), `docs/superpowers/specs/2026-10-14-bonesmith-scaffolder-design.md`, `.kiro/steering/{product,structure,templates,kiro-output,testing,tech}.md`

- [ ] **Step 1: Run the matrix.** `npm run build`, then `npm run test:matrix`. Expected: 14 pass. This installs real packages and needs pnpm, yarn and bun. If a formatter or linter rejects a generated file, fix the writer's output.

- [ ] **Step 2: Update the docs.**
  - v1 spec: `--assistant` in sections 2 and 3; sections 4, 5 and 5a point to the new spec; testing in section 7.
  - `CLAUDE.md`, `product.md`, `structure.md`: the `assistant` axis, `src/assistants/`, and the exception that a new *assistant* needs a writer while any other new option needs no core change.
  - `templates.md`, `kiro-output.md`: `templates/**/kiro/` is the source for every assistant; `portable`, `assistantFormat`, `{{guidanceDir}}`, `{{guidanceName}}`; steering front matter allows only `inclusion` and `fileMatchPattern`.
  - `testing.md`, `tech.md`: the frozen baseline and `smol-toml`.
  - `README.md`: a short section per assistant beside "What `.kiro/` contains", saying that only Kiro enforces per-agent file limits.

- [ ] **Step 3: Check in the real tools (needs the user).** Generate one `claude` and one `codex` project with `--ui shadcn`. Record in the pull request:
  - Claude Code: `CLAUDE.md` is loaded; opening `src/App.tsx` loads the styling rule; `reviewer` is listed; the `shadcn` server is offered for approval.
  - Codex, after trusting the project: it can summarise `AGENTS.md`; `codex mcp list` shows `shadcn`; asking for the `reviewer` agent starts it.

- [ ] **Step 4: Run the global checks and `npm run check:pack`.** Expected: PASS.

- [ ] **Step 5: Commit** `docs: document assistant selection`.

Releasing v1.1 (version bump and tag) isn't part of this plan.
