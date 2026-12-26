# Contributing to OBRAMED

Rules for people and agents. Security and architecture rules are in
[CLAUDE.md](CLAUDE.md); this file covers language, naming and the Git flow.

## Language

| What                                                | Language |
| --------------------------------------------------- | -------- |
| Code, identifiers, comments, tests                  | English  |
| Commits, branches, PRs, issues, reviews, labels     | English  |
| Docs (`docs/`, `README.md`, `CLAUDE.md`)            | English  |
| Screen text, emails, PDFs, errors shown to the user | pt-BR    |

### File names

All file and folder names are English, with three exceptions:

- **Route segments** in `src/app` (folders that become a URL, like
  `obras/[id]/diario`) and Next.js special files (`page`, `layout`, `route`,
  `error`, `loading`, `not-found`, `default`, `opengraph-image`). Routes move
  to English later, with redirects, in their own #150 step.
- **Applied migrations** in `db/migrations/`. `scripts/migrate.ts` records
  each file name in `_migracoes`; renaming one would make it run again. New
  migrations get English names.
- **Public assets** in `public/`, since their path is a URL.

Files colocated with a route (components, actions, loaders) are not routes
and use English names: `diario/day-form.tsx`, `financeiro/actions.ts`.

The switch is gradual (#150). Existing Portuguese names stay until their
layer is renamed in a dedicated PR. Don't rename old names inside an
unrelated PR: it hides the real change in the diff and breaks other open PRs.

### Screen text

Text a person sees or hears (labels, buttons, `aria-label`, `title`,
`placeholder`, `alt`, error messages, PDF and email text) lives in
`src/i18n/pt-BR/<area>.ts`, one file per area, with English keys:

```ts
// src/i18n/pt-BR/first-steps.ts
export const firstSteps = {
  title: 'Primeiros passos',
  progress: (done: number, total: number) => `Primeiros passos, ${done} de ${total}`,
} as const;
```

```tsx
import { firstSteps as T } from '@/i18n/pt-BR/first-steps';
<h2>{T.title}</h2>;
```

- One file per area, so a client component only ships its own area's text
  and two PRs on different screens don't touch the same file.
- Text with a value inside is a small function, never string concatenation
  in the component.
- No i18n library for now: one language, plain typed objects. If a second
  language comes, these files are already the catalog.
- Areas move one PR at a time (#150). When an area moves, add its folder to
  `MIGRATED` in `tests/unit/i18n-catalog.test.ts`: from then on CI fails on
  text written straight into its JSX.

## Glossary

Use these English names in new code, so the whole team says the same thing.
The left column is what you will still find in the code today.

| Today (pt-BR)                | English                | Note                                 |
| ---------------------------- | ---------------------- | ------------------------------------ |
| `empresa`                    | `company`              | the customer; the isolation boundary |
| `usuario`                    | `user`                 |                                      |
| `membro`                     | `member`               | a user inside a company              |
| `sessao`                     | `session`              |                                      |
| `obra`                       | `project`              | a construction project               |
| `etapa`                      | `stage`                | a step of a project                  |
| `andamento`, `avanço físico` | `progress`             | physical progress in %               |
| `lancamento`                 | `entry`                | a financial entry                    |
| `receita` / `despesa`        | `income` / `expense`   | the two entry kinds                  |
| `categoria`                  | `category`             |                                      |
| `diário`, `registro`         | `diary`, `diary entry` | the site diary                       |
| `presença`                   | `attendance`           | who worked that day                  |
| `equipe`, `pessoa da equipe` | `crew`, `crew member`  |                                      |
| `link do dono`               | `owner link`           | read-only link for the project owner |
| `arquivo`, `foto`            | `file`, `photo`        |                                      |
| `armazenamento`              | `storage`              |                                      |
| `assinatura`                 | `subscription`         | the Pro plan                         |
| `cobrança`                   | `billing`, `charge`    | Asaas                                |
| `plano`                      | `plan`                 |                                      |
| `dados().naEmpresa()`        | `data().forCompany()`  | renamed with the infra layer         |
| `exigirSessao()`             | `requireSession()`     | renamed with the auth layer          |
| `tentativas de login`        | `login attempts`       |                                      |

Domain words that only exist in Brazil keep their Portuguese name, with a
comment the first time: `cpf`, `cnpj`, `pix`.

## Commits

[Conventional Commits](https://www.conventionalcommits.org), in English, in
the imperative, lowercase after the type:

```
feat: record an expense on a stage
fix: keep today's photos when the diary date changes
chore: update next to 16.1
ci: run CI on pushes to preview
docs: explain the release flow
```

## Branches and PRs

- One branch per issue, from `preview`: `feat/12-record-expense`,
  `fix/30-diary-total`, `docs/40-deploy-guide`, `ci/41-release-check`.
- PRs target `preview`. Green CI merges them on their own, except changes to
  `.github/`, `.claude/` or `CLAUDE.md`, which wait for Héber.
- Hotfix: `hotfix/31-login-loop` from `main`, PR to `main` titled
  `Release vX.Y.Z`, then a PR `main` -> `preview`.
- Releases: PR `preview` -> `main` titled `Release vX.Y.Z`
  ([SemVer](https://semver.org)), merged by Héber with a merge commit. Details
  in [docs/deploy.md](docs/deploy.md), step 8.
- Fill in the PR template. `Closes #N` closes the issue on merge; a partial PR
  uses `Part of #N`.

## Labels

Current names stay until one PR updates the workflows that read them:

| Label                | Meaning                                              |
| -------------------- | ---------------------------------------------------- |
| `feature`            | new behavior                                         |
| `bug`                | something broken                                     |
| `seguranca`          | security risk (future name: `security`)              |
| `needs-human-review` | a person reviews and merges it (was `precisa-heber`) |
| `ci-falhou`          | red CI, opened by a workflow (future: `ci-failed`)   |
