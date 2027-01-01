# CI/CD Pipeline Setup Guide (GitHub Actions + Cloudflare Workers)

This repository uses a serialized, production-grade CI/CD pipeline across:

- **Production branch:** `main`
- **Feature branches:** `feat/shammas`, `feat/sheheer`, `feat/vivek`

---

## 1. Workflows Overview (`.github/workflows/`)

| Workflow                  | Trigger                                             | Purpose                                                                                                                             |
| ------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`                  | Push (`main`, `feat/*`), PR (`main`)                | Runs Biome lint, TypeScript typecheck, Vitest suite, and OpenNext Cloudflare build                                                  |
| `feature-integration.yml` | Push (`feat/shammas`, `feat/sheheer`, `feat/vivek`) | Serialized (`main-integration-queue`) sync with `main`, safe 3-way merge, conflict detection/reporting, auto-PR, and auto-merge     |
| `conflict-check.yml`      | Push (`main`)                                       | Re-checks all open feature PRs whenever `main` advances and flags conflicts immediately                                             |
| `cloudflare-deploy.yml`   | Push (`main`) / Dispatch after merge                | Verifies lint/typecheck/tests, builds `.open-next/worker.js`, deploys to Cloudflare Workers production, and runs HTTP health checks |
| `preview-deploy.yml`      | Push (`feat/*`)                                     | Uploads isolated Cloudflare Worker Preview Versions (`--preview-alias`) without touching production                                 |

---

## 2. Required GitHub Repository Settings (One-Time Setup)

Go to **GitHub → Repository → Settings**:

### A. Actions Permissions (`Settings → Actions → General`)

1. **Actions permissions:** Enable _Allow all actions and reusable workflows_.
2. **Workflow permissions:**
   - Select **Read and write permissions** (or rely on workflow-level `permissions:` blocks).
   - Check **Allow GitHub Actions to create and approve pull requests** (required for automatic PR creation).

### B. Pull Requests (`Settings → General → Pull Requests`)

- Enable **Allow merge commits**.
- Enable **Allow auto-merge**.

### C. Branch Protection / Ruleset for `main` (`Settings → Branches` or `Settings → Rules → Rulesets`)

Configure a protection rule for `main`:

- **Require a pull request before merging** (blocks unverified direct pushes to `main`).
- **Require status checks to pass before merging**:
  - Enable **Require branches to be up to date before merging**.
  - Add required status check: **`Lint, Typecheck, Test & Build`** (from `ci.yml`).
- **Block force pushes** and **Block deletions**.

---

## 3. Required GitHub Secrets & Variables

Go to **GitHub → Repository → Settings → Secrets and variables → Actions**:

### Repository Secrets (Required for Cloudflare Deploy & Previews)

| Secret Name                   | Where to Get It                                                                                                                                          |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`        | Cloudflare Dashboard → My Profile → API Tokens → Create Token (_Edit Cloudflare Workers_ template)                                                       |
| `CLOUDFLARE_ACCOUNT_ID`       | Cloudflare Dashboard → Workers & Pages → Right sidebar **Account ID**                                                                                    |
| `AUTO_MERGE_PAT` _(optional)_ | Fine-grained PAT with `Contents: Read & Write` and `Pull Requests: Read & Write` if your `main` branch protection blocks `GITHUB_TOKEN` from merging PRs |

### Repository Variables (Optional)

| Variable Name    | Default                                                |
| ---------------- | ------------------------------------------------------ |
| `PRODUCTION_URL` | `https://car-rental-erp.muhammedsheheercb.workers.dev` |

> **Runtime Application Secrets** (`DATABASE_URL`, `SESSION_SECRET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`) remain stored securely in **Cloudflare Workers → Settings → Variables and Secrets** and are never committed to Git or logged in GitHub Actions.

---

## 4. Pushing Feature Branches to GitHub

Ensure all three feature branches exist on `origin`:

```bash
git push -u origin feat/shammas feat/sheheer feat/vivek
```

---

## 5. How Conflicts Are Handled

1. **Non-overlapping edits** (e.g. `feat/shammas` edits file A, `feat/sheheer` edits file B, or different lines of the same file):
   - Git's three-way merge combines both changes cleanly, runs `lint`, `typecheck`, `test`, and `cf:build`, and auto-merges into `main`.
2. **`pnpm-lock.yaml`-only conflicts:**
   - Automatically regenerated via `pnpm install --lockfile-only`, then verified with full tests & build before merging.
3. **True code / business-logic / schema conflicts:**
   - Automatic merge **stops cleanly** (`git merge --abort`) — never overwrites or force-pushes.
   - Adds the `merge-conflict` label and posts a clear **Conflict Report** comment on the PR listing every conflicting file and exact local resolution steps.
