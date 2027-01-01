# Contributing to YARN

Start with a small issue describing the handoff, the expected result and the observed result. Use fictional records. Follow [SECURITY.md](SECURITY.md) for private concerns. Please wait for licensing terms before submitting code for redistribution.

## Verify the checkout

From the repository root, use a supported Node version. There is no installation step.

```sh
node tools/build.mjs --check
node tools/manifest.mjs --check
node --test tests/agent.test.mjs tests/pilot.test.mjs
node tests/formats.mjs
```

Keep rules in `src/engine.mjs` shared by both interfaces. The renderer combines the rules, browser controller, template and examples. The runner verifies the release and calls the worker for planning, writing and replay. Keep the runner independent of any model or tracker.

## Review a change

1. Add a regression test with synthetic records. Do not include production data or secrets.
2. Run the tests. Explain changes to input handling, queues, output paths or previously generated files. Capture compatibility behavior for existing histories.
3. For deliberate source edits only, review the source first. Run `node tools/build.mjs` then `node tools/manifest.mjs`. Inspect the generated diff. Independently check any changed reference digests before updating tests. Do not rebuild to mask an installation failure.
4. Repeat the checks above. Follow [TESTED.md](TESTED.md) for manual browser checks. Inspect the staged paths and diff before pushing. Use LF text files and keep generated YARN.html in sync with its sources.

## Review references

[GitHub README guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes) · [Secure use of Actions](https://docs.github.com/en/actions/reference/security/secure-use) · [Node release status](https://nodejs.org/en/about/previous-releases) · [Content Security Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP)
