# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Bonesmith (`create-bonesmith`) is a CLI that scaffolds a React 19 app or component library, plus a `.kiro/` setup matched to the chosen stack. The detailed project rules live in `.kiro/steering/` and are authoritative. Read them before non-trivial changes:

- `product.md`: scope and success criteria. The design spec `docs/superpowers/specs/2026-10-14-bonesmith-scaffolder-design.md` is the source of truth; if code and spec disagree, raise it.
- `structure.md`: module boundaries and pipeline order.
- `tech.md`: commands, pins and conventions.
- `testing.md`: which tests each change needs.
- `templates.md`: how to author layers (`templates/**`).
- `kiro-output.md`: the contract for the generated `.kiro/` (`templates/**/kiro/**`).

## Commands

npm only (`.npmrc` has `save-exact=true`). Node >= 24.11. Scripts run `.ts` directly through Node's type stripping.

```sh
npm run build            # tsc -p tsconfig.build.json -> dist/
npm run typecheck        # src/, test/, scripts/
npm run lint             # eslint, strict-type-checked, no-explicit-any
npm test                 # vitest projects: unit, snapshot, lint
npx vitest run test/unit/resolve.test.ts            # single file
npx vitest run test/unit/resolve.test.ts -t "shadcn" # single test by name
npx vitest run --project snapshot -u                 # update render snapshots
npm run lint:templates   # render every combination in memory
npm run test:matrix      # real scaffold+install+verify; needs build, network, pnpm/yarn/bun
MATRIX_COMBO=app-vp-shadcn,lib-vp-mui npm run test:matrix
npm run readme           # regenerate the README flags block (a unit test fails when it's stale)
npm run schema           # regenerate templates/layer.schema.json
npm run check:pack       # check the npm tarball file list
```

To try the CLI by hand, run `npm run build`, then run `node <repo>/dist/index.js my-app` from an empty directory.

## Architecture

The pipeline is `cli` → `resolve` → `render` → `install`. Each stage is one exported function with typed input and output.

- `src/index.ts` injects every side effect (prompts, process runner, fs, env, cwd, templates root) into `main()` in `src/cli.ts`. Tests use the fakes in `test/support/` (`fake-runner.ts`, `memory-fs.ts`, `cli.ts`).
- `resolve.ts` expands `includes`, applies `disablesAxes`, selects `variants` by `when`, and checks `requires`/`conflicts` and the Node `engines` range.
- `render.ts` works in two phases. First it collects files from every layer in a fixed order (base → type → toolchain → addons → routing → state → styling → ui); a duplicate path is an error. Then it applies anchor patches (`// bonesmith:<name>`, only in foundation layers) and deep-merges `package.json` (additive only; a conflicting value is an error). It never touches the network or the target directory.
- `install.ts` is the only module that runs external processes (git, package manager, `postInstall` via the package manager's local exec, then build/lint/test to verify).
- `kiro.ts` and `contributions.ts` compose the generated `.kiro/` steering, agents and `settings/mcp.json` from layer content.
- `template-lint.ts` checks every combination (anchors, includes, pins, MCP providers). `npm run lint:templates` runs it.

**Option-agnostic core:** every option is a folder `templates/<axis>/<option>/` with `layer.json`, `files/`, `files@<variant>/`, `patches/` and `kiro/`. The axes are listed in `templates/axes.json`. Core code must never branch on a specific option (no `if (choices.ui === 'mui')`). Express option behavior through `layer.json` (`variants`, `includes`, `disablesAxes`). If a new option seems to need a core change, stop and flag it.

## Rules that are easy to break

- Unit, snapshot and lint tests must not spawn processes or use the network. `test/setup/no-processes.ts` makes every `child_process` spawn throw. Inject a runner instead.
- Dependency versions live only in `layer.json`, pinned exactly (no `^`, `~` or `latest`). The one exception: a library `peerDependencies` entry may be `^<major>.<minor>.0` next to a matching exact devDependency pin. Record pin reasons in `templates/PINS.md`.
- TypeScript stays at 6.0.3, because typescript-eslint 8.72 requires `<6.1`. Source imports use `.ts` extensions.
- Error messages must name what failed and the exact flag or action that fixes it. Fail loudly: a missing or duplicate anchor, a file collision or an unknown ref is an error, never a silent skip.
- A "none" option contributes nothing: no files, steering, agents or MCP entry.
- After you change `templates/` options or flags, run `npm run readme` and update the snapshots on purpose.
- Releases happen only from CI: push a `v<version>` tag that matches `package.json`, and `release.yml` runs the matrix and publishes with provenance.
