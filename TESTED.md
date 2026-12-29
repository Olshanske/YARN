# Release verification · 2026-12-29

The automated suite has 17 checks. On Linux x86-64 all 17 passed under each of Node.js 20.20.2, 22.24.0 and 24.24.0. These are three runs of the same suite. The checks cover input validation, multilingual column mapping, safety rules, deterministic sample output, plan drift, an unchanged replay, history and package corruption, two watch cycles and refusal of linked paths. The link test is skipped on Windows.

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

Windows, macOS, other browsers, third-party model sessions, real teams and production migrations remain unverified. A configured GitHub Actions matrix is a test plan until it runs. The tests measure software behavior. They do not measure whether YARN improves team outcomes.
