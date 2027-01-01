# Verification of preview 0.1.1

## Automated checks

From the repository root run the following commands in order.

```sh
node tools/build.mjs --check
node tools/manifest.mjs --check
node --test tests/agent.test.mjs
node tests/formats.mjs
```

On 29 December 2026 all 26 tests passed locally on Linux x86-64 on each of Node.js 22.24.0, 24.24.0 and 26.12.0. These are repeated runs of the same suite. It covers mapping, unknowns, review holds, drift, byte comparisons, broken packages, modified histories, oversized inputs, linked files, incomplete writes and the offline content policy.

The format check generates 100 synthetic datasets with Unicode text and up to 500 records. It compares all five output files for CSV, TSV and JSON against each reference. All three Node versions completed 300 comparisons each. The cumulative report digest is

```text
1eb22e9e3f0fc0fab6c6c38cc0a35f7089bb8d7da53338664479c5cea3ae39e4
```

## Demo receipt

The initial demo has four tasks with one in each queue. The expected snapshot ID is

```text
a3a77e4bcb2f415887cfb090656dee7fb30b8ec0009d65468b587ef63da2ff13
```

The expected report SHA-256 is

```text
f3dcd3de077771ee0af2b04a8b05352e47ba02013c1c5d9c068d90ebab315c5d
```

The reference only applies to the clean demo. Project names, records, baseline history and review holds affect the digests. The output path does not.

## Browser and upgrade checks

These separate local checks passed on the reviewed build.

- Open YARN.html in Chromium and confirm four cards. Replay the second example. Expect one added, one changed, two unchanged and one absent.
- Import a local CSV. Confirm markup remains text, a duplicate ID leaves the previous board intact, and a changed snapshot requests a review.
- Save and reopen the HTML. Export the report, Shadow Lab data and migration proposal. Check for empty actions, no horizontal overflow at 390 px and no observed HTTP requests.
- Verify a copy of a two-revision 0.1.0 workspace. Reuse its project and path, run twice with the last input, and compare the old files byte for byte. Expect one appended format revision and an unchanged replay.

## GitHub verification

[Check the run for your commit](https://github.com/Olshanske/YARN/actions/workflows/check.yml). Each OS job tests Node.js 22, 24 and 26 in sequence and reopens the same demo. Check the actual results for Ubuntu, Windows and macOS. A configured job alone is not a pass.

Model integrations, individual devices, live trackers and production migrations are outside this test suite. These checks do not measure the effect of YARN on team performance.

## 0.2 pilot branch · 2027-01-01

Run `node --test tests/agent.test.mjs tests/pilot.test.mjs` after both build checks. The combined suite passed 37/37 locally on Linux with Node 22.24.0, 24.24.0 and 26.12.0. The eleven pilot tests include 30 synthetic scenario states. A separate local Chromium check exercised all ten team selections, manual edits, stage changes, import, JSON download, reload and a changed description. No HTTP requests were observed in that check. This does not establish a successful live ClickUp run, a cross-model deployment or a measurable improvement for real teams.
