import { File as FileIcon, FilePdf, Image, Paperclip, Trash } from '@phosphor-icons/react'
import { type DragEvent, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { formatBytes } from '@/lib/format'
import type { DocumentRef } from '@/lib/types'
import { cn } from '@/lib/utils'

const ACCEPT = 'image/*,application/pdf'

/** Attached files with "Add file" and drag and drop. Ask before `onRemove` deletes a saved file. */
export function Attachments({
  files,
  onAdd,
  onRemove,
  href,
  busy,
  accept = ACCEPT,
}: {
  files: DocumentRef[]
  onAdd?: (files: File[]) => void
  onRemove?: (file: DocumentRef) => void
  href?: (file: DocumentRef) => string
  busy?: boolean
  accept?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const drag = (e: DragEvent, on: boolean) => {
    if (!onAdd) return
    e.preventDefault()
    setOver(on)
  }
  return (
    <div
      onDragOver={(e) => drag(e, true)}
      onDragLeave={(e) => drag(e, false)}
      onDrop={(e) => {
        drag(e, false)
        onAdd?.([...e.dataTransfer.files])
      }}
      className={cn('rounded-md', over && 'bg-primary-soft')}
    >
      {files.length > 0 && (
        <ul className="divide-y divide-line">
          {files.map((file) => {
            const Icon = file.contentType === 'application/pdf' ? FilePdf : file.contentType.startsWith('image/') ? Image : FileIcon
            return (
              <li key={file.id} className="flex min-h-12 items-center gap-3">
                <Icon size={20} className="shrink-0 text-muted" />
                <span className="min-w-0 flex-1">
                  {href ? (
                    <a href={href(file)} target="_blank" rel="noreferrer" className="block truncate font-medium text-primary">
                      {file.name}
                    </a>
                  ) : (
                    <span className="block truncate font-medium">{file.name}</span>
                  )}
                  <span className="text-caption text-muted">{formatBytes(file.size)}</span>
                </span>
                {onRemove && (
                  <Button variant="ghost" size="icon" aria-label={`Remove ${file.name}`} onClick={() => onRemove(file)}>
                    <Trash size={18} />
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {onAdd && (
        <>
          <input
            ref={input}
            type="file"
            multiple
            accept={accept}
            hidden
            onChange={(e) => {
              if (e.target.files?.length) onAdd([...e.target.files])
              e.target.value = ''
            }}
          />
          <Button variant="link" disabled={busy} onClick={() => input.current?.click()} className="px-0">
            <Paperclip size={18} />
            {busy ? 'Uploading…' : 'Add file'}
          </Button>
        </>
      )}
    </div>
  )
}
