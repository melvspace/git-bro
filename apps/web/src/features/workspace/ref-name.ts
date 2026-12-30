export function refNameError(name: string, isTag = false): string | undefined {
  if (name.startsWith('-')) return 'Names cannot start with a dash.'
  if (name.includes(' ')) return 'Use a dash or slash instead of spaces.'
  if (!isTag && name === 'HEAD') return 'HEAD is reserved by Git.'

  if (
    name.includes('..') ||
    name.includes('@{') ||
    name.endsWith('.') ||
    /[~^:?*\[\\\s]/.test(name) ||
    name.split('/').some(
      (part) => !part || part.startsWith('.') || part.endsWith('.lock'),
    )
  ) {
    return 'Enter a valid Git reference name.'
  }

  return undefined
}
