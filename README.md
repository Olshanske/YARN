# Weaver · YARN

**A local deployment agent for reviewing AI-assisted handoffs.** Preview 0.1.0, YARN rules 0.3. [Русский](README.ru.md) · [Run contract](START-HERE.md) · [Limits](CONTRACT.md)

A campaign headline is marked Done. May your team publish it? Weaver keeps the original status and asks for a decision owner and evidence. A private sketch can stay a sketch. Run both cases locally before touching any team project.

[Download ZIP](https://github.com/Olshanske/yarn-weaver/archive/refs/heads/main.zip) · [Test results](https://github.com/Olshanske/yarn-weaver/actions/workflows/check.yml) · [Reproducibility](TESTED.md)

## Give it to your assistant

Download and extract the whole project. Open the folder in an assistant with a local terminal and file access. Say:

> Read START-HERE.md and deploy Weaver in Shadow Mode. Verify the bundled demo. Return the board and verification receipt. Leave my work systems unchanged.

The assistant uses its existing session to operate the tool. There are no model keys to configure. The workflow is also usable without a model.

- **With a terminal** — run `node agent.mjs` in the extracted folder with Node 22 or 24. Node 20 is also covered by the local tests. No npm install step. A new copy appears at `weaver-demo/v000001/board.html`. A successful run returns `SHADOW_READY`.
- **With a browser** — open [Weaver.html](Weaver.html) locally from the downloaded copy. Click “Показать изменения” to replay a changed source, or load a sanitized export. Save the resulting HTML for the next comparison. This runs the same decision rules in a tab. No background watcher or disk verification is available there. The board is in Russian.
- **With text-only chat** — the assistant can explain the input contract and help you prepare a copy. It cannot run commands on your computer.

## One project, two snapshots

Run these commands in order. All sample inputs are fictional.

```sh
node agent.mjs --project studio --source examples/first.csv
node agent.mjs --project studio --source examples/second.csv
node agent.mjs --project studio --source examples/second.csv
node weaver.mjs verify --project studio
```

Open the file named in the final receipt. Expect two revisions. In the second one, a print use needs a renewed check, one task appears and one is missing. The third command reuses the second revision.

To map custom headers use `node agent.mjs --project event --source examples/custom.csv --map examples/mapping.json`. Real exports should be sanitized and kept outside the repository. Set `--out ../studio-shadow` to choose another output folder. Use a new directory under a writable, existing parent. Keep this location stable.

## How it works

The host interprets the request, obtains the user's authorized input and explains the result. The agent checks the local package, exercises a known case, computes a plan, checks for drift, publishes a local revision and reads it back. The core assigns review queues and produces a migration proposal with zero executable actions. The runner makes no model calls. Neither the model's wording nor what an assistant might do outside this runner is part of the reproducibility guarantee.

The source of truth is the approved export. An existing export process can update the same path while Weaver polls it. This release has no native tracker access, no UI automation, no live team migration and no authority to deploy to a production workspace.

## Maintainers

Run `node tools/build.mjs --check`, `node tools/manifest.mjs --check` and `node --test tests/agent.test.mjs`. For intentional source edits review changes before rebuilding the HTML and hashes with the same tools without `--check`. The included workflow defines a 3 × 3 OS and Node matrix. Check actual run results before claiming compatibility.

Repository entry points follow the [OpenAI skill guide](https://learn.chatgpt.com/docs/build-skills) and [repository instructions guide](https://learn.chatgpt.com/docs/agent-configuration/agents-md). The standalone prompt works independently of automatic discovery. A specific assistant may require explicit file selection or approval to run a command.

This preview contains no team records or pilot responses. Do not upload work exports, rendered boards, or local outputs to a public repository.
