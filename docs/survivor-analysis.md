# Surviving Mutant Analysis

Every mutant that **survived** the baseline Stryker run, sorted into categories that explain *why* the tests did not catch it.

## Source run

| Item | Value |
|---|---|
| Tool | Stryker 10.1.1 with `@stryker-mutator/jest-runner` |
| Config | [`stryker.config.json`](../stryker.config.json) (`src/database/**` excluded) |
| Report | `reports/mutation/mutation.json` (second baseline run) |
| Mutation score | 55.62% total, 57.72% covered |
| Mutants | 447 killed, 28 timeout, **348 survived**, 31 no coverage, 7 errors |
| Line coverage (Jest) | 95.38% statements, 96.4% lines |

Line numbers refer to the source at commit `5f2bc2f`.

## Categories

| Category | Definition | Can a test kill it? |
|---|---|---|
| **Documentation / static data** | Mutation inside a router's `docs` array (example curl commands and sample responses served by `/api/docs`) | Yes, but low value |
| **Equivalent** | The change cannot alter observable behavior | No |
| **Low value / noise** | Behavior changes, but nobody would notice or care | Yes, but not worth it |
| **Unverified side effect** | The code produces an effect outside its return value (outgoing HTTP call, response header, log, metric, middleware registration) and **no test inspects that effect at all** | Yes |
| **Missing assertion** | A test **does** inspect the output, but doesn't check this specific value, or checks it with a loose matcher such as `expect.any(Number)` | Yes |
| **Boundary / edge case** | The tests never use an input that tells the original and the mutant apart (off-by-one, unusual input shapes, regex variations) | Yes |
| **Untested error path** | A failure or rejection branch is never exercised | Yes |

## Summary

| Category | Count | % of survivors |
|---|---:|---:|
| Documentation / static data | 200 | 57.5% |
| Boundary / edge case | 47 | 13.5% |
| Missing assertion | 40 | 11.5% |
| Unverified side effect | 21 | 6.0% |
| Untested error path | 16 | 4.6% |
| Equivalent | 12 | 3.4% |
| Low value / noise | 12 | 3.4% |
| **Total** | **348** | **100%** |

**Real test gaps** (side effect + missing assertion + edge case + error path): **124 of 348 (35.6%)**.
**Not actionable** (documentation + equivalent + noise): **224 of 348 (64.4%)**.

If documentation and equivalent mutants are removed from the denominator, the score becomes (447 + 28) / (854 − 212) = **74.0%**, not 55.6%.

### By file

| File | Docs | Equiv | Noise | Side effect | Missing assert | Edge case | Error path | Total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `routes/orderRouter.js` | 47 | 2 | 0 | 9 | 2 | 0 | 0 | 60 |
| `routes/authRouter.js` | 35 | 4 | 0 | 4 | 0 | 0 | 3 | 46 |
| `routes/franchiseRouter.js` | 70 | 2 | 0 | 0 | 2 | 1 | 1 | 76 |
| `routes/userRouter.js` | 48 | 1 | 0 | 0 | 0 | 0 | 0 | 49 |
| `service.js` | 0 | 3 | 0 | 8 | 0 | 0 | 1 | 12 |
| `index.js` | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 3 |
| `logger.js` | 0 | 0 | 2 | 0 | 25 | 44 | 8 | 79 |
| `metrics.js` | 0 | 0 | 10 | 0 | 11 | 2 | 0 | 23 |
| **Total** | **200** | **12** | **12** | **21** | **40** | **47** | **16** | **348** |

## Patterns

1. **Documentation inflates the router survivor counts.** 200 of the 231 router survivors are in the `docs` arrays. No test calls `/api/docs`.
2. **Loose matchers hide wrong values.** Latency is checked with `expect.any(Number)` (`orderRouter.test.js:102, 118, 131`), so `-` → `+` survives.
3. **Outgoing calls are mocked but not inspected.** The factory `fetch` in `orderRouter.js` is mocked, but its URL, method, headers and body are never checked.
4. **Security checks lack negative tests.** A logged-out token is still accepted (`authRouter.js:39`), a non-admin can create a store (`franchiseRouter.js:113`), and logout doesn't need to invalidate the token (`authRouter.js:110-114`). None of these is caught.
5. **"Absence" assertions are weak.** Redaction tests check `not.toMatch(secret)`. Deleting the data entirely also passes, so mutants that drop array items or replace `[REDACTED]` with `""` survive.
6. **Layers mask each other.** The SQL-literal redaction test uses an email address, which the email scrubber already redacts, so mutants in the SQL regex survive.
7. **Results are not perfectly repeatable.** Across two identical runs, 3 mutants flipped between killed and survived (for example, `metrics.js:37` `+=` → `-=`). The affected tests depend on `performance.now()`.

---

## `routes/orderRouter.js` (60)

| Lines | Mutation(s) | Count | Category | Notes / killing assertion |
|---|---|---:|---|---|
| 11–41 | `docs` array entries emptied (`[]`, `{}`, `""`, `false`) | 47 | Documentation | No test requests `/api/docs` |
| 70, 79 | route path `'/'` → `''` | 2 | Equivalent | Express matches `''` and `'/'` the same on a mounted router |
| 90 | `factoryRequest` object → `{}` (outer and `diner`) | 2 | Unverified side effect | `expect(fetch).toHaveBeenCalledWith(url, expect.objectContaining({ body: ... }))` |
| 92 | factory URL template → `` ` ` `` | 1 | Unverified side effect | Same assertion: check the URL |
| 92 | `fetch` options → `{}` | 1 | Unverified side effect | Same assertion |
| 93 | `method: 'POST'` → `""` | 1 | Unverified side effect | Same assertion |
| 94 | `headers` → `{}`, `'application/json'` → `""`, `Bearer ...` → `` ` ` `` | 3 | Unverified side effect | Same assertion: check the headers |
| 100 | factory logger body `{ error: error.message }` → `{}` | 1 | Unverified side effect | `jest.spyOn(logger, 'factoryLogger')` and assert its arguments |
| 101 | `performance.now() - start` → `+` (failure path) | 1 | Missing assertion | Mock `performance.now` and assert the exact latency |
| 104 | `performance.now() - start` → `+` (success path) | 1 | Missing assertion | Same as above |

## `routes/authRouter.js` (46)

| Lines | Mutation(s) | Count | Category | Notes / killing assertion |
|---|---|---:|---|---|
| 10–31 | `docs` array entries emptied | 35 | Documentation | No test requests `/api/docs` |
| 39 | `if (await DB.isLoggedIn(token))` → `if (true)` | 1 | Untested error path | **Security:** a token that was logged out is still accepted. Test: log out, then reuse the token and expect 401 |
| 43 | `metrics.userActive(req.user.id)` removed | 1 | Unverified side effect | Spy on `metrics.userActive` during an authenticated request |
| 62, 76, 94 | route path `'/'` → `''` | 3 | Equivalent | Same as orderRouter |
| 65 | `if (!name \|\| !email \|\| !password)` → `if (false)` | 1 | Untested error path | Register with a missing field and expect 400 |
| 65 | `\|\|` → `&&` (`!name && !email`) | 1 | Untested error path | Register with only the password missing and expect 400 |
| 110 | `clearAuth` body → `{}` | 1 | Unverified side effect | **Security:** logout no longer removes the token. Spy on `DB.logoutUser` |
| 112 | `if (token)` → `if (false)` | 1 | Unverified side effect | Same as above |
| 112 | `if (token) { ... }` block → `{}` | 1 | Unverified side effect | Same as above |
| 112 | `if (token)` → `if (true)` | 1 | Equivalent | `authenticateToken` runs first, so a token is always present here |

## `routes/franchiseRouter.js` (76)

| Lines | Mutation(s) | Count | Category | Notes / killing assertion |
|---|---|---:|---|---|
| 8–54 | `docs` array entries emptied | 70 | Documentation | No test requests `/api/docs` |
| 60, 84 | route path `'/'` → `''` | 2 | Equivalent | Same as orderRouter |
| 112 | `DB.getFranchise({ id: franchiseId })` → `({})` | 1 | Missing assertion | `expect(DB.getFranchise).toHaveBeenCalledWith({ id: 1 })` |
| 113 | `(!isAdmin && !isFranchiseAdmin)` → `false` | 1 | Untested error path | **Security:** any logged-in user can create a store. Test a diner creating a store on an existing franchise and expect 403 |
| 127 | `DB.getFranchise({ id: franchiseId })` → `({})` | 1 | Missing assertion | Same as line 112 |
| 128 | `admins.some(...)` → `admins.every(...)` | 1 | Boundary / edge case | Use a franchise with two admins where the user is only one of them |

## `routes/userRouter.js` (49)

| Lines | Mutation(s) | Count | Category | Notes / killing assertion |
|---|---|---:|---|---|
| 9–48 | `docs` array entries emptied | 48 | Documentation | No test requests `/api/docs` |
| 96 | route path `'/'` → `''` | 1 | Equivalent | Same as orderRouter |

## `service.js` (12)

| Lines | Mutation(s) | Count | Category | Notes / killing assertion |
|---|---|---:|---|---|
| 12 | `app.use(metrics.requestTracker)` removed | 1 | Unverified side effect | After a request through `app`, assert the request count in `metrics.buildMetrics()` |
| 13 | `app.use(logger.httpLogger)` removed | 1 | Unverified side effect | Spy on `logger.httpLogger`, or assert that a log is sent for an `app` request |
| 17 | `origin \|\| '*'` → `true` / `false` / `origin \|\| ""` | 3 | Unverified side effect | Assert the `Access-Control-Allow-Origin` header with and without an `Origin` request header |
| 18–20 | CORS `Allow-Methods`, `Allow-Headers`, `Allow-Credentials` values → `""` | 3 | Unverified side effect | Assert each response header |
| 31 | `apiRouter.use('/docs', ...)` → `use('', ...)` | 1 | Untested error path | Unknown `/api/...` paths would return docs instead of 404. Request `/api/nope` and expect 404 |
| 39 | `app.get('/')` → `app.get('')` | 1 | Equivalent | Express matches `''` as `/` |
| 46 | `app.use('*')` → `app.use('')` | 1 | Equivalent | Both match every remaining request |
| 58 | `next()` removed from error handler | 1 | Equivalent | The response has already been sent, so `next()` has no visible effect |

## `index.js` (3)

| Lines | Mutation(s) | Count | Category | Notes / killing assertion |
|---|---|---:|---|---|
| 5 | `fatalErrorLogged = false` → `true` | 1 | Untested error path | The fatal handler would return without logging or exiting. Invoke the handler and assert `errorLogger` and `process.exit` are called |
| 15 | `'uncaughtException'` → `""` | 1 | Untested error path | Assert `process.on` is called with `'uncaughtException'` |
| 16 | `'unhandledRejection'` → `""` | 1 | Untested error path | Assert `process.on` is called with `'unhandledRejection'` |

## `logger.js` (79)

| Lines | Mutation(s) | Count | Category | Notes / killing assertion |
|---|---|---:|---|---|
| 6 | `privateKey` regex variants (`api.?key` → `api.key`, etc.) | 3 | Boundary / edge case | Test keys like `apikey`, `api_key`, `cardNumber`, `ssn` |
| 10 | `key=value` scrub regex variants (`\s*` → `\s`, character class flips) | 7 | Boundary / edge case | Test `password = x`, `token:"x"`, `secret='x'` |
| 11 | `Bearer\s+` → `Bearer\s` | 1 | Boundary / edge case | Test `Bearer  token` (two spaces) |
| 12 | `glc_` regex variants | 2 | Boundary / edge case | Test a `glc_` key embedded in a plain string (the current test only covers it as an object value) |
| 13 | JWT-shape regex variants | 6 | Boundary / edge case | Test a JWT inside a plain string |
| 14 | email regex variants | 6 | Boundary / edge case | Test single-character local parts and short domains |
| 20 | JSON-detection `if` → `true` | 1 | Low value / noise | Only changes JSON-looking strings such as `"42"` into numbers |
| 20 | `^\s*[{[]` → `\s*[{[]` | 1 | Low value / noise | Non-JSON strings fail `JSON.parse` and fall back to scrubbing |
| 20 | `^\s*[{[]` → `^\S*[{[]` | 1 | Boundary / edge case | JSON with leading whitespace would be scrubbed as text, and `"password":` keys would leak |
| 27–28 | circular-reference check → `false`, `seen.add` removed | 2 | Boundary / edge case | Sanitize an object that references itself |
| 29 | `Buffer.isBuffer` check → `false` | 1 | Boundary / edge case | Sanitize a `Buffer` and expect `'[Binary body]'` |
| 30 | `Array.isArray` check → `false` | 1 | Missing assertion | Assert that arrays stay arrays (`items[0].apiKey === '[REDACTED]'`) |
| 30 | array `map` callback → `() => undefined` | 1 | Missing assertion | Same: the test only checks that secrets are absent, so deleting the data also passes |
| 47 | `responseMessage` object checks → `true` / `\|\|` | 3 | Boundary / edge case | Call with `null` and non-object bodies |
| 54 | missing-config `if` → `false` / `\|\|` → `&&` | 4 | Untested error path | Clear `config.logging` values and assert `fetch` is not called |
| 54 | `logging?.x` → `logging.x` | 3 | Boundary / edge case | Test with `config.logging` undefined |
| 58 | timestamp `* 1000000n` → `/` | 1 | Missing assertion | The test only checks `/^\d+$/`. Assert the timestamp is within the expected range |
| 61 | Basic-auth template → `` ` ` `` | 1 | Missing assertion | The test only checks `/^Basic /`. Assert the full base64 value |
| 63 | `method: 'POST'` → `""` | 1 | Missing assertion | Assert `options.method` |
| 64 | `'Content-Type'` value → `""` | 1 | Missing assertion | Assert `options.headers['Content-Type']` |
| 67 | `.then` handler → `{}` | 1 | Untested error path | Mock `fetch` to resolve `{ ok: false }` and assert `console.error` |
| 68 | `!response.ok` → `response.ok` / `false` | 2 | Untested error path | Same as above |
| 68 | `!response.ok` → `true` | 1 | Missing assertion | Assert `console.error` is **not** called on success |
| 69 | `.catch` handler → `() => undefined` | 1 | Untested error path | Mock `fetch` to reject and assert `console.error` |
| 82 | `res.end` body capture condition → `true` | 1 | Boundary / edge case | Only differs when `res.end` receives a body after `res.send` |
| 88 | HTTP log level ternaries (`>=` ↔ `>`, `true` / `false`, labels → `""`) | 11 | Missing assertion | No test checks `stream.level` for HTTP logs. Assert `'info'`, `'warn'` at exactly 400, `'error'` at exactly 500 |
| 96 | error-fields condition `statusCode >= 400` → `true` | 1 | Missing assertion | Assert successful requests have no `name`/`message` fields |
| 108 | SQL literal regex variants | 4 | Boundary / edge case | The test literal is an email, which the email scrubber already redacts. Use a non-email literal such as `name='Bob'` |
| 108 | `'[REDACTED]'` replacement → `""` | 1 | Missing assertion | Assert the query contains `'[REDACTED]'` |
| 109 | DB log level `'info'` → `""` | 1 | Missing assertion | Assert `stream.level === 'info'` |
| 113 | `statusCode >= 400` → `true` / `> 400` | 2 | Missing assertion | Assert the success level is `'info'`, and test exactly 400 |
| 114 | factory success level `'info'` → `""` | 1 | Missing assertion | Assert `stream.level === 'info'` for a success |
| 121 | `'error'` level → `""` | 1 | Missing assertion | Assert `stream.level === 'error'` in the error log test |
| 122–123 | `err?.x` / `getStore()?.req` → non-optional | 4 | Boundary / edge case | Call `errorLogger(undefined)` and call it outside a request |

## `metrics.js` (23)

| Lines | Mutation(s) | Count | Category | Notes / killing assertion |
|---|---|---:|---|---|
| 36 | latency entry init → `{}` | 1 | Missing assertion | Assert the latency value, not only that the endpoint key exists |
| 37 | `+=` → `-=`, `now() - start` → `+` | 2 | Missing assertion | Mock `performance.now` and assert the exact average |
| 38 | `count += 1` → `-= 1` | 1 | Missing assertion | Same as above |
| 104, 114, 120, 126, 127, 128, 140 | metric `unit` strings (`'1'`, `'%'`) → `""` | 7 | Low value / noise | Units only affect display in Grafana |
| 110 | `lastSeen < cutoff` → `<=` | 1 | Boundary / edge case | Test a user last seen exactly at the 5-minute cutoff |
| 142 | `totalMs / count` → `*` | 1 | Missing assertion | Assert the average latency for an endpoint with 2+ requests |
| 142 | `'asDouble'` → `""` | 1 | Missing assertion | Assert latency points have an `asDouble` key |
| 154 | `Date.now() * 1000000` → `/` | 1 | Missing assertion | Assert `timeUnixNano` is in nanoseconds |
| 175 | `method: 'POST'` → `""` | 1 | Missing assertion | Assert `options.method` in the report test |
| 177 | `'Content-Type'` value → `""` | 1 | Missing assertion | Assert the header in the report test |
| 179 | `!response.ok` → `true` | 1 | Missing assertion | Assert `console.error` is **not** called on success |
| 192 | `factoryLatency` reset → `{}` | 1 | Missing assertion | After a report, record another purchase and assert a numeric latency (not `NaN`) |
| 202 | `config.metrics?.endpointUrl` → non-optional | 1 | Boundary / edge case | Test with `config.metrics` undefined |
| 206 | `reportTimer.unref()` removed | 1 | Low value / noise | Only affects whether the process can exit while the timer is pending |
| 209–210 | `stopReporting` body → `{}`, `clearInterval` removed | 2 | Low value / noise | `stopReporting` is only used by test cleanup |
