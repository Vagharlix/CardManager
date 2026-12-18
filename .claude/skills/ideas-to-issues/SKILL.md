---
name: ideas-to-issues
description: Turn a list of ideas, feedback or review notes into separate CardManager GitHub issues, one per independent outcome. Use when the owner pastes ideas or feedback and asks to file them ("fais des issues", "crée les tickets").
---

# Turn ideas into issues

## 1. Split

- One issue per outcome that can be built, tested and reviewed on its own. Merge duplicates; split an item that mixes two outcomes.
- Before filing a feature, check whether an existing feature already does it (a setting, a search filter or sort, multi-select, the CSV export, backups, sharing). If it does, answer with how to do it instead of filing it.
- Search the open and closed issues for each one (`gh api -X GET search/issues -f q='repo:Vagharlix/CardManager <terms>'`); comment on an existing issue instead of opening a duplicate.

## 2. Write each issue

Use the four sections of `.github/ISSUE_TEMPLATE/issue.md`, in English:

- **What is your problem?** The situation in the app, concretely.
- **Debug log** The version, game and device when known; otherwise "Not applicable (feature request)".
- **Why is it a problem?** What it prevents.
- **What is your ideal solution?** The expected behavior; name the files or modules concerned when known.

Title: a short statement of the outcome, sentence case. Label `bug` or `enhancement`.

Never write the owner's name or other personal details in a title, a body or a comment.

## 3. File and report

- Create them with `gh api repos/Vagharlix/CardManager/issues -f title=… -f body=… -f 'labels[]=…'`.
- Reply to the owner in French with the list of issues (number, title, link) and the items not filed, with the reason.
