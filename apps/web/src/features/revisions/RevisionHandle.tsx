import { revisionAccepts, type Revision } from '@git-bro/contracts'
import { useState, type ReactNode } from 'react'
import { useDragStore } from './drag-store'

export type RevisionDropHandler = (
  source: Revision,
  target: Revision,
  position: { x: number; y: number },
) => void

export function RevisionHandle({
  repoRoot,
  revision,
  onDrop,
  className = '',
  children,
}: {
  repoRoot: string
  revision: Revision
  onDrop: RevisionDropHandler
  className?: string
  children: ReactNode
}) {
  const [over, setOver] = useState(false)

  const canAccept = () => {
    const payload = useDragStore.getState().payload
    return (
      payload?.kind === 'revision' &&
      payload.repoRoot === repoRoot &&
      revisionAccepts(revision, payload.revision)
    )
  }

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.stopPropagation()
        useDragStore.getState().start({ kind: 'revision', repoRoot, revision })
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('application/x-git3-revision', revision.label)
      }}
      onDragEnd={() => {
        setOver(false)
        useDragStore.getState().clear()
      }}
      onDragOver={(e) => {
        if (!canAccept()) return
        e.preventDefault()
        e.stopPropagation()
        e.dataTransfer.dropEffect = 'move'
        if (!over) setOver(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
        setOver(false)
      }}
      onDrop={(e) => {
        if (!canAccept()) return
        e.preventDefault()
        e.stopPropagation()
        setOver(false)
        const payload = useDragStore.getState().payload
        useDragStore.getState().clear()
        if (payload?.kind === 'revision') {
          onDrop(payload.revision, revision, { x: e.clientX, y: e.clientY })
        }
      }}
      className={[
        'relative',
        over ? 'ring-2 ring-inset ring-accent bg-accent/10 rounded-[4px]' : '',
        className,
      ].join(' ')}
    >
      {children}
    </div>
  )
}
