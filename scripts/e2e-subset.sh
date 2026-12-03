#!/usr/bin/env bash
# Runs a NAMED SUBSET of the Playwright specs of apps/control against a PRIVATE build, on a private port and in a private
# output directory – so that several agents on one machine never meet on `apps/control/dist`, on the preview server's port
# 4173 (`playwright.config.ts` has `strictPort`) or in `test-results`, and never wait for a full run (1.1 h).
#
#   scripts/e2e-subset.sh [options] <spec|group>... [-- <playwright options>]
#
# What it does: (1) builds the app with `vite build` into $E2E_WORK/dist (about 7 s; NO typecheck – run
# `pnpm --filter @lowrider/control typecheck` for that – and never `pnpm build`, which writes `apps/control/dist`),
# (2) serves it with `python3 -m http.server` on localhost:$E2E_PORT, (3) writes a Playwright config of its own into
# $E2E_WORK (the same projects as `playwright.config.ts`: tablet, desktop, ipad; no webServer; `trace: off`), (4) runs
# Playwright with ONE worker on the projects named, and (5) stops the server. The page is served on `localhost` (never
# 127.0.0.1: `e2e/control.spec.ts` "finds the companion" expects it). Exit status: Playwright's.
#
# Specs: a name without the extension (`bar`, `camflow`) or a group –
#   cam      the CAM family: bar depth camflow camchrome camwindow arrange tabs hide colors toolpath-options tools select snap measure
#            frame onefinger drawlayers camperf raster shapes fonts nest find viewcluster legend result rim selection zeromark
#   panel    the specs that work in the panel or the windows of the drawing workspace (a subset of cam)
#   gestures what a press on the table takes: select snap measure frame onefinger drawlayers viewcluster
#   zero     the zero (Stage 4): its own two specs and the pixel specs that scan the table near the mark – zero zeromark rim status
#            legend result raster colors drawlayers. Re-run it after a change to `drawScale`/`drawZeroMark`, `lib/zeroMark.ts`, the
#            legend's room or the card "Nullpunkt setzen". **The group name shadows the spec name: `zero` is the group, always –
#            the spec alone is `zero.spec.ts`** (a name with the extension is never a group).
# With no spec at all every spec of the directory runs (hours – do not).
#
# Projects: `-p tablet -p desktop` (the default: tablet and desktop; `ipad` runs only `ipad.spec.ts`, name it with
# `-p ipad ipad`). One project at a time halves the cost of a dev loop: `-p tablet`.
#
# Options:
#   -p, --project <name>  a Playwright project (repeatable); default tablet and desktop
#   --no-build            reuse the build in $E2E_WORK/dist (or $E2E_DIST)
#   --list                only list what would run (Playwright --list) – no server needed, no build
#   -h, --help            this text
#   --                    everything after it goes to `playwright test` as it is (e.g. `-- --grep "tab"`)
#
# Environment:
#   E2E_TREE   the checkout to build and to take the specs from (default: the one this script lives in). A git worktree
#              of a commit gives a reference build that does not move while someone edits the main tree
#   E2E_SPECS  the directory of the spec files if it is not $E2E_TREE/apps/control/e2e – e.g. the main tree's specs run
#              against the build of another commit (a baseline: same build, old specs; then the new specs)
#   E2E_DIST   a finished build to serve instead of building one ($E2E_WORK/dist by default; implies --no-build)
#   E2E_WORK   the private directory (build, config, results, output); default a new /tmp/lowrider-e2e.XXXXXX. Name it to
#              keep a build between runs
#   E2E_PORT   the port (default 4871; pick another one if another run is on this machine)
#   E2E_REPORTER  Playwright reporter (default `list`); `results.json` is always written to $E2E_WORK
#
# Examples:
#   scripts/e2e-subset.sh -p tablet bar camflow                  # the dev loop: two specs, one project, a fresh build
#   E2E_WORK=/tmp/e2e-mine scripts/e2e-subset.sh --no-build cam  # the CAM family, tablet and desktop, the build kept
#   E2E_TREE=/path/to/worktree scripts/e2e-subset.sh cam         # the reference: the specs and the build of a commit
#
# Rules that stay (CLAUDE.md): one run at a time per agent – the machine has 4 CPUs –, never build while a run is going on
# the same dist (the build here goes to its own directory, so this is only about $E2E_WORK), no git here.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
tree="${E2E_TREE:-$root}"
tree="$(cd "$tree" && pwd)"
control="$tree/apps/control"
specs="${E2E_SPECS:-$control/e2e}"
port="${E2E_PORT:-4871}"
reporter="${E2E_REPORTER:-list}"

declare -A GROUPS_OF=(
  [cam]="bar depth camflow camchrome camwindow arrange tabs hide colors toolpath-options tools select snap measure frame onefinger drawlayers camperf raster shapes fonts nest find viewcluster legend result rim selection zeromark"
  [panel]="bar depth camflow camchrome camwindow arrange tabs hide colors toolpath-options tools raster shapes fonts nest selection"
  [gestures]="select snap measure frame onefinger drawlayers viewcluster"
  [zero]="zero zeromark rim status legend result raster colors drawlayers"
)

projects=()
names=()
pass=()
build=1
list=0
while [ $# -gt 0 ]; do
  case "$1" in
    -p|--project) projects+=("$2"); shift 2 ;;
    --no-build) build=0; shift ;;
    --list) list=1; shift ;;
    -h|--help) sed -n '2,/^set -euo/p' "${BASH_SOURCE[0]}" | sed '$d' | sed 's/^# \{0,1\}//'; exit 0 ;;
    --) shift; pass=("$@"); break ;;
    -*) echo "unknown option: $1 (see --help)" >&2; exit 2 ;;
    *) names+=("$1"); shift ;;
  esac
done
[ ${#projects[@]} -gt 0 ] || projects=(tablet desktop)
[ -n "${E2E_DIST:-}" ] && build=0

work="${E2E_WORK:-$(mktemp -d /tmp/lowrider-e2e.XXXXXX)}"
mkdir -p "$work"
dist="${E2E_DIST:-$work/dist}"

# spec names -> Playwright file filters (regular expressions on the path)
filters=()
for n in ${names[@]+"${names[@]}"}; do
  if [ -n "${GROUPS_OF[$n]:-}" ]; then
    for s in ${GROUPS_OF[$n]}; do filters+=("/${s}\\.spec\\.ts\$"); done
  else
    filters+=("/${n%.spec.ts}\\.spec\\.ts\$")
  fi
done

# a Playwright config of its own: the projects of apps/control/playwright.config.ts, a build served on $port
cat >"$work/pw.config.ts" <<EOF
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: '$specs',
  timeout: 30_000,
  outputDir: '$work/out',
  reporter: [['$reporter'], ['json', { outputFile: '$work/results.json' }]],
  use: {
    baseURL: 'http://localhost:$port',
    trace: 'off',
    launchOptions: {
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
    },
  },
  projects: [
    {
      name: 'tablet',
      testIgnore: /ipad\\.spec\\.ts/,
      use: { ...devices['Galaxy Tab S4 landscape'], browserName: 'chromium' },
    },
    { name: 'desktop', testIgnore: /ipad\\.spec\\.ts/, use: { ...devices['Desktop Chrome'] } },
    {
      name: 'ipad',
      testMatch: /ipad\\.spec\\.ts/,
      use: {
        ...devices['iPad Pro 11 landscape'],
        browserName: 'chromium',
        viewport: { width: 1180, height: 820 },
      },
    },
  ],
});
EOF
# the config finds @playwright/test next to itself
ln -sfn "$control/node_modules" "$work/node_modules"

pw=(pnpm exec playwright test --config "$work/pw.config.ts" --workers=1)
for p in "${projects[@]}"; do pw+=("--project=$p"); done

cd "$control"
if [ "$list" = 1 ]; then
  exec "${pw[@]}" --list ${filters[@]+"${filters[@]}"} ${pass[@]+"${pass[@]}"}
fi

if [ "$build" = 1 ]; then
  echo "[e2e-subset] building $tree into $dist" >&2
  pnpm exec vite build --outDir "$dist" --emptyOutDir >"$work/build.log" 2>&1 || {
    tail -30 "$work/build.log" >&2
    exit 1
  }
fi
[ -f "$dist/index.html" ] || { echo "no build in $dist (run without --no-build)" >&2; exit 1; }

# a port that already answers is somebody else's server – a run against it would test THEIR build
if curl -fsS -o /dev/null --max-time 2 "http://localhost:$port/" 2>/dev/null; then
  echo "port $port is already served by something else (set E2E_PORT to another one)" >&2
  exit 1
fi
python3 -m http.server "$port" --directory "$dist" >"$work/server.log" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
up=0
for _ in $(seq 1 50); do
  kill -0 "$server" 2>/dev/null || break
  if curl -fsS -o /dev/null "http://localhost:$port/" 2>/dev/null; then up=1; break; fi
  sleep 0.2
done
if [ "$up" != 1 ] || ! kill -0 "$server" 2>/dev/null; then
  echo "the server on port $port did not start (see $work/server.log)" >&2
  exit 1
fi

echo "[e2e-subset] ${filters[*]:-all specs} | projects: ${projects[*]} | $specs | http://localhost:$port | work: $work" >&2
set +e
"${pw[@]}" ${filters[@]+"${filters[@]}"} ${pass[@]+"${pass[@]}"}
status=$?
set -e
echo "[e2e-subset] exit $status – results: $work/results.json" >&2
exit "$status"
