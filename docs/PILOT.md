# YARN 0.4 · Field guide for the 0.2 pilot

Use one row per **intended use** of an AI-assisted result. The same poster can be fine for a private critique and unsafe to print. The original task stays in its own system. For a second concurrent use, keep a separate task ID or a separate pilot project.

| Cue | Ask | Festival example |
| --- | --- | --- |
| Y · Yield | What did AI help produce, from which allowed inputs, and which version are we using? | Poster mockup v1 from the approved brief |
| A · Authority | Who has authority for this use? Who contributed? | Lea made the mockup. Ivo decides on the internal review. |
| R · Risk | What might go wrong? What check covers this use? | R2. Ivo checked the brief. Print quality is unverified. |
| N · Next use | What may happen next? Where must we stop? | Show the organizers. Stop before sending to print. |

Write this in one sentence if that is enough. “Ivo checked poster v1 against the brief for an internal preview. Show the organizers and stop before sending it to the printer.” An absent owner remains unknown. A tracker status never grants permission.

## Four levels of consequence

| Level | Use | Minimum human check | Example boundary |
| --- | --- | --- | --- |
| R0 | Private, exploratory, nobody relies on it | Keep it private. Reclassify on actual use. | Try three directions only |
| R1 | Routine, reversible, low exposure | Self-check and an evidence note | Internal agenda, no invitations sent |
| R2 | A material decision depends on specialist judgment | Named competent reviewer and evidence | Internal design preview, no production |
| R3 | Costly, hard to undo or binding | Independent specialist and separate authorized human acceptance | Confirm terms before committing spend |
| ? | Consequences unclear | Ask about actual reliance first and the credible harm next | Keep the result on hold |

## Five operating rules

1. **Keep a human accountable.** Anyone may draft. Only an authorized person may decide. Match the authority to the specific use. If authority is disputed, ask the person responsible for that area. Keep the use on hold if nobody can decide.
2. **Limit delegation.** Name the permitted context and the job of the AI. Ask for one draft and the strongest objection. Keep confidential inputs and irreversible actions outside the pilot. Only use material the team may share.
3. **Check in proportion to impact.** Record the relevant version, reviewer, check and failure condition. A link or label alone proves nothing. R3 requires different people for independent review and acceptance. The software compares labels, not real identities or skills.
4. **Reopen on change.** A change to the work, version, audience or next use requires a fresh decision. Stop if evidence is no longer applicable. Make off-platform changes visible in a version or description. A missing ID may mean a partial export.
5. **Protect review time.** Set a time budget for a cycle. Sum remaining minutes for non-drafts. If estimates are missing, show a lower bound. If demand exceeds capacity, stop generating new variants, address results already in use first and narrow or defer the least consequential use. Keep the check intact.

For one or two people, combine routine roles when appropriate. For R3 find an independent reviewer or narrow the use. In a small team name one owner for each decision. In a larger team run separate pilots per domain and agree who handles cross-team decisions. A separate budget is needed for each separate pool of reviewers. A single shared number cannot detect individual overload.

## First-use protocol

Download and extract the whole **pilot-02** branch. Use a private, writable local folder and current Node 22, 24 or 26. No install or account is required. The normal demo and 0.1.1 history still use the original runner. The pilot has separate output folders. Run these four commands in order.

```sh
node agent.mjs --pilot
node agent.mjs --pilot --stage 1
node agent.mjs --pilot --stage 2
node agent.mjs --pilot --stage 2
```

Open the file named in the receipt. The browser has a simulator for ten fictional teams. Stages are independent examples. Save edits before switching. The design studio is a team of ten with twelve tasks.

| Step | Already used with gaps | Ask | Human decision | Private | Review minutes |
| --- | ---: | ---: | ---: | ---: | --- |
| 0 · Raw export | 0 | 12 | 0 | 0 | Unknown |
| 1 · Fictional answers | 3 | 2 | 5 | 2 | 125 / 60 |
| 2 · Description changed | 3 | 4 | 4 | 1 | At least 115, two unknown |

Step 2 changes only S01's description, omits S03 and introduces S99. Expect a hold, never deletion. The fourth command must return unchanged. The numbers are fixtures. They demonstrate routing, not productivity gains.

## Work with a permitted export

```sh
node agent.mjs --pilot --project example --source examples/studio-export.csv
node agent.mjs --pilot --project example --source examples/studio-export.csv --answers ../reviewed.json
```

The second command requires the saved answers from the first board. Download answers into a private file outside the versioned folder. Supply that file again to record later human edits. With no answers file the CLI reuses its last recorded answers for that project. Browser edits stay in memory until downloaded. In a new tab load both the new export and your saved answers. No polling, account login, connector or tracker write occurs.

- Supported inputs are UTF-8 CSV, TSV and flat JSON arrays, up to 500 records and 1,500,000 bytes. Keep projects separate. Use the same project code for the same source. The browser requires Web Crypto. For CLI output, optionally specify the same `--out` path each time.
- The pilot recognizes stable ID, task name, status, assignee, version and description. For different names pass `--map ../columns.json`, for example `{"Job":"id","Work":"title","Phase":"status"}`. Optional targets are `assignee`, `version` and `description`. Ambiguity stops the import. The source remains read-only. Source owners, evidence, approval fields and all other columns are ignored in pilot mode.
- The description contributes a digest to detect changes. The raw description is excluded. Treat titles, names, references and all output files as sensitive. The report lists recognized columns, observed status and assignee labels and groups missing information by question. It never infers authority, use or risk. Labels are not an organizational chart.
- Answers follow [the JSON schema](../pilot/answers.schema.json). A reference binds each answer to the project, ID and mapped source values. When inputs change the board withholds prior answers. A previously relied-on item stays urgent until clarified. `answers.json` retains original responses for comparison. `report.json` includes the currently applicable answers. Do not edit saved revisions. Manual JSON edits must be reviewed by a person. The software cannot authenticate a decision.
- The CLI checks the package, tests its core, plans in memory, compares the second input read, stages a private directory, publishes and checks the output bytes. Replaying a workspace rechecks each revision. On error preserve the output, including any staging files. Use a fresh directory after diagnosing a conflict. Single trusted writer only. A local checksum is not a signature.
- Success requires zero exit status, one receipt, `SHADOW_READY`, `liveWrites:false`, `modelCalls:0`, `activation:unsupported`, the correct synthetic flag, project and row count and an existing board. The actual deployment requires a local execution host. Text-only assistants can explain the method.

## ClickUp exercise

Create an isolated workspace called **YARN Playground** with no invitees. Use a space called **Studio** and a dedicated list **Festival**. Import [ClickUp-YARN.csv](../examples/ClickUp-YARN.csv) once. Map Task Name, Status and Description only. Match statuses to the local equivalents. Names in descriptions are fictional. Never assign them to real users. Verify 12 unique task titles prefixed S01–S12. Avoid reimporting duplicates. Keep notifications, integrations and paid trials out of the exercise.

Export the test list including its native Task IDs, names, statuses and descriptions. Use those IDs as the baseline. The import CSV itself has no stable ID and is not the export. For S01 choose R2, an authorized reviewer, an internal preview and a stop before printing. Save the answers. In the test workspace change only S01's description to request delivery to the printer. Re-export and compare. Expect a fresh check for S01 and unchanged answers for unaffected tasks. If descriptions are unavailable, map an explicit version. Do not claim a live pass until the export is checked. No live workspace is required for the local rehearsal.

[ClickUp workspace creation](https://help.clickup.com/hc/en-us/articles/6310502590487-Create-a-new-Workspace) · [Spreadsheet import](https://help.clickup.com/hc/en-us/articles/6310821748759-Prepare-a-spreadsheet-for-import) · [Export fields](https://help.clickup.com/hc/en-us/articles/6310551109527-Export-task-data)

## Human pilot and model checks

Keep H10 separate from the software test. Give each volunteer one plain handoff and one with explicit use, owner and limit. Keep the facts comparable and alternate the order. Ask them to restate all three points without coaching. Record correct answers, unsafe interpretations, extra questions and elapsed time. Start with a single domain. Four participants are for testing clarity only. Record no names. Evaluate other domains separately and obtain permission before sharing results.

For each assistant with terminal access, provide only the README and an extracted clean folder. Ask for the pilot with fictional data, replay the last step and check the same receipt and five output files. Repeat with an incomplete export and expect a stop without fabricated decisions. Record model, version, tool permissions, failures and manual steps separately. A local CLI pass is not a model pass.
