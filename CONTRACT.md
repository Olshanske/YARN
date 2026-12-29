# Execution contract · YARN 0.1.1

## Inputs

Use a complete, explicitly authorized local snapshot for one project. CSV with commas, TSV with tabs or a JSON array with scalar field values. UTF-8, optional BOM, at most 1,500,000 input bytes, 500 rows, 500 UTF-16 code units per recognized field, 256 columns for tabular input. The compact eight-field export must also fit 1,500,000 bytes. Use stable IDs. Keep records for unrelated projects separate. Never pass an entire company export when a single team sample suffices.

| Field | Policy |
|---|---|
| id | Required, unique, case sensitive. Text or safe JSON integer. |
| title, status | Required text. No status implies approval. |
| owner | Human decision owner, if known. Assignee is deliberately ignored. |
| risk | R0 exploration, R1 routine, R2 expert, R3 independent acceptance, ? unknown. |
| reliance | yes, no, unknown. Is anyone already relying on the result? |
| evidence | Text reference supplied by the team. No link is followed. |
| validation | unknown, self, domain, independent. Independent means both independent review and authorized acceptance were recorded by a person. |
| next_use, stop_before, version | Permitted purpose and action, stop condition and source version. |

Whitespace at field edges is trimmed. Text is normalized to Unicode NFC. Rows are sorted by ID using JavaScript string ordering. Unknown columns are dropped before hashing. They cannot trigger a new revision. Record relevant changes in version. A mapping file is a flat JSON object from exact source header to canonical field. Two names for the same field in a record are rejected.

## State machine

- The assistant invokes the checked agent entry point. The package check covers runtime sources, reference files and browser bundle. It detects accidental changes. A local checksum is not a signature or proof of origin.
- Doctor runs the four-record control. Plan has no output writes. The agent supplies the planned digest to start. A direct worker invocation only checks it when `--expect` is present. A changed input or baseline aborts before publishing a different plan.
- A fresh project uses a new private directory. New outputs are first generated in .pending, checked and moved into a numbered directory. A revision contains snapshot.json, report.json, shadow-lab.json, migration-proposal.json, board.html. Source files are only read. Existing revisions are never edited.
- Verify replays each saved snapshot and compares every output byte. The wrapper checks the post-run receipt against its plan. A fault after publication can leave a new revision. Stop, preserve it and verify before using it. Never assume a process crash is a rollback.
- Identical consecutive normalized snapshots reuse the last report. Its changes field describes that revision relative to its predecessor. Operation unchanged means this invocation added zero records. Returning to an older version after an intervening change is a new revision.
- Changed IDs remain flagged for review for the remainder of the same history. Disappearing IDs are recorded for that comparison. Prior versions stay available. An ID that returns after absence may appear as added. A new baseline is a separate project directory. There is no automatic approval or clearance.
- The standalone HTML uses the same engine, accepts one source at a time and saves the current snapshot and flags on request. The browser does not verify a full history or start a polling process. Only open trusted HTML. The CLI writes machine-local files in plaintext.

## Queue selection

Private R0 with no reliance stays draft unless revised. Reliance with missing facts or an R0 already used goes to urgent. Missing scope, owner, boundary, risk, actual use, appropriate check or evidence leads to ask when no known current use exists. R1 requires a recorded check, R2 requires domain or independent review and R3 requires independent review and acceptance. A remaining complete record still goes to human. These are review suggestions only.

## Operations

`node yarn.mjs doctor` runs the example. `plan` previews changes. `verify --project SLUG` checks saved files. Use the same --out path everywhere if you override it. The optional watch command polls a single file at intervals and stops on validation errors. It writes one JSON receipt per observation. Publish complete exports by atomic replacement. There is no guarantee of observing intermediate versions between polls. Full replay costs increase with the number of revisions. Use short pilot windows.

| Failure | Next step |
|---|---|
| E_PACKAGE, E_SELFTEST, E_RUNTIME | Get a trusted complete copy and supported runtime. Do not edit checksums to force launch. |
| E_PROJECT, E_SCOPE | Check that the project and directory match the intended source. |
| E_FORMAT, E_ENCODING, E_FILE, E_SIZE, E_COUNT | Prepare an approved local UTF-8 file within limits. |
| E_COLUMNS, E_MAP, E_DUPLICATE, E_REQUIRED, E_CSV, E_ROW, E_JSON, E_VALUE, E_TYPE, E_POLICY | Fix the export or mapping in a separate copy. Never guess missing permissions. |
| E_STATE, E_BUSY, E_PATH | Check concurrent runs, foreign files, links or incomplete staging. Preserve the directory. Use a new folder for recovery after diagnosis. |
| E_VERIFY, E_DRIFT | Stop and compare with trusted inputs. Keep previous files intact. Replan from a verified baseline. |
| E_IO, E_WORKER, E_EMPTY, E_USAGE | Check arguments, local permissions, space and the presence of a valid release. |

A regular local filesystem with a single trusted writer is required. Avoid shared, linked, untrusted or automatically synced folders. There is no OS sandbox, hostile-writer protection, live cutover, user authentication or cross-machine replication. Disable the watcher by stopping it. For rollback, open the last verified board. To retire a pilot, follow the team's retention agreement for the dedicated output folder and any exports, including separately saved HTML files.

## Monitoring an approved export

Only when explicitly requested, poll one complete local file. The first observation runs immediately. The following example stops after ten observations or on an error. Ctrl+C stops the process. Omitting `--cycles` keeps polling until stopped.

```sh
node yarn.mjs watch --project studio --source ../export.csv --out ../studio-shadow --seconds 30 --cycles 10
```

The export process belongs to the team. No source connection is created. If a run leaves a `.pending` directory, preserve it and the existing versions for diagnosis. A second deployment will stop. Recover in a new private directory using a verified export. Never treat a partial run as approval.
