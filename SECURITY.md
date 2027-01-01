# Security policy

## Reporting privately

For the 0.1.1 workflow and the experimental 0.2 pilot, use **Security → Report a vulnerability** on [GitHub](https://github.com/Olshanske/YARN/security) if the option is available. If it is unavailable, open a public issue asking for a private contact channel **without including any technical details or data**. Wait for a private channel before describing the problem.

In private, include the commit, OS, browser or Node version, expected behavior, observed behavior and a minimal fictional example. Never share credentials, work exports, real boards, local paths identifying people or participant data. Older preview folders are supported for verification. Run current code when reporting a problem.

## Trust boundaries

- Use an up-to-date Node.js 22, 24 or 26 on a trusted device. Run as a regular user in a private local directory with one writer. Avoid network shares, symlinks, synced folders and concurrent writers. Do not execute code from an unknown archive.
- The agent checks local runtime files against `runtime.json` before invoking the worker. A local manifest can detect inconsistent files. Anyone who can replace both the checker and the files can also replace the manifest. There is no release signature.
- `agent.mjs` runs the bundled Node worker directly, without a shell. The worker receives a minimal environment. This is not a sandbox. The direct `yarn.mjs` worker assumes the checkout has already been checked.
- The worker accepts local files only. It bounds reads, checks file identity, rejects linked files and validates snapshots. It does not defend against an attacker who controls the host filesystem or runtime.
- The runner makes no network or model calls. Your assistant, terminal host, browser extensions, backup service and cloud workspace may have separate access. For sensitive data use a local terminal without sharing inputs or outputs with a model.
- Export only fields you are permitted to share. All files are plaintext. Treat downloaded reports and boards as sensitive. The ignore rules reduce accidental commits and cannot remove previously tracked data.
- The browser bundle limits scripts and styles by hash and renders task text as data. Open only trusted HTML. A saved board verifies the current snapshot and locally derivable queue information. Only the CLI checks the full saved history. Neither proves the underlying decisions were correct.
- Each revision is staged in a new directory. A failed operation may leave files. Stop, preserve the folder, check space and permissions, and verify before resuming. No automatic cleanup, rollback, live migration or permission grant occurs.

## Maintainers

The workflow requests read-only repository contents, disables checkout credential persistence and pins external actions by full commit. Review dependency updates and workflow changes before merging. Never use private test data. Report mismatches without printing input contents.
