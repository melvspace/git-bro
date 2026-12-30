import {
  parseConflictDocument,
  type Change,
  type ConflictSession,
  type WorkingTree,
} from '@git3/contracts'
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { useCenterViewer } from '../features/workspace/useCenterViewer'

const modified: Change = { path: 'example.ts', status: 'M', staged: false }
const conflict: Change = { path: 'conflict.txt', status: 'U', staged: false }

function setup() {
  const onFinished = vi.fn()
  const onFailure = vi.fn()

  const perform = async (task: () => Promise<void>) => {
    await task().catch(onFailure)
  }

  const { result } = renderHook(() =>
    useCenterViewer({
      repoPath: '/project',
      perform,
      onFinished,
    }),
  )

  return { result, onFinished, onFailure }
}

function pendingDiff() {
  let complete: (diff: string) => void
  const promise = new Promise<string>((resolve) => {
    complete = resolve
  })

  return { load: () => promise, finish: () => complete('slow response') }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('File preview lifecycle', () => {
  it('updates working diffs on refresh without reopening a closed preview', async () => {
    const tree: WorkingTree = {
      staged: [],
      unstaged: [modified],
      hasConflicts: false,
      count: 1,
    }
    const onFinished = vi.fn()
    const perform = vi.fn()
    const load = vi.spyOn(api, 'workingDiff').mockResolvedValue('new contents')
    const { result, rerender } = renderHook(
      (snapshot: WorkingTree) =>
        useCenterViewer({
          repoPath: '/project',
          tree: snapshot,
          perform,
          onFinished,
        }),
      { initialProps: tree },
    )

    await act(
      () => result.current.openDiff(
        modified.path,
        async () => 'original',
        modified,
      ),
    )
    await act(async () => rerender({ ...tree }))
    expect(result.current.centerView).toMatchObject({ diff: 'new contents' })
    expect(load).toHaveBeenCalledOnce()

    rerender({ ...tree, unstaged: [], count: 0 })
    expect(result.current.centerView).toBeNull()
    expect(onFinished).toHaveBeenCalledOnce()
    rerender(tree)
    expect(load).toHaveBeenCalledOnce()
  })

  it('ignores a late response after selecting another file or leaving the viewer', async () => {
    const { result } = setup()
    const first = pendingDiff()
    const last = pendingDiff()

    act(() => {
      void result.current.openDiff('slow.ts', first.load)
    })
    expect(result.current.centerView?.kind).toBe('loading')

    await act(async () => {
      await result.current.openDiff('new.ts', async () => 'new contents')
      first.finish()
    })
    expect(result.current.centerView).toMatchObject({
      kind: 'diff',
      path: 'new.ts',
      diff: 'new contents',
    })

    await act(async () => {
      void result.current.openDiff('closed.ts', last.load)
      result.current.closeCenterView()
      last.finish()
    })
    expect(result.current.centerView).toBeNull()
  })

  it('allows retrying a failed preview for the same file', async () => {
    const { result } = setup()
    const load = vi
      .fn()
      .mockRejectedValueOnce(new Error('File unavailable'))
      .mockResolvedValue('contents')

    await act(() => result.current.openDiff('demo', load))
    const failure = result.current.centerView

    if (failure?.kind !== 'error') throw new Error('Expected an inline error')

    expect(failure.message).toBe('File unavailable')
    await act(async () => failure.retry())
    expect(result.current.centerView).toMatchObject(
      { kind: 'diff', path: 'demo' },
    )
  })

  it('keeps the diff after failed staging and returns to files only on success', async () => {
    const { result, onFinished, onFailure } = setup()
    const error = new Error('Index is locked')
    const stage = vi
      .spyOn(api, 'stageFiles')
      .mockRejectedValueOnce(error)
      .mockResolvedValue('')

    await act(() =>
      result.current.openDiff(
        modified.path,
        async () => 'working changes',
        modified,
      ),
    )
    await act(() => result.current.applyDiffSelection([]))
    expect(onFailure).toHaveBeenCalledWith(error)
    expect(onFinished).not.toHaveBeenCalled()
    expect(result.current.centerView?.kind).toBe('diff')

    await act(() => result.current.applyDiffSelection([]))
    expect(stage).toHaveBeenCalledWith('/project', [modified])
    expect(result.current.centerView).toBeNull()
    expect(onFinished).toHaveBeenCalledOnce()
  })

  it('updates the displayed patch after partial staging and closes after the last hunk', async () => {
    const { result, onFinished } = setup()
    const apply = vi.spyOn(api, 'applyLines').mockResolvedValue('')
    vi.spyOn(api, 'workingDiff').mockResolvedValueOnce(
      'remaining lines',
    ).mockResolvedValue(
      '',
    )

    await act(() =>
      result.current.openDiff(
        modified.path,
        async () => 'all changes',
        modified,
      ),
    )
    await act(() => result.current.applyDiffSelection([3]))
    expect(result.current.centerView).toMatchObject({ diff: 'remaining lines' })
    expect(onFinished).not.toHaveBeenCalled()

    await act(() => result.current.applyDiffSelection([5]))
    expect(apply).toHaveBeenLastCalledWith(
      '/project',
      'remaining lines',
      [5],
      modified,
    )
    expect(onFinished).toHaveBeenCalledOnce()
  })

  it('retains failed resolutions and restores drafts only for unchanged files and index entries', async () => {
    const { result, onFailure, onFinished } = setup()
    const error = new Error('Conflict changed externally')
    const doc = parseConflictDocument(
      '<<<<<<< HEAD\na\n=======\nb\n>>>>>>> topic\n',
    )
    const session: ConflictSession = {
      text: doc.text,
      blocks: doc.blocks,
      path: conflict.path,
      originalHash: 'first',
      entries: 'entry',
    }
    const read = vi.spyOn(api, 'readConflict').mockResolvedValue(session)
    vi.spyOn(api, 'saveConflict').mockRejectedValueOnce(error).mockResolvedValue(
      undefined,
    )

    await act(() => result.current.openConflict(conflict))
    result.current.rememberChoices(['both'])
    await act(() => result.current.saveConflictChoices(['both']))
    expect(onFailure).toHaveBeenCalledWith(error)
    expect(result.current.centerView?.kind).toBe('conflict')
    expect(onFinished).not.toHaveBeenCalled()

    act(() => result.current.closeCenterView())
    await act(() => result.current.openConflict(conflict))
    expect(result.current.initialChoices).toEqual(['both'])

    read.mockResolvedValueOnce({ ...session, entries: 'different' })
    await act(() => result.current.openConflict(conflict))
    expect(result.current.initialChoices).toBeUndefined()

    read.mockResolvedValueOnce({ ...session, originalHash: 'changed' })
    await act(() => result.current.openConflict(conflict))
    expect(result.current.initialChoices).toBeUndefined()

    await act(() => result.current.openConflict(conflict))
    await act(() => result.current.saveConflictChoices(['current']))
    expect(onFinished).toHaveBeenCalledOnce()
    expect(result.current.centerView).toBeNull()

    await act(() => result.current.openConflict(conflict))
    expect(result.current.initialChoices).toBeUndefined()
  })

  it('requires an explicit action to stage files without editable conflict markers', async () => {
    const { result } = setup()
    const stage = vi.spyOn(api, 'stageFiles').mockResolvedValue('')
    vi.spyOn(api, 'readConflict').mockResolvedValue(null)

    await act(() => result.current.openConflict(conflict))
    expect(result.current.centerView?.kind).toBe('manual')
    expect(stage).not.toHaveBeenCalled()

    await act(() => result.current.moveFiles([conflict]))
    expect(stage).toHaveBeenCalledWith('/project', [conflict])
  })
})
