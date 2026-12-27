# Assistant selection (`--assistant`): Design

Date: 2026-12-27
Status: Approved 2026-12-27
Target: v1.1. Nothing here is built until v1 is released, and the v1 spec stays as is until then.
Extends: `2026-10-14-bonesmith-scaffolder-design.md` (sections 2, 3, 4, 5, 5a, 7)

## 1. Intent

Every generated project gets a `.kiro/` setup today. Some developers prefer Claude Code, Codex or another agent, and for them that output is unused. v1.1 lets them pick one assistant and get a setup that fits it, matched to the chosen stack.

### Goals
- `--assistant kiro|claude|codex`, also asked as a prompt. Default `kiro`.
- The project contains files for the chosen assistant only.
- Stack advice is written once per layer. A new UI library or router works for every assistant with no assistant-specific content.
- Output for `kiro` is byte-identical to v1.

### Non-goals
- More than one assistant per project, a `none` option, or converting an existing project.
- Claude Code or Codex skills, hooks, plugins, slash commands and permission settings.
- Dedicated setups for Cursor, Copilot, Gemini and others. Tools that read `AGENTS.md` can use the `codex` output and ignore `.codex/`.

### Anti-goals
- Copying the Kiro structure file for file into tools that work differently.
- Long generated instruction files. Research on repository context files found no general gain in task success and over 20% higher cost (arXiv 2602.11988), so the always-loaded file stays short.

## 2. Approaches

| Approach | Trade-off |
|---|---|
| **A. One source, one writer per assistant (chosen)** | Advice stays in one place. Needs a core refactor, and each future assistant needs a writer. |
| B. Separate `claude/` and `codex/` content in every layer | Each version can be tuned by hand, but 32 content files become about 96 and drift apart. |
| C. Shared `AGENTS.md` with thin pointers | Least work, but loses Claude Code's file-scoped rules and the MCP setup. |
| D. Depend on `rulesync` | Already converts to all three. Rejected: it is on major version 56, adds a runtime dependency, and could change the Kiro output. Useful as a format reference. |

Within A, the user chose the **lean** version: Claude Code and Codex get one agent, `reviewer`, instead of a copy of every Kiro expert. Anthropic recommends subagents for isolated side tasks and path-scoped rules for file conventions. Codex mostly delegates when asked. The expert prompts were compared with the steering files on 2026-12-27. Two pieces of advice existed only in the prompts (the pointer to `node_modules/vite-plus/docs`, and keeping focus styles visible with accessible contrast). Both were added to the steering on 2026-12-27, before v1, so `claude` and `codex` get them too.

## 3. Output

### `kiro`
Unchanged from v1.

### `claude`
```
CLAUDE.md                    # product, tech and structure, always loaded
.claude/
  rules/                     # one per topic, loaded when matching files are touched
    testing.md routing.md state.md styling.md ui.md
    library.md storybook.md  # library only
  agents/reviewer.md
.mcp.json                    # only if a chosen layer declares a server
```

### `codex`
```
AGENTS.md                    # product, tech and structure, plus an index of the guidance files
docs/agents/                 # the same topics as plain Markdown
  testing.md routing.md state.md styling.md ui.md
  library.md storybook.md    # library only
.codex/
  agents/reviewer.toml
  config.toml                # only if a chosen layer declares a server
```

The v1 rule still holds: an unchosen or "none" option adds no file, index row or server.

### Mapping

| Source | `claude` | `codex` |
|---|---|---|
| Steering with `inclusion: always` | Section of `CLAUDE.md`, front matter removed | Section of `AGENTS.md`, front matter removed |
| Steering with `inclusion: fileMatch` | `.claude/rules/<name>.md`, `fileMatchPattern` becomes a `paths` list | `docs/agents/<name>.md` without front matter, plus an index row |
| Agent marked `portable` | `.claude/agents/<name>.md` | `.codex/agents/<name>.toml` with `name`, `description`, `developer_instructions` |
| Other agents | Not written | Not written |
| MCP `{ command, args }` | `.mcp.json` `mcpServers` entry | `[mcp_servers.<name>]` with `command`, `args` |
| MCP `{ url }` | Same, with `"type": "http"` (required, or Claude Code skips the server) | `[mcp_servers.<name>]` with `url` |

Main file: starts with `# {{name}}`, then the always-loaded steering in the order product, tech, structure, with each heading moved down one level (not inside code fences).

Codex has no file-scoped loading, so `AGENTS.md` ends with an index:

```markdown
## Guidance by area

Before changing files that match, read the guidance file.

| Files | Read |
|---|---|
| `src/router.tsx`, `src/routes/**` | `docs/agents/routing.md` |
| `src/**/*.tsx`, `src/**/*.css` | `docs/agents/styling.md` |
```

### Reviewer
- **Claude Code:** Kiro tool tags map to `read` → `Read`, `grep` → `Grep`, `glob` → `Glob`, `shell` → `Bash`, `write` → `Edit, Write`. `code` has no equivalent and is dropped. An unmapped tag is an error. The reviewer therefore has no edit tools, though `Bash` can still change files.
- **Codex:** an agent file can't restrict permissions, so "do not edit files" is an instruction only.
- **Both:** `resources` become a "Read first" list in the prompt. Files merged into the main file are left out, because it is already loaded.
- `writes` is enforced only by Kiro. For Claude Code it would need a hook script, which is out of scope.

## 4. How it is built

### Selection is an ordinary axis
Add `assistant` to `templates/axes.json`: last in `promptOrder` (after styling, before package manager) and last in `renderOrder`. Add `templates/assistant/{kiro,claude,codex}/layer.json`. The flag, prompt, `--yes` default, validation, help text and README table then come from existing code. It applies to both project types.

**Existing scripts keep working.** Without a terminal and without `--yes`, a missing axis flag is an error today (`MISSING_FLAGS`, `src/cli.ts`). A v1 script that passes every flag would therefore fail once `--assistant` exists. Axis entries get an optional `optional: true`, set only for `assistant`: when it can't prompt, the CLI uses that axis's default instead of failing. Tested with a full v1 command line without a terminal.

### Writers
- New optional manifest field `assistantFormat: "kiro" | "claude" | "codex"`, set by each assistant layer. Core looks the writer up by this field and never compares `choices.assistant`.
- Exactly one selected layer must set it; none or two is an error, so a project never silently loses its assistant files. Test fixtures and test selections that expect `.kiro/` output therefore need an explicit `kiro` assistant.
- This is a deliberate, narrow exception to "adding an option needs no core change": a new *assistant* needs a writer. A new option on any other axis still doesn't. The rule in `CLAUDE.md`, `product.md` and `structure.md` should say so.

### Pipeline
Collection, steering composition and patching keep working on the existing Kiro-shaped source, including the `.kiro/steering/*` paths in the in-memory tree. After patching, the "agents and mcp.json" step calls the selected writer:

- `kiro`: today's code, moved without changes in behaviour.
- `claude`, `codex`: read the finished steering, agents and merged servers, write their own files, and remove every `.kiro/` entry from the tree.

With this order, Kiro output can't change by accident. Placeholder substitution and leftover checks run afterwards for every format, as today. Writers are pure functions: no network, processes or file system.

`templates/**/kiro/` keeps its name. It is now the source format for all assistants, and renaming it would touch every layer for no functional gain.

### Authoring changes
- Agent files accept `portable: true`. Only `reviewer` sets it. It is removed from Kiro output.
- The `reviewer` file uses two per-format placeholders: `{{guidanceDir}}` for `.kiro/steering` (`.claude/rules`, `docs/agents`), and `{{guidanceName}}` for the word "steering" ("guidance" in the other two).
- Steering files mention each other by name (`product.md` says "see `tech.md`"). The `claude` and `codex` writers rewrite backticked names of known steering files: always-loaded ones become the main file, the others their new path.
- The assistant sentences in the generated `README.md` and `structure.md` become a `<!-- bonesmith:assistant -->` anchor in each. Each assistant layer patches in its own wording, and the `kiro` layer patches in today's exact text.
- `agentAppends` aimed at a non-portable agent are still checked, but have no effect for `claude` and `codex`.

### Formats without new dependencies
- **Front matter:** only `inclusion` and `fileMatchPattern` are read. Pattern values are a JSON string or array today, so a small strict parser using `JSON.parse` is enough. Any other key or shape is an error that names the file.
- **YAML output:** `description` and `paths` values are written with `JSON.stringify`. Unquoted, a description containing `: ` or a pattern starting with `*` would be invalid.
- **TOML:** only strings and string arrays are written. `JSON.stringify` output is a valid TOML basic string for this content.

## 5. Constraints and errors
- `CLAUDE.md` stays under 200 lines (Anthropic's guidance). `AGENTS.md` stays under 32 KiB (Codex's default limit, with reports of silent truncation). Both are tested for every combination.
- MCP versions stay pinned as in v1.
- All new errors name the file or layer and the fix. A project file that collides with a generated one is a `FILE_COLLISION`.
- Codex reads `.codex/config.toml` only in trusted projects, and Claude Code asks before using `.mcp.json` servers. The `claude` and `codex` writers add a line saying so to the main file's MCP section. It comes from the merged servers, so new UI libraries need nothing extra.

## 6. Testing
- **Regression:** before the refactor, freeze the full `.kiro/` content, `README.md` and file lists for every app and library combination. `--assistant kiro` must match them exactly. Today's snapshots cover app file lists, `package.json` and `vite.config.ts` only.
- **Unit:** each writer; the front matter parser, including rejected input; tool mapping; heading levels around code fences; TOML quoting; two layers setting `assistantFormat`; `portable` removed from Kiro output.
- **Snapshot:** for `claude` and `codex`, every valid combination has exactly the expected files, no `.kiro` path or mention, no leftover reference to `product.md`, `tech.md`, `structure.md` or "steering", parseable JSON, TOML and front matter, existing files behind every index row and "Read first" entry, exactly the expected MCP servers, and main files within the limits. A TOML parser may be added as a dev dependency for this.
- **Template lint:** covers the new axis automatically. Combinations grow from 168 to 504; the 168 took about 0.6 s in October.
- **Matrix:** keep 14 combinations and rotate the assistant through them, with every assistant covered in both project types.
- **By hand, once before release:** open one generated project in Claude Code and one in Codex. Confirm that the main file loads, a path rule loads when a matching file is read, `reviewer` is listed, and the MCP servers appear.

## 7. Docs to update when built
The v1 spec sections listed above, `.kiro/steering/{product,structure,templates,kiro-output,testing}.md`, the repo's `CLAUDE.md`, `README.md` (with `npm run readme`), `templates/layer.schema.json` (with `npm run schema`), and the CLI and package descriptions, which mention only `.kiro`.

## 8. Decided by whom
**User:** target v1.1; one assistant per project; the reason (some developers prefer Claude Code or Codex); approach A in the lean version; the flag and its three values, with `codex` also covering other `AGENTS.md` tools.

**Proposed here, open to correction:** prompt position; keeping the `kiro/` source folder name; guidance files in `docs/agents/`; no `none` option; removing Kiro paths completely from the other outputs.

**Left to the builder:** module and function names, error codes, exact README wording, and which matrix combinations get which assistant.

## 9. Sources (checked 2026-12-27)
- Claude Code: code.claude.com/docs/en/{sub-agents,memory,mcp}; claude.com "Steering Claude Code" (2026-06-18)
- Codex: learn.chatgpt.com/docs/agent-configuration/{agents-md,subagents}, /docs/extend/mcp; openai/codex#13386
- Kiro: kiro.dev/docs/custom-agents/

Re-check these formats before building; all three tools change often.
