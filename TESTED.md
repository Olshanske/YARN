# Release verification · 2026-12-29

The automated suite has 18 checks. On Linux x86-64 all 18 passed under each of Node.js 20.20.2, 22.24.0 and 24.24.0. These are three runs of the same suite. The checks cover input validation, multilingual column mapping, safety rules, deterministic sample output, plan drift, an unchanged replay, history and package corruption, two watch cycles and refusal of linked paths. Windows uses a directory junction for the link test. Each platform also checks the SHA-256 digest of every generated demo file, including the browser board.

The browser copy was exercised separately in headless Chromium on Linux. It produced the expected four queues, showed the second snapshot, rejected a duplicate ID, escaped embedded markup, re-opened a downloaded board, exported a lab snapshot and a proposal, and fit a 390 px viewport. No HTTP requests were observed in that test.

Expected initial demo ID
```
4cfa907abb1f331267c2553e5296d45052966914b7044df99945bd69e42e5c5e
```

Expected report SHA-256
```
be29b02fac9a0eb7f902fe114d4aa273d6273dc28745ef0b409ed85b67b5fafd
```

The pinned report covers the reference input. The output path, project name, row contents, baseline and active review holds may vary across projects. The digest is independent of the output path.

## GitHub verification

[Open the test runs](https://github.com/Olshanske/yarn-weaver/actions/workflows/check.yml) and select the commit you downloaded. The matrix covers GitHub-hosted Ubuntu, Windows and macOS with Node.js 20, 22 and 24. A completed green job means the automated suite, a first deployment, a repeated deployment and a read-back verification passed on that runner. Check every job before relying on a given combination.

The browser test was local and separate. Third-party model sessions, user-specific permissions, real team exports and production migrations remain unverified. The tests measure software behavior. They do not measure whether YARN improves team outcomes.
