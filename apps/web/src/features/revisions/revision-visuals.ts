import type { Revision, RevisionAction, RevisionOperation } from '@git-bro/contracts'
import {
  ArrowUpFromLine,
  Cherry,
  Cloud,
  Combine,
  GitBranch,
  GitCommitHorizontal,
  GitCompareArrows,
  GitMerge,
  GitPullRequestArrow,
  Tag,
  type LucideIcon,
} from 'lucide-react'
import { THEME_COLORS } from '../../utils/colors'

export function operationIcon(kind: RevisionOperation): LucideIcon {
  switch (kind) {
    case 'merge':
      return GitMerge
    case 'squash':
      return Combine
    case 'rebase':
      return GitPullRequestArrow
    case 'cherryPick':
      return Cherry
    case 'push':
      return ArrowUpFromLine
    case 'compare':
      return GitCompareArrows
  }
}

export function revisionIcon(point: Revision): LucideIcon {
  if (point.ref === null) return GitCommitHorizontal
  if (point.remote) return Cloud
  if (point.tag) return Tag
  return GitBranch
}

export function revisionColor(point: Revision): string {
  if (point.current) return THEME_COLORS.green
  if (point.remote) return THEME_COLORS.blue
  if (point.tag) return THEME_COLORS.muted
  return THEME_COLORS.silver
}

export function dropActionLabel(action: RevisionAction): string {
  switch (action.kind) {
    case 'merge':
      return 'Merge into target…'
    case 'squash':
      return 'Squash and stage…'
    case 'rebase':
      return action.source.local ? 'Rebase source onto target…' : 'Rebase target onto source…'
    case 'cherryPick':
      return 'Cherry-pick onto target…'
    case 'push':
      return 'Push to remote branch…'
    case 'compare':
      return 'Compare changes'
  }
}
