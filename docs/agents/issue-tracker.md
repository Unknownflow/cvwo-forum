# Issue tracker: GitHub

Issues and specs live in GitHub Issues for `Unknownflow/cvwo-forum`.
Use the `gh` CLI with an explicit `--repo Unknownflow/cvwo-forum`.

## Conventions

- Create: `gh issue create --repo Unknownflow/cvwo-forum --title "..." --body-file <file>`.
- Read: `gh issue view <number> --repo Unknownflow/cvwo-forum --json number,title,body,labels,comments`.
- List: `gh issue list --repo Unknownflow/cvwo-forum --state open --json number,title,body,labels`.
- Comment: `gh issue comment <number> --repo Unknownflow/cvwo-forum --body-file <file>`.
- Apply or remove labels with `gh issue edit` and `--add-label` or `--remove-label`.
- Close: post an explanation, then run `gh issue close <number> --repo Unknownflow/cvwo-forum`.
- For multiline bodies, write the exact text to a temporary file and use `--body-file`.
- File issues only in this repository unless the user explicitly requests another target.

## Parent issues and blockers

Use GitHub's native sub-issues and issue dependencies when available.
With REST endpoints, use issue database IDs where required, rather than issue numbers.
If native relationships are unavailable, place `Part of #<parent>` and
`Blocked by: #<number>, #<number>` near the top of the child issue body.
A ticket is unblocked when every blocker is closed.

## Pull requests as a triage surface

**PRs as a request surface: no.**

## Skill operations

- “Publish to the issue tracker” means create a GitHub issue.
- “Fetch the relevant ticket” means read the referenced GitHub issue.

## Wayfinding operations

- The map is one issue labelled `wayfinder:map`.
- Child tickets are sub-issues labelled `wayfinder:<type>`, where type is
  `research`, `prototype`, `grilling`, or `task`.
- Without sub-issues, list children in the map's task list and add `Part of #<map>` to each child.
- Select the first open, unassigned child without an open blocker, in map order.
- Claim it by assigning it to the driving developer before work begins.
- Resolve it by posting the answer, closing it, and adding a gist and link
  to the map's Decisions-so-far section.
