# Releasing

`create-bonesmith` is published to npm from CI only, by `.github/workflows/release.yml`, when a `v<version>` tag is pushed.

## Version numbers

What counts is what a user of the CLI sees, including the projects it generates.

| Bump | When |
|---|---|
| Major | A flag or option is removed or renamed, a default changes, the minimum Node version rises, or a supported combination is dropped |
| Minor | A new option or flag, or a major dependency upgrade in generated projects |
| Patch | Fixes, and minor or patch pin updates |

Use a release candidate (`1.0.0-rc.1`) first for major versions and toolchain upgrades. Prereleases are published under the `next` dist-tag, stable versions under `latest`.

## Release checklist

1. Everything for the release is merged to `main` and CI is green.
2. The full matrix is green on GitHub. It doesn't run on pushes to `main`, so start it by hand:

   ```sh
   gh workflow run matrix.yml --ref main
   ```

3. On a branch, set the version, then merge it through a pull request:

   ```sh
   npm version <version> --no-git-tag-version
   ```

4. Tag the merged commit and push the tag:

   ```sh
   git switch main && git pull
   git tag v<version>
   git push origin v<version>
   ```

5. `release.yml` checks the version, runs the tests, the tarball check and the full matrix, then waits for approval on the `npm` environment. Approve it.
6. Wait 5 minutes after the publish, because npm caches package listings and may not find the new version sooner. Then check the published package from an empty directory. Use `@next` for a release candidate:

   ```sh
   npm view create-bonesmith dist-tags
   npm create bonesmith@latest my-app -- --yes
   ```

   For a release candidate, repeat with `pnpm create`, `yarn create` and `bun create`, and with `--type library`. Use the exact version (`bonesmith@<version>`) instead of a tag, because pnpm can reuse an earlier download. Yarn blocks versions less than a day old by default (`YN0016`, "quarantined"); to check sooner, set `YARN_NPM_MINIMAL_AGE_GATE=0` for that command, and mention the delay in the release notes.
7. Create the GitHub release and edit the notes so they lead with what changed for users. Add `--prerelease` for a release candidate:

   ```sh
   gh release create v<version> --verify-tag --generate-notes
   ```

If the workflow fails before publishing, fix the problem on `main` and release the next version or release candidate. Don't move a pushed tag.

## Updating pins

- Change `templates/PINS.md` and the `layer.json` files together. Every pin is an exact version.
- When `vite-plus` changes, update its version in both places in `templates/toolchain/vite-plus/layer.json`, and pin `@voidzero-dev/vite-plus-core`, `vitest` and `@vitest/browser-playwright` to the exact versions it depends on (`npm view vite-plus@<version> dependencies peerDependencies`). `vite-plus-core` has its own version numbers.
- When Playwright changes, update `PLAYWRIGHT_VERSION` in `.github/workflows/matrix.yml` too.
- Run the full matrix before merging.

## A bad release

Never reuse a version number.

1. Point `latest` back to the last good version:

   ```sh
   npm dist-tag add create-bonesmith@<good-version> latest
   ```

2. Deprecate the bad version:

   ```sh
   npm deprecate create-bonesmith@<bad-version> "Broken: use <good-version>"
   ```

3. Fix it and release a patch.

## npm setup (once)

- The GitHub environment `npm` requires a reviewer and only allows `v*` tags.
- `create-bonesmith` has a trusted publisher on npm: organisation `skryfon-org`, repository `bonesmith`, workflow `release.yml`, environment `npm`, with `npm publish` selected under **Allowed actions** (new publishers only allow `npm stage publish` by default). The workflow uses no npm token.
- npm doesn't check these values when you save them. If they are wrong, the publish step fails with a 404. Delete the publisher, create it again, then re-run the failed job.
- A new trusted publisher expires unless it completes a publish within 2 days, so add it right before the next release.

## Scope

The non-goals in [`.kiro/steering/product.md`](.kiro/steering/product.md) need a spec change first.
