# Contributing to Bonesmith

Bug reports, fixes, new template options and documentation improvements are all welcome.

## Report a bug

[Open an issue](https://github.com/skryfon-org/bonesmith/issues/new/choose) with the exact command you ran, its output, and your Bonesmith version, Node.js version, operating system and package manager.

## Set up

You need Node.js 24.11 or newer, and git.

```sh
npm ci
npm run build
npm test
```

To try your change, run `node /path/to/bonesmith/dist/index.js my-app` from an empty directory outside the repo. Run `npm run build` again after editing `src/`.

## Add or change an option

Every option is one folder, `templates/<axis>/<option>/`, with a `layer.json`, files and Kiro content. Adding an option shouldn't need changes in `src/`; if it does, open an issue first.

1. Copy the closest existing option. For example, start from `templates/state/zustand/` for another state library.
2. Pin every dependency to an exact version, and record it in [`templates/PINS.md`](templates/PINS.md).
3. Declare the options it can't be combined with, using `requires` and `conflicts`.
4. Add it to at least one combination in [`test/matrix/combinations.ts`](test/matrix/combinations.ts).
5. Run `npm run readme` to update the flags table.

The full rules are in [`.kiro/steering/templates.md`](.kiro/steering/templates.md).

Some things are out of scope for v1, including Ant Design and Chakra. The list is under "Non-goals" in [`.kiro/steering/product.md`](.kiro/steering/product.md). Open an issue to discuss one before writing code.

## Send a pull request

Branch from `main`, keep to one concern per pull request, and run:

```sh
npm run typecheck
npm run lint
npm test
npm run build && npm run check:pack
```

If you changed `templates/`, also run the combinations you touched. This does a real install, build, lint and test:

```sh
npm run build && MATRIX_COMBO=app-vp-shadcn npm run test:matrix
```

By contributing, you agree that your work is released under the [MIT License](LICENSE).
