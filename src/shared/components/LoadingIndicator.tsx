import { LoaderCircle } from 'lucide-react'

export function LoadingIndicator({ label }: { label: string }) {
  return <span className="loading-indicator" role="status">
    <LoaderCircle size={20} aria-hidden="true" />
    {label}
  </span>
}
