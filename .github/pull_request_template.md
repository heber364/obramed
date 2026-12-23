<!-- Base branch: `preview` for features and fixes (auto-merged with green CI).
`main` only for a release (head `preview`) or a hotfix (head `hotfix/<number>-<name>`),
titled "Release vX.Y.Z" and merged by Héber. -->

## What changes

Before:

After:

## Issue

<!-- GitHub closes the issue on merge only with: Closes #N.
If this PR is only part of the issue, write "Part of #N" and leave
Closes #N for the last PR. -->

Closes #

## Checklist (the architect checks it in the review)

- [ ] Every read or write of company data goes through `dados().naEmpresa()`.
- [ ] App code depends only on the `src/dominio` interfaces; a new method is in both adapters and in the contract test.
- [ ] A new table with `empresa_id` has RLS enabled and forced, a policy and an isolation test.
- [ ] All user input is validated with zod.
- [ ] No secret, password or real data in the code, tests or logs.
- [ ] A new migration is in a new file (no old migration edited) and works with the previous code (expand before contract).
- [ ] New tests cover what changed, and CI is green.

<!-- Release PR only (preview -> main). Delete this section otherwise.

## Release checklist

- [ ] Title is "Release vX.Y.Z" (X breaking, Y feature, Z fix only) and the tag does not exist yet.
- [ ] The QA tested this preview and reported no open blocker.
- [ ] Every migration in this release ran green on the preview database.
- [ ] Héber approved the release. Merge with a merge commit, not squash.
-->
