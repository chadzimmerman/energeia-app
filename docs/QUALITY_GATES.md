# Quality gates

Every check on this repo, what it catches, and how to run it.

```bash
npm run gate              # everything, with a summary to paste into the PR
npm run gate -- --fast    # without the checks that need the network
npm run gate -- lint test # just those
```

CI calls the same npm scripts, so a check cannot pass in one place and mean
something else in the other. `git push` runs the fast half through
`.husky/pre-push`.

| Gate | Command | Fails when | Where it runs |
|---|---|---|---|
| Format | `npm run format:check` | Prettier would change a file (`npm run format` fixes it) | push, CI |
| Lint | `npm run lint` | any ESLint error or warning | push, CI |
| Types | `npm run typecheck` | `tsc` in strict mode finds an error | push, CI |
| Complexity | `npm run complexity` | a function has a cyclomatic complexity over 10 | push, CI |
| Licenses | `npm run licenses` | a shipped package has a license off the list | push, CI |
| Tests | `npm run test:coverage` | a test fails, or coverage drops under its floor | push, CI |
| Audit | `npm run audit` | a high or critical advisory is not on the allowlist | gate, CI |
| Cooldown | `npm run cooldown` | the branch adds a package version under 7 days old | gate, CI |
| Mutation | `npm run mutation:changed` | the score of the changed files is under the floor | CI on a PR |
| Mutation, all | `npm run mutation` | the score of every mutated file is under the floor | nightly |
| Policies | `npm run test:rls` | a client can reach a row or column it should not | by hand, needs Docker |
| Secrets | gitleaks | a credential is anywhere in the history | CI |
| Expo doctor | `npx expo-doctor` | the project config or native setup is broken | CI |
| CodeQL | GitHub | the scan cannot run; findings go to the Security tab | CI, weekly |
| Dependency review | GitHub | a PR adds a package with a high advisory | CI on a PR |

## Complexity cap

The cap is 10 branches per function, and nothing is exempt. When a function goes
over, split it: pull out a named helper, turn a chain of conditions into a lookup
table, or return early.

ESLint enforces the cap in `npm run lint`, but a comment can switch an ESLint rule
off. `scripts/complexity.js` runs the rule again with inline comments ignored and
the cap set in the script, so an `eslint-disable` or a raised number in the config
does not get past it.

## Coverage

Floors are in `jest.config.js`, set just under what was measured. They are a
ratchet: raise them when coverage goes up, and never lower them. Coverage only
proves a line ran. Mutation testing is what proves a test would notice it break.

## Mutation testing

[Stryker](https://stryker-mutator.io) changes the code one piece at a time, a `<`
to a `<=`, a condition to `true`, and runs the tests that cover it. A mutant the
tests fail on is killed. One they pass on has survived, and marks behavior nothing
checks.

It covers `utils/`, where the rules and the database writes live. Screens are left
out, since most of their mutants are style values that no test should pin.

```bash
npm run mutation:changed                    # files this branch changes
npx stryker run --mutate utils/scoring.ts   # one file
npm run mutation                            # everything
open reports/mutation/index.html            # survivors, shown in the code
```

Run one at a time. Each worker is a full Jest process.

Reading a survivor:

1. **It changes what a player would see or what gets written.** Write the test.
2. **It cannot change anything**, such as `<` for `<=` where the two never differ.
   Simplify the code so the mutant is gone, or leave it.
3. **It only changes a log line or a column list.** Leave it.

Do not write a test that repeats the code back just to raise the score.

On 2026-12-27 the full run scored 96%, catching 1,534 of 1,595 mutants, in 19
minutes on a laptop. Most survivors are column lists, and the rest are mainly
guards for rows the database does not return.

The floor is 88, just under the weakest file, `versionCheck.ts`. It is not higher
because a pull request that changes only that file is scored on it alone.

## Dependencies

- **Audit.** `audit-ci.jsonc` lists the advisories that are accepted, each with a
  reason. Remove an entry when its fix ships. Anything not listed fails.
- **Cooldown.** Most malicious package versions are caught within days of being
  published, so a version waits a week. For an urgent security fix, add
  `name@version  reason` to `.cooldown-exceptions`.
- **Dependabot** opens weekly PRs. It leaves the packages the Expo SDK pins alone,
  apart from security updates. Move those together with `npx expo install --fix`
  and test on a device.

## GitHub Actions

Every action is pinned to a commit, because a tag can be moved to different code.
Dependabot keeps the pins current. Workflows get a read-only token, and none reads
a repository secret, so a pull request from a fork runs the same checks safely.

GitHub turns off scheduled workflows in a public repo after 60 days without
activity. The nightly mutation run then needs re-enabling in the Actions tab.
