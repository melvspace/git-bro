import { parseConflictDocument, type ConflictSession } from '@git-bro/contracts'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConflictPane } from '../features/conflict/ConflictPane'
import { DiffPane } from '../features/diff/DiffPane'
import { HomeView } from '../features/shell/HomeView'

afterEach(() => {
  cleanup()
})

describe('GIT3 UI components', () => {
  it('renders GIT3 branding and recent repositories on HomeView', () => {
    const onOpenRecent = vi.fn()
    const onRemoveRecent = vi.fn()

    render(
      <HomeView
        recent={['/code/alpha', '/code/beta']}
        onOpen={vi.fn()}
        onClone={vi.fn()}
        onOpenRecent={onOpenRecent}
        onRemoveRecent={onRemoveRecent}
      />,
    )

    expect(screen.getByText('GIT3')).toBeTruthy()
    expect(screen.getByText('alpha')).toBeTruthy()
    fireEvent.click(screen.getByText('alpha'))
    expect(onOpenRecent).toHaveBeenCalledWith('/code/alpha')
  })

  it('supports inline partial hunk/line selection in DiffPane', () => {
    const diff = [
      'diff --git a/demo.ts b/demo.ts',
      'index 111..222 100644',
      '--- a/demo.ts',
      '+++ b/demo.ts',
      '@@ -1,3 +1,4 @@',
      ' const a = 1',
      '-const b = 2',
      '+const b = 20',
      '+const c = 30',
      ' const d = 4',
      '',
    ].join('\n')

    const onApply = vi.fn()
    const onClose = vi.fn()

    render(
      <DiffPane
        path="demo.ts"
        diff={diff}
        change={{ path: 'demo.ts', status: 'M', staged: false }}
        onClose={onClose}
        onApply={onApply}
      />,
    )

    expect(screen.getByText('Stage file')).toBeTruthy()
    fireEvent.click(screen.getByText('Select hunk'))
    expect(screen.getByText('Stage 3 lines')).toBeTruthy()
    fireEvent.click(screen.getByText('Stage 3 lines'))
    expect(onApply).toHaveBeenCalledWith([6, 7, 8])

    fireEvent.click(screen.getByText('Graph'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('resolves conflicts step by step and previews result inline in ConflictPane', () => {
    const raw = 'top\n<<<<<<< HEAD\nmine\n=======\ntheirs\n>>>>>>> feat\nbottom\n'
    const doc = parseConflictDocument(raw)
    const session: ConflictSession = {
      path: 'conflict.txt',
      text: doc.text,
      blocks: [...doc.blocks],
      entries: '100644',
      originalHash: 'abc',
    }

    const onSave = vi.fn()
    render(<ConflictPane session={session} onClose={vi.fn()} onSave={onSave} />)

    expect(screen.getByText(/Conflict 1 of 1/)).toBeTruthy()
    const saveBtn = screen.getByText('Save and stage') as HTMLButtonElement
    expect(saveBtn.disabled).toBe(true)

    fireEvent.click(screen.getByText('Keep both'))
    expect(screen.getByText('Result preview')).toBeTruthy()
    expect(saveBtn.disabled).toBe(false)

    fireEvent.click(saveBtn)
    expect(onSave).toHaveBeenCalledWith(['both'])
  })
})
