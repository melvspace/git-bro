import { FolderGit2 } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { getDesktopBridge } from '../../api/bridge'
import { api } from '../../api/client'
import { notify } from '../../state/toast-store'

function hasExternalFiles(e: React.DragEvent): boolean {
  const types = Array.from(e.dataTransfer.types)
  return types.includes('Files') && !types.some((t) => t.startsWith('application/x-git3-'))
}

export function RepositoryDropOverlay({
  onOpenDirectory,
  children,
}: {
  onOpenDirectory: (dir: string) => Promise<void>
  children: ReactNode
}) {
  const [hovering, setHovering] = useState(false)
  const depthRef = useRef(0)

  const handleDragEnter = (e: React.DragEvent) => {
    if (!hasExternalFiles(e)) return
    e.preventDefault()
    depthRef.current += 1
    setHovering(true)
  }

  const handleDragOver = (e: React.DragEvent) => {
    if (!hasExternalFiles(e)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  }

  const handleDragLeave = (e: React.DragEvent) => {
    if (!hasExternalFiles(e)) return
    depthRef.current = Math.max(0, depthRef.current - 1)
    if (depthRef.current === 0) setHovering(false)
  }

  const handleDrop = async (e: React.DragEvent) => {
    if (!hasExternalFiles(e)) return
    e.preventDefault()
    depthRef.current = 0
    setHovering(false)

    const bridge = getDesktopBridge()
    const rawPaths: string[] = []
    for (const file of Array.from(e.dataTransfer.files)) {
      const filePath = bridge
        ? bridge.getPathForFile(file)
        : (file as File & { path?: string }).path ?? ''
      if (filePath) rawPaths.push(filePath)
    }

    if (rawPaths.length === 0) {
      notify('Drop a local repository folder or a file inside one.')
      return
    }

    try {
      const dirs = await api.resolveDroppedPaths(rawPaths)
      if (dirs.length === 0) {
        notify('Drop a local repository folder or a file inside one.')
        return
      }
      for (const dir of dirs) {
        await onOpenDirectory(dir)
      }
    } catch (err) {
      notify(err)
    }
  }

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(e) => void handleDrop(e)}
      className="relative flex h-full w-full flex-col overflow-hidden"
    >
      {children}
      {hovering && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center border-[3px] border-accent bg-base/90">
          <div className="flex flex-col items-center gap-3">
            <FolderGit2 size={40} className="text-accent" />
            <span className="text-[20px] font-medium text-ink">Drop to open repository</span>
          </div>
        </div>
      )}
    </div>
  )
}
