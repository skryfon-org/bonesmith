# Version pins

Updated 2026-12-28 with `npm view <pkg> version`, peers checked with `npm view <pkg>@<ver> peerDependencies`.
Every version in a `layer.json` must come from this table. Update the table and the layers together.

| Package | Pin | Used by | Notes |
|---|---|---|---|
| react, react-dom | 19.3.1 | base (`app` variant) | |
| @types/react | 19.3.4 | base | |
| @types/react-dom | 19.3.0 | base | |
| typescript | 6.0.3 | base | 7.1.2 is latest, but `typescript-eslint@8.77.0` needs `<6.1.0` |
| vitest | 5.1.2 | base | same version vite-plus bundles; `@testing-library/jest-dom/vitest` imports `vitest` |
| @testing-library/react | 16.3.3 | base | |
| @testing-library/dom | 10.4.2 | base | peer of RTL and jest-dom |
| @testing-library/jest-dom | 7.0.1 | base | peers `vitest >=0.32`, `@testing-library/dom >=10 <11` |
| @testing-library/user-event | 14.6.15 | base | |
| jsdom | 29.1.1 | base | 31.3.0 is latest but needs Node `^24.15.0`; 29 supports `>=24.0.0` |
| @vitejs/plugin-react | 6.4.0 | base | peer `vite ^8`; vite-plus-core is versioned as Vite 8 (8.4.5000) |
| vite-plus | 1.12.0 | toolchain/vite-plus | engines `^22.18.0 \|\| ^24.11.0 \|\| >=26.0.0`; bins `vp`, `vpr`, `vpx` |
| @voidzero-dev/vite-plus-core | 8.4.5000 | toolchain/vite-plus (`overrides` alias for `vite`) | the exact version in the `dependencies` of `vite-plus`; numbered separately since 8.3.8000 |
| vite | 8.4.6 | toolchain/vite | |
| eslint | 10.17.0 | toolchain/vite | |
| @eslint/js | 10.0.1 | toolchain/vite | |
| typescript-eslint | 8.77.0 | toolchain/vite | peer `typescript <6.1.0` |
| eslint-plugin-react-hooks | 7.1.1 | toolchain/vite | |
| globals | 17.15.1 | toolchain/vite | |
| prettier | 3.10.3 | toolchain/vite | |
| react-router | 7.18.8 | routing/react-router | v7 per spec (8.5.5 is latest) |
| @tanstack/react-router | 1.172.1 | routing/tanstack-router | code-based routes |
| zustand | 5.1.1 | state/zustand | |
| @reduxjs/toolkit | 2.17.0 | state/redux-toolkit | |
| react-redux | 9.3.3 | state/redux-toolkit | |
| tailwindcss, @tailwindcss/vite | 4.3.5 | styling/tailwind | peer `vite ^5.2 \|\| ^6 \|\| ^7 \|\| ^8` |
| styled-components | 6.7.0 | styling/css-in-js | CSS-in-JS choice, confirmed 2026-10-25 |
| class-variance-authority | 0.7.1 | ui/shadcn | |
| clsx | 2.1.1 | ui/shadcn | |
| tailwind-merge | 3.7.3 | ui/shadcn | |
| radix-ui | 1.10.1 | ui/shadcn | current shadcn `button` imports `radix-ui` (not `@radix-ui/react-slot`) |
| lucide-react | 1.96.0 | ui/shadcn | shadcn's default icon library |
| shadcn | 4.24.1 | ui/shadcn (devDependency for `shadcn add`, and the MCP pin) | |
| tw-animate-css | 1.5.0 | ui/shadcn | imported by the shadcn theme CSS |
| @mui/material | 9.6.0 | ui/mui | peers `@emotion/react ^11.5`, `@emotion/styled ^11.3` |
| @emotion/react | 11.14.0 | ui/mui | |
| @emotion/styled | 11.14.1 | ui/mui | |
| @mantine/core, @mantine/hooks | 9.9.2 | ui/mantine | peer `react ^19.2.0` |
| postcss | 8.5.35 | ui/mantine | |
| postcss-preset-mantine | 1.18.0 | ui/mantine | |
| postcss-simple-vars | 7.0.1 | ui/mantine | |
| @mui/mcp | 0.1.12 | ui/mui (MCP pin only) | |
| @mantine/mcp-server | 9.9.2 | ui/mantine (MCP pin only) | |
| storybook | 10.6.11 | addons/storybook | optional peer `vite-plus ^0.1.15 \|\| ^0.2.0` is unmet by 1.12.0; npm fails on it, so `toolchain/vite-plus` also overrides `vite-plus` in libraries |
| @storybook/react-vite | 10.6.11 | addons/storybook | peer `vite ^5–^8` |
| @storybook/addon-vitest | 10.6.11 | addons/storybook | peers `vitest ^4 \|\| ^5`, `@vitest/browser-playwright ^4 \|\| ^5` |
| @storybook/addon-mcp | 10.6.11 | addons/storybook | serves `http://localhost:6006/mcp` while `storybook dev` runs |
| @vitest/browser-playwright | 5.1.2 | addons/storybook (both toolchains) | peer `vitest 5.1.2`; `vite-plus/test/browser-playwright` only re-exports it, so it must be installed |
| playwright | 1.66.1 | addons/storybook | `postInstall`: `playwright install chromium` |
| vite-plugin-dts | 5.1.2 | base (`vite-library` variant) | |
| @tailwindcss/cli | 4.3.5 | styling/tailwind (library + vite-plus) | `vp pack` ignores Vite plugins; the CLI builds `dist/styles.css` from `onSuccess` |

## MCP servers

Each was started with a JSON-RPC `initialize` request on 2026-12-28 and answered.

| Server | Entry | Package engines |
|---|---|---|
| `shadcn` | `npx -y shadcn@4.24.1 mcp` | `>=20.18.1` |
| `mui` | `npx -y @mui/mcp@0.1.12` | `>=22.12` |
| `mantine` | `npx -y @mantine/mcp-server@9.9.2` | `>=22` |

## Commands confirmed

- `vp test` runs once by default; `vp test run` is the explicit one-shot form (used in scripts).
- `vp lint` (Oxlint), `vp fmt` (Oxfmt), `vp build`, `vp dev`.
- vite-plus needs package-manager overrides so dependencies share its Vite and Vitest
  (`vite` → `npm:@voidzero-dev/vite-plus-core@8.4.5000`, `vitest` → `5.1.2`). Without them a second
  `vite@8.4.6` is installed and `vite.config.ts` fails to typecheck. pnpm reads overrides only from
  `pnpm-workspace.yaml`; npm and bun from `package.json` `overrides`; yarn from `resolutions`.
