// Ferme une issue qui ne suit pas le modèle (.github/ISSUE_TEMPLATE/issue.md) :
// chaque section doit être présente et remplie. Les commentaires HTML du modèle
// ne comptent pas comme contenu. Le propriétaire et les collaborateurs ne sont
// pas concernés (issues de suivi créées depuis la feuille de route).

export const SECTIONS = [
  'What is your problem?',
  'Debug log',
  'Why is it a problem?',
  'What is your ideal solution?',
]

const EXEMPT = new Set(['OWNER', 'MEMBER', 'COLLABORATOR'])

const normalize = (title) => title.trim().replace(/\s+/g, ' ').toLowerCase()

// sections absentes ou vides, dans l'ordre du modèle
export function missingSections(body) {
  const text = (body ?? '').replace(/<!--[\s\S]*?-->/g, '')
  const content = new Map()
  let current = null
  for (const line of text.split(/\r?\n/)) {
    const heading = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line)
    if (heading) {
      current = normalize(heading[1])
      if (!content.has(current)) content.set(current, '')
    } else if (current !== null) {
      content.set(current, content.get(current) + line.trim())
    }
  }
  return SECTIONS.filter((title) => !content.get(normalize(title)))
}

export function closingComment(missing, templateUrl) {
  return [
    'Thanks for the report. This issue is closed automatically because these sections of the [issue template](' +
      templateUrl +
      ') are missing or empty:',
    '',
    ...missing.map((title) => `- ${title}`),
    '',
    'Edit the description to fill them in, then reopen the issue (or open a new one).',
  ].join('\n')
}

// appelé par actions/github-script
export async function enforce({ github, context }) {
  const { issue, repository } = context.payload
  if (EXEMPT.has(issue.author_association)) return
  const missing = missingSections(issue.body)
  if (missing.length === 0) return

  const { owner, repo } = context.repo
  const templateUrl = `${repository.html_url}/blob/${repository.default_branch}/.github/ISSUE_TEMPLATE/issue.md`
  await github.rest.issues.createComment({
    owner,
    repo,
    issue_number: issue.number,
    body: closingComment(missing, templateUrl),
  })
  await github.rest.issues.update({
    owner,
    repo,
    issue_number: issue.number,
    state: 'closed',
    state_reason: 'not_planned',
  })
}
