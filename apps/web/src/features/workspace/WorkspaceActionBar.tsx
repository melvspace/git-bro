import type { RepositorySnapshot, Revision, Worktree } from '@git3/contracts'
import { Archive, FolderGit2, GitBranch, GitBranchPlus, Pencil, Tag, X } from 'lucide-react'
import { InlineAction, TextAction } from '../../components/ui/InlineAction'
import { PushForm, type PushPlan } from './PushForm'
import { refNameError } from './ref-name'

export type WorkspaceAction =
  | { kind: 'branch' | 'tag'; start?: string }
  | { kind: 'rename'; name: string }
  | { kind: 'stash' }
  | { kind: 'track'; ref: string; suggested: string }
  | { kind: 'choose'; branches: readonly string[] }
  | { kind: 'worktree'; owner: Worktree }
  | { kind: 'push'; source: Revision; remote?: string }

export function WorkspaceActionBar({
  repo,
  action,
  onClose,
  onExecute,
  onSwitch,
  onWorktree,
  onPush,
}: {
  repo: RepositorySnapshot
  action: WorkspaceAction
  onClose: () => void
  onExecute: (args: readonly string[]) => void
  onSwitch: (ref: string) => void
  onWorktree: (wt: Worktree) => void
  onPush: (plan: PushPlan) => void
}) {
  const validate = (name: string) => {
    const isTag = action.kind === 'tag'
    const prefix = isTag ? 'refs/tags/' : 'refs/heads/'
    const error = refNameError(name, isTag)

    if (error) return error
    if (action.kind === 'rename' && name === action.name) return 'Enter a new branch name.'

    if (repo.refs[prefix + name]) {
      return isTag ? 'This tag already exists.' : 'This branch already exists.'
    }

    return undefined
  }

  const renderAction = () => {
    switch (action.kind) {
      case 'worktree':
        return (
          <InlineAction
            title={action.owner.label}
            icon={FolderGit2}
            confirm="Open worktree"
            onCancel={onClose}
            onSubmit={() => onWorktree(action.owner)}
          >
            <span
              className="min-w-[140px] flex-1 truncate text-muted"
              title={action.owner.path}
            >
              Checked out at {action.owner.path}
            </span>
          </InlineAction>
        )
      case 'push':
        return (
          <PushForm
            repo={repo}
            source={action.source}
            initialRemote={action.remote}
            onCancel={onClose}
            onConfirm={onPush}
          />
        )
      case 'choose':
        return (
          <div
            className="flex min-w-0 items-center gap-2"
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return

              event.preventDefault()
              event.stopPropagation()
              onClose()
            }}
          >
            <span className="shrink-0 font-medium">Switch to</span>
            <div className="flex min-w-0 gap-1 overflow-x-auto">
              {action.branches.map((ref, index) => (
                <button
                  key={ref}
                  type="button"
                  autoFocus={index === 0}
                  onClick={() => onSwitch(ref)}
                  className="button-plain bg-raised"
                >
                  <GitBranch size={14} className="text-green" />
                  {ref.replace(/^refs\/heads\//, '')}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="icon-button"
              title="Cancel (Esc)"
              onClick={onClose}
            >
              <X size={16} />
            </button>
          </div>
        )
      case 'stash':
        return (
          <TextAction
            title="Stash all changes"
            field="Description (optional)"
            icon={Archive}
            confirm="Stash"
            optional
            onCancel={onClose}
            onConfirm={(text) =>
              onExecute(['stash', 'push', '-u', ...(text ? ['-m', text] : [])])
            }
          />
        )
      case 'rename':
        return (
          <TextAction
            title="Rename branch"
            field="New branch name"
            icon={Pencil}
            initial={action.name}
            validate={validate}
            confirm="Rename"
            onCancel={onClose}
            onConfirm={(name) => onExecute(
              ['branch', '-m', '--', action.name, name],
            )}
          />
        )
      case 'track':
        return (
          <TextAction
            title={`Track ${action.ref.slice('refs/remotes/'.length)}`}
            field="Local branch name"
            icon={GitBranchPlus}
            initial={action.suggested}
            validate={validate}
            confirm="Create and switch"
            onCancel={onClose}
            onConfirm={(name) => onExecute(
              ['switch', '--track', '-c', name, action.ref],
            )}
          />
        )
      case 'branch':
      case 'tag': {
        const isTag = action.kind === 'tag'
        const start = action.start?.startsWith('refs/')
          ? action.start.split('/').slice(2).join('/')
          : action.start?.slice(0, 8)
        const title = isTag ? 'New tag' : 'New branch'

        return (
          <TextAction
            title={start ? `${title} at ${start}` : title}
            field={isTag ? 'Tag name' : 'Branch name'}
            icon={isTag ? Tag : GitBranchPlus}
            validate={validate}
            confirm={isTag ? 'Create tag' : 'Create and switch'}
            onCancel={onClose}
            onConfirm={(name) =>
              onExecute([
                ...(isTag ? ['tag', '--'] : ['switch', '-c']),
                name,
                ...(action.start ? [action.start] : []),
              ])
            }
          />
        )
      }
    }
  }

  return (
    <div className="flex max-h-[50vh] min-h-[44px] shrink-0 items-start overflow-y-auto bg-panel px-3 py-1.5">
      <div
        className={
          action.kind === 'push'
            ? 'w-full max-w-[650px] min-w-0'
            : 'w-full max-w-[590px] min-w-0'
        }
        key={JSON.stringify(action)}
      >
        {renderAction()}
      </div>
    </div>
  )
}
