# AGENTS.md

Notes for coding agents working on this repo. (`adapters/agents-md.md` is something else: the
bubble-tracks section the installer writes into *users'* AGENTS.md.)

## Layout

| Path | What | Built from | Committed |
|---|---|---|---|
| `src/cli/`, `src/lib/` | CLI, fog gate, status line | — | yes |
| `src/skill-install/` | the installer | — | yes |
| `src/site/` | the GitHub Pages site: the landing page and the demo (see `src/site/README.md`) | — | yes |
| `skills/bubble/` | the skill: `SKILL.md`, `fallback.md` (no-Node hand edits, drift-tested) + `scripts/` | `scripts/` from `src/` | yes |
| `skill-install/` | the installer, built | `src/skill-install/` | yes |
| `dist/pages/` | the site, bundled for Pages (CI builds it on every deploy): the landing page at the root, the demo in `demo/` | `src/site/` + the CLI's `src/` + `demo/story.md` | no |
| `.claude-plugin/` | Claude Code marketplace: `marketplace.json`, which installs only `skills/` | — | yes |
| `skills/.claude-plugin/` | Claude Code plugin: `plugin.json` (manifest + the fog-gate hook); `skills/` is the plugin root | — | yes |
| `adapters/` | templates the installer fills in for other agents | — | yes |
| `demo/story.md` | the demo story, one source for the page and its test | — | yes |
| `install.js` | `node install.js …` entry, loads `skill-install/` | — | yes |
| `build.mjs` | every build: `npm run build`, `site`, `check`; the tests import it | — | yes |
| `test/` | `node --test` suites | — | yes |
| `.bubble-tracks-benchmark/` | the eval that scores how an agent walks a track: rules, scenarios, `score.mjs` + `scoring/` (see its own `AGENTS.md`; tests in `test/benchmark/`) | — | yes |

## Rules

- **Never hand-edit built JS** (`skills/bubble/scripts/`, `skill-install/`, `dist/`). Change the TypeScript
  in `src/`, then run `npm run build`. `test/build.test.js` fails when committed JS drifts from a fresh build.
- **Committed build output is what users run without a build step:** `skills/bubble/scripts/` (the
  plugin, the hooks and installed copies run it, and the installer copies the skill folder as is, so
  the skill must carry its own JS) and `skill-install/` (`node install.js` from a fresh clone).
- **`dist/` is git-ignored** and only holds what gets rebuilt anyway: the site, which CI builds on
  every deploy. Nothing a user runs may live there.
- **One build script, two tools** (`build.mjs`). tsc emits the committed JS, one file per module with
  comments kept: `tsconfig.json`: `src/` → `skills/bubble/scripts/` (excludes `src/skill-install` and
  `src/site`); `tsconfig.skill-install.json`: `src/skill-install/` → `skill-install/`. The site's
  `src/site/*/tsconfig.json` only type-check; esbuild bundles it into `dist/pages/`. Keep new code
  inside the one that ships it.
- **The demo runs the CLI's own code.** esbuild bundles `src/lib/cli/main.ts` into the page and swaps only
  what Node provides (`node:fs`, `node:path`, `process`, `console`; see `src/site/bubble-web/host.mts`).
  Don't change the CLI for the demo's sake;
  `test/web.test.js` replays the story on both and fails if the output differs.
- **A CLI change extends `test/e2e.test.js`.** Every command, and every new output a human sees, gets a
  step in its story, so the e2e transcript (`BUBBLES_TRANSCRIPT=<file>`) covers the whole bubble language.
- **No runtime dependencies.** Users run the committed JS with plain Node; `typescript`,
  `@types/node` and `esbuild` are dev-only. So are `@pkgjs/parseargs` and React, but esbuild bundles them into the
  site (the demo and the landing page's track card), so the site ships their licence notices
  (`THIRD-PARTY-NOTICES.txt`, written by `build.mjs`; a new bundled package goes into its `BUNDLED_PACKAGES`).
- **No personal details in the repo.** The Impressum's name, address and email are passed into the site build
  (repository secrets in CI, a git-ignored `.impressum.json` locally; see `src/site/README.md`). The committed page
  keeps placeholders; never write real details into a file, a test or a track.
- **LF line endings** (`.gitattributes`), so built output matches on every OS.
- **Planning lives in `.bubble-tracks/`**. Tracks can be committed. Git ignores `current` and `.private/`.
  Change tracks only through the CLI:
  `node skills/bubble/scripts/cli/bubble.js <command>`, never by editing the JSON.
- For "where are we" or any equivalent question about current progress, run `node skills/bubble/scripts/cli/bubble.js show`
  and follow **Show progress** in `skills/bubble/SKILL.md`. Paste a draft's full output unchanged in one code block.
  For an active bubble, show the track line followed by three short lines giving the active bubble, next step and what it waits for.

## File shape

Every source file keeps the same order, top to bottom:

1. the header comment: what the file is for
2. imports
3. types and interfaces
4. constants (`const`, exported or not)
5. module-level variables (`let`)
6. functions, grouped by job (a short `// …` line may name a group); a helper goes before the functions that use it
7. classes
8. the default export, if there is one

## Commands

```
npm install      # dev only
npm run build    # src -> skills/bubble/scripts, src/skill-install -> skill-install
npm test         # all suites, including the build-drift and demo-parity checks
npm run site     # type-check src/site, then bundle it -> dist/pages
npm run check    # just the src/site type check
npm run bump     # release: raise the version in package.json, package-lock.json and plugin.json together
python3 -m http.server -d dist/pages   # preview the site (the demo is at /demo/)
npm run deploy   # redeploy GitHub Pages from master without a push (needs gh auth)
```

### In a sandbox (`$SANDBOX_NAME` is set)

`node_modules/` is shared with the host, and the host's `npm install` keeps only its own platform's
`typescript` and `esbuild` binaries. Here, `npm run build` then fails with `Unable to resolve
@typescript/typescript-linux-…` **after it has already deleted `skills/bubble/scripts/`**. Don't run
`npm install` or `npm ci` in the sandbox: on Linux they drop the host's binaries in turn. Unpack just the
missing ones next to the host's (versions from the lockfile, nothing else touched), then build:

```
for pkg in "@typescript/typescript-$(node -p 'process.platform+"-"+process.arch')" "@esbuild/$(node -p 'process.platform+"-"+process.arch')"; do
  [ -d "node_modules/$pkg" ] && continue
  ver=$(node -p "require('./package-lock.json').packages['node_modules/$pkg'].version")
  tgz=$(npm pack "$pkg@$ver" --silent --pack-destination "${TMPDIR:-/tmp}")
  mkdir -p "node_modules/$pkg" && tar -xzf "${TMPDIR:-/tmp}/$tgz" -C "node_modules/$pkg" --strip-components=1
done
```

Re-run it whenever the host reinstalls (the build error above is the sign). If a build already wiped
`skills/bubble/scripts/`, `npm run build` after this restores it.

Pages deploys on every push to `master` (`.github/workflows/pages.yml`); the repo's Pages source
must be "GitHub Actions" (Settings → Pages).
