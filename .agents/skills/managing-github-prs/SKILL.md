---
name: managing-github-prs
description: Use when you need to review, merge, or manage inbound Pull Requests (especially automated PRs from Jules or other agents) - guides the golden path for checking out, verifying, resolving conflicts, and integrating PRs into the target branch.
---

# Managing GitHub Pull Requests (Golden Path)

## Overview

Manage inbound Pull Requests by strictly following a deterministic integration pipeline. This prevents missed verifications, UI deadlocks on GitHub, and broken builds on the `master` or integration branches.

**Core principle:** Understand PR → Checkout locally → Sync with base branch → Verify build/tests → Merge to base branch → Push and Close PR.

**Announce at start:** "I'm using the managing-github-prs skill to integrate PR #<number>."

## The Process

### Step 1: Understand the Pull Request

**Always begin by inspecting the PR metadata:**

```bash
# View PR details, description, and status
gh pr view <pr-number>

# View the base branch this PR targets
gh pr view <pr-number> --json baseRefName
```

### Step 2: Checkout and Update Local State

Do not rely on the GitHub UI or `gh pr merge` if there are conflicts. Always integrate locally.

```bash
# 1. Checkout the PR branch
gh pr checkout <pr-number>

# 2. Checkout the target base branch (e.g., master or feat/...)
git checkout <base-branch>
git pull github <base-branch>  # Or origin depending on your remote setup
```

### Step 3: Integrate PR into Base Branch

Instead of rebasing the PR branch, merge the PR branch into the base branch locally to handle conflicts gracefully.

```bash
# Ensure you are on the base branch
git checkout <base-branch>

# Merge the PR branch
git merge <pr-branch-name>
```

**If there are merge conflicts:**
- Use `git status` to identify conflicted files.
- Resolve conflicts manually.
- Use `git add <file>` and `git commit` to complete the merge.

### Step 4: Verification (The Golden Gate)

**CRITICAL:** Never push a merge without running verification.

```bash
# 1. Install dependencies if necessary
npm install  # (or pnpm/yarn/cargo based on project)

# 2. Compile/Build the project
npm run compile  # (or npm run build)

# 3. Run Linters and Tests
npm run lint
npm test
```

**If verification fails:**
- Fix the compilation/linting/testing errors directly on the `<base-branch>`.
- Commit the fixes: `git commit -am "fix: resolve integration errors from PR <number>"`

### Step 5: Push and Close

Once verification passes, the `<base-branch>` is stable and contains the PR code.

```bash
# 1. Push the updated base branch to GitHub
git push github <base-branch>

# 2. Close the PR (since it was merged manually, GitHub might not auto-close it immediately)
gh pr close <pr-number> -c "Manually merged, verified, and integrated into <base-branch>."
```

## Common Mistakes

**Using `gh pr merge` when base branch is moving fast**
- **Problem:** GitHub UI rejects the merge due to conflicts or outdated base branch.
- **Fix:** Always merge locally using Step 3.

**Skipping Compilation/Linting**
- **Problem:** PR author (e.g., Jules) changed a function signature that breaks a different file not included in the PR.
- **Fix:** Always run full `npm run compile` and `npm run lint` in Step 4.

**Rebasing incorrectly**
- **Problem:** Rebasing the PR branch and force pushing can destroy the PR's original commit history if not careful.
- **Fix:** Merging the PR branch into the target base branch locally is safer for automated PRs.

## Red Flags
**Never:**
- Push to master without running a successful compile/build.
- Ignore lint errors caused by the new PR code.
- Assume an automated bot's PR is structurally sound without verification.

**Always:**
- Run the Verification step (The Golden Gate).
- Cleanly close the PR after manual integration to avoid dangling PRs.
