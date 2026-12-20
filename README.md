# Team Task Tracker — benchmark fixture

A small, self-contained "team task tracker" used by the Nexus Factory benchmark.
The fixture is copied into a fresh repository at benchmark time; `FIXTURE_VERSION`
pins which fixture revision a task set expects.

## Layout

```
api/                 TypeScript HTTP API (no runtime framework, node:http adapter)
  src/types.ts       Shared Task / User types (consumed by web/)
  src/store.ts       In-memory users/tasks store with seed data + resetStore()
  src/http.ts        Tiny Request/Response shapes used by route handlers
  src/server.ts      node:http server wiring the route handlers
  src/routes/        tasks CRUD (/tasks) and users (/users) handlers
  src/utils/         dates.ts (used by both routes) + priority.ts
  test/              vitest tests for routes and utils
web/                 React UI (Vite) that imports the API's shared types
  src/types.ts       Re-exports ../../api/src/types
  src/api.ts         fetch client for the API
  src/App.tsx        list page + create form
  src/components/    TaskCard, TaskList, TaskForm
  test/              vitest + react-dom/server tests
rust/                Standalone crate: priority scoring + duration formatting
  src/lib.rs         Library, unit tests, and deterministic property tests
```

`api/src/utils/priority.ts` contains a deliberately buggy, untested edge case
(a task due exactly "now" produces an infinite score). One benchmark task is a
bug fix for it; do not add tests for that edge to the fixture.

## Running tests

Dependencies are installed once; the test commands themselves are offline.
`package.json` files intentionally ship without lockfiles.

```bash
cd api && npm install && npm test && npm run typecheck
cd ../web && npm install && npm test && npm run typecheck
cd ../rust && cargo test
```

`node_modules/`, `target/`, and any lockfile created by a local install are
ignored and must not be committed.

## Property tests

The fixture uses deterministic generator-loop property tests (no external
property-test dependency) in `api/test/property.test.ts` and
`rust/src/lib.rs`. They complement the hidden acceptance tests.

This fixture has no LaunchDarkly SDK configured (it is a standalone offline
benchmark app), so per the fail-open rule these tests run unconditionally
instead of being gated by a feature flag.