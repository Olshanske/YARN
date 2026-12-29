# YARN

For a request to start, test or deploy YARN, read the “Assistant instructions” section of README.md from this folder and follow its run and verification contract. The first command is `node agent.mjs`. The user may request a specific different test. No setup script, account, tracker connection or package installation is required.

For repository development, keep the same pure rules in both surfaces. If editing runtime sources run `node tools/build.mjs` then `node tools/manifest.mjs` only as a developer after review. Run `node --test tests/agent.test.mjs`. Never regenerate checksums as a response to a failed deployment. Keep work exports, permanent credentials and participant data outside this repository.
