<p align="center">
  <img src="https://ptykit.myrialabs.dev/favicon.svg" alt="PtyKit" width="72" height="72" />
</p>

<h1 align="center">PtyKit</h1>

<p align="center">
  <strong>PTY sessions over WebSocket for Node &amp; Bun.</strong><br />
  Collaborative rooms, serialized-scrollback reattach, and a resilient browser
  client — one typed API.
</p>

<p align="center">
  <a href="https://ptykit.myrialabs.dev">Website</a> ·
  <a href="https://www.npmjs.com/package/@myrialabs/ptykit">npm</a> ·
  <a href="./docs/reference/api.md">API reference</a> ·
  <a href="./docs/sdk/server.md">Server</a> ·
  <a href="./docs/sdk/client.md">Client</a> ·
  <a href="./examples/README.md">Examples</a> ·
  <a href="https://github.com/myrialabs/ptykit/issues">Issues</a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@myrialabs/ptykit"><img src="https://img.shields.io/npm/v/@myrialabs%2Fptykit" alt="npm version" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/runtime-Node%2018%2B%20%7C%20Bun-black" alt="Node 18+ and Bun" />
</p>

---

PtyKit runs interactive shells server-side and streams them to the browser over a
single WebSocket. Output is kept in a headless terminal so a refresh, a dropped
connection, or a second viewer all replay the exact screen — no lost bytes, no
double output. The PTY backend is auto-detected (`bun-pty` on Bun, `node-pty` on
Node); you bring the auth.

```ts
// Server
import { PtyKitManager, createPtyKitServer } from '@myrialabs/ptykit';

const manager = new PtyKitManager();
const server = createPtyKitServer(manager, {
  path: '/pty',
  authorize: (ctx) => ctx.conn.data.user?.canAccess(ctx.namespace) ?? false,
});

Bun.serve({ port: 3000, fetch: server.fetch, websocket: server.websocket });
```

```ts
// Browser
import { PtyKitClient } from '@myrialabs/ptykit/client';

const client = new PtyKitClient({ url: '/pty', namespace: 'project-42' });
const session = await client.attach('project-42-terminal-1');
session.onData((chunk) => term.write(chunk));
term.onData((data) => session.write(data));
```

## Why PtyKit

- **WebSocket only** — one multiplexed control + data channel. No SSE, no
  transport option, no polling.
- **Collaborative rooms** — **N clients ↔ 1 session**: every client attached to
  a session sees the same live terminal, and room-level (default = namespace)
  `onSessionCreated`/`onSessionClosed` let clients mirror the live session set
  (render it as tabs, a list, panes — your call). Output only travels to the
  clients attached to that session, so a busy terminal costs nothing for the
  viewers that are not watching it.
- **Reattach that just works** — scrollback lives server-side in a headless
  xterm and replays as a single serialized frame. The server resizes the session
  to the attaching viewport *before* replaying, so even full-screen TUIs (vim,
  htop, coding agents) restore un-garbled. Survives refresh, disconnect, and tab
  switches with **zero data loss** and no double output.
- **Batteries-included client** — `mountTerminal` / `<PtyTerminal>` ship xterm,
  fit, clipboard, web-links, unicode11, ligatures, a right-click copy/paste menu,
  a loading spinner, and a set of theme presets (`dark`, `light`, `solarized-dark`,
  `solarized-light`, `dracula`, `nord`, `matrix`) on by default — all opt-out /
  overridable. No addon or ANSI-palette boilerplate to hand-wire; swap themes at
  runtime with `setTheme` or the reactive `theme` prop.
- **Auto-detected backend** — `bun-pty` on Bun (the tested path), `node-pty` on
  Node (experimental). A Node consumer never builds bun-pty's rust/ffi, and
  vice-versa — both are optional, lazily loaded.
- **Resilient client** — reconnect with exponential backoff, heal-reconnect for
  "open but dead" sockets, and idempotency-aware resend, all on by default.
- **Bring your own auth** — an `authorize` hook enforces namespace access with
  anti-hijack ownership checks. The library ships no auth of its own.
- **Per-session environment** — an `env` hook resolves variables per session from
  the connection's identity, so one deployment can give each user or workspace
  its own. Server-side by design: a client never names its own variables.
- **Quiet, typed core** — no stdout/stderr writes, `sideEffects: false`, JSDoc on
  every export, runs on Node 18+ and Bun.

## Install

```sh
bun add @myrialabs/ptykit          # or: npm i @myrialabs/ptykit / pnpm add @myrialabs/ptykit
```

The PTY backend is an **optional** dependency resolved at runtime: `bun-pty` on
Bun, `node-pty` on Node. For the Node WebSocket server, `ws` is used (also
optional). Browser peers (`@xterm/xterm`, `@xterm/addon-fit`) and `svelte` are
optional peer dependencies you already have in a frontend.

## Entry points

| Import | What |
| --- | --- |
| `@myrialabs/ptykit` | Convenience barrel: core session engine (`PtyKitManager`) + WebSocket server (`createPtyKitServer`). |
| `@myrialabs/ptykit/core` | Core session engine only (`PtyKitManager`) — transport-agnostic, no server. |
| `@myrialabs/ptykit/server` | WebSocket transport server only (`PtyKitServer`, `createPtyKitServer`). |
| `@myrialabs/ptykit/client` | Framework-agnostic browser client (`mountTerminal`, `PtyKitClient`, `attachFit`). |
| `@myrialabs/ptykit/svelte` | Official Svelte component (`<PtyTerminal/>`). |

## Quick start

| Task | API |
| --- | --- |
| Create the manager | `const m = new PtyKitManager({ scrollback: 5000 })` |
| Mount on Bun | `Bun.serve({ fetch: server.fetch, websocket: server.websocket })` |
| Mount on Node | `await server.attach(httpServer)` |
| Terminal (vanilla) | `await mountTerminal(el, { url: '/pty', namespace, sessionId, create: true })` |
| Attach (client) | `await client.attach(sessionId)` |
| Create (client) | `await client.create({ cols, rows })` |
| Stream output | `session.onData((chunk) => term.write(chunk))` |
| Send keystrokes | `session.write(data)` |
| Resize | `attachFit(session, term, fitAddon)` |
| Svelte | `<PtyTerminal {sessionId} url="/pty" namespace="project-42" />` |

## Server

`createPtyKitServer` mounts onto the HTTP server you already have.

**Bun** — wire `fetch` + `websocket` into `Bun.serve`:

```ts
Bun.serve({ port: 3000, fetch: server.fetch, websocket: server.websocket });
```

**Node** — attach to an `http.Server` (uses the optional `ws` package):

```ts
import http from 'node:http';
const httpServer = http.createServer(app);
await server.attach(httpServer);
httpServer.listen(3000);
```

The `PtyKitManager` owns the sessions and is transport-agnostic:

```ts
const manager = new PtyKitManager({
  scrollback: 5000,         // headless xterm lines
  idleTtl: null,            // sessions live until killed; a number opts into idle reaping
  retainExitedMs: 5 * 60_000, // keep exited sessions this long for reconnect replay
  env: {
    sanitize: true,            // strip runtime pollution (npm_*, VITE_*, node_modules/.bin in PATH)
    exclude: ['MY_APP_PORT'],  // drop your own server's settings so the shell doesn't inherit them
    inject: { MY_VAR: '1' },   // add yours
  },
});
```

That `env` is deployment-wide. When a variable depends on *who* opened the
terminal or *where* it points, resolve it per session instead — the hook runs
just before spawn and is merged over the manager's `inject`:

```ts
const server = createPtyKitServer(manager, {
  env: ({ conn, namespace }) => ({
    GIT_AUTHOR_EMAIL: conn.data.user.email,
    WORKSPACE: namespace,
  }),
});
```

See [docs/sdk/server.md](./docs/sdk/server.md) for the full surface, operations, and events.

## Collaborative rooms

Any number of clients can attach to the same session and watch the same live
terminal. Two scopes are kept apart:

- **Awareness** goes to the room (default = the namespace): `session-created`,
  `session-closed`, `ready`, `directory`.
- **Output** (`output`, `exit`) goes only to the connections attached to that
  session — by `create`/`attach` — until they `detach()`, call
  `leaveNamespace()`, or disconnect.

The serialized reattach frame is unicast to the joining client, so existing
viewers are never repainted.

> **Upgrading from 0.0.x:** output used to reach every connection in the room.
> A client that rendered a session it had only *heard about* through
> `onSessionCreated` must now `attach` it first (which also replays its
> scrollback).

```ts
const server = createPtyKitServer(manager, {
  room: (ctx) => ctx.namespace, // or group however you like
});
```

## The resilient client

Skip the xterm boilerplate with `mountTerminal` — the framework-agnostic
counterpart to `<PtyTerminal/>`. Give it a container and a url; it creates the
terminal, fits it, opens the session, and wires output⇄input, while staying fully
configurable.

```ts
import { mountTerminal } from '@myrialabs/ptykit/client';

const { session, terminal, dispose } = await mountTerminal(el, {
  url: '/pty',
  namespace: 'project-42',
  sessionId: 'project-42-terminal-1',
  create: true,
  onStatus: (s) => render(s),
});
```

Need full control? Drop down to `PtyKitClient`. Reconnect is on by default —
exponential backoff (1s → 30s), heal-reconnect for sockets that are "open but
dead", and idempotency-aware resend. On reconnect, every known session is
re-attached so the room subscription and scrollback recover. `session.detach()`
and `client.leaveNamespace()` tell the server to stop sending what the client
no longer shows.

```ts
const client = new PtyKitClient({
  url: '/pty',
  namespace: 'project-42',
  reconnect: { enabled: true, baseDelayMs: 1000, maxDelayMs: 30_000, maxAttempts: 5 },
  persistence: { load, save }, // optional: own the active-session id yourself
});

client.onStatus((s) => render(s)); // 'connected' | 'reconnecting' | 'disconnected'
```

See [docs/sdk/client.md](./docs/sdk/client.md) for `mountTerminal`, `attachFit`,
persistence, and the session API.

## Svelte

```svelte
<script>
  import { PtyTerminal } from '@myrialabs/ptykit/svelte';
</script>

<PtyTerminal sessionId="project-42-terminal-1" url="/pty" namespace="project-42" />
```

The component is fully configurable (theme, font, reconnect, lifecycle
callbacks, …). See [docs/sdk/svelte.md](./docs/sdk/svelte.md).

## Security

The `authorize` hook **defaults to allow-all** so the package is friendly to try
locally — this is unsafe in production. A network-reachable deployment must
provide an `authorize` implementation that checks the connection's identity
(populated by `onUpgrade`) against the requested `namespace`. PtyKit also rejects
cross-namespace `sessionId` access (anti-hijack), but it cannot know who your
users are — that's your hook's job.

Session environment follows the same rule: it is resolved by the server's `env`
hook, never taken from the create frame. A client that could name its own
variables could set `PATH` or `LD_PRELOAD`, which would turn "may open a
terminal" into "may run arbitrary code as the server user".

## node-pty status

`bun-pty` is the default, tested backend. The `node-pty` adapter exists and
auto-activates under Node, but is marked **experimental** until the scale and
auto-detect benchmarks gate it. On the benchmark machine (Node 25, macOS arm64),
node-pty failed to spawn (`posix_spawnp`, reproduced with raw node-pty) — see
[bench-results.md](./bench-results.md).

## Performance

Measured on a dev laptop (Apple M2, Bun 1.3.14). Reproduce with `bun bench.ts`;
full numbers in [bench-results.md](./bench-results.md).

- **Throughput overhead** of the wrapped pipeline vs raw bun-pty: **~5.3%**
  (target <10%) — the cost of persist-to-headless-first + batching.
- **Reattach** serialize latency: p50 ~3–9.5ms, p95 ~10–18.8ms across 10KB/100KB/1MB
  buffers; the newest output is always present.
- **Idle footprint**: ~0.14 MB of parent-process RSS per session. In-memory
  scrollback was fine at 100 sessions — no disk spill needed.

## Documentation

- [Quick start](./docs/getting-started/quick-start.md) — install, minimal server + client.
- [Core concepts](./docs/essential/core-concepts.md) — sessions, rooms, reattach, authorize, backend auto-detect.
- [API reference](./docs/reference/api.md) — every export across the entry points.
- [Server](./docs/sdk/server.md) — `PtyKitManager`, `createPtyKitServer`, rooms, `authorize`.
- [Client](./docs/sdk/client.md) — `mountTerminal`, `PtyKitClient`, reconnect, persistence, `attachFit`.
- [Svelte](./docs/sdk/svelte.md) — the `<PtyTerminal/>` component.
- [Production](./docs/operations/production.md) — security hardening, backend status, deploy notes, performance.
- [Examples](./examples/README.md) — runnable scenarios.

## Support

If PtyKit is useful to you, consider supporting its development:

| Method | Address / Link |
|--------|----------------|
| Bitcoin (BTC) | `bc1qd9fyx4r84cce2a9hkjksetah802knadw5msls3` |
| Solana (SOL) | `Ev3P4KLF1PNC5C9rZYP8M3DdssyBQAQAiNJkvNmPQPVs` |
| Ethereum (ERC-20) | `0x61D826e5b666AA5345302EEEd485Acca39b1AFCF` |
| USDT (TRC-20) | `TLH49i3EoVKhFyLb6u2JUXZWScK7uzksdC` |
| Saweria | [saweria.co/myrialabs](https://saweria.co/myrialabs) |

## License

MIT — see [LICENSE](LICENSE).
