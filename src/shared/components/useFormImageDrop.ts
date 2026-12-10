import { useEffect, useRef, useState } from 'react'

const imageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
export const formImageTypes = imageTypes.join(',')

export function useFormImageDrop(onSelect: (file: File) => void, disabled: boolean) {
  const input = useRef<HTMLInputElement>(null)
  const [draggingImage, setDraggingImage] = useState(false)

  useEffect(() => {
    const field = input.current
    const form = field?.form
    if (!field || !form) return

    function dragOver(event: DragEvent) {
      const transfer = event.dataTransfer
      if (!transfer?.types.includes('Files')) return
      event.preventDefault()
      const acceptsImage = !disabled && (!transfer.items.length || [...transfer.items].some(item =>
        item.kind === 'file' && (!item.type || imageTypes.includes(item.type))))
      transfer.dropEffect = acceptsImage ? 'copy' : 'none'
      setDraggingImage(acceptsImage)
    }

    function dragLeave(event: DragEvent) {
      if (!(event.relatedTarget instanceof Node) || !form?.contains(event.relatedTarget)) setDraggingImage(false)
    }

    function drop(event: DragEvent) {
      if (!event.dataTransfer?.types.includes('Files')) return
      event.preventDefault()
      setDraggingImage(false)
      if (disabled || !field) return
      const file = [...event.dataTransfer.files].find(candidate => candidate.size > 0 &&
        (candidate.type ? imageTypes.includes(candidate.type) : /\.(jpe?g|png|webp|gif)$/i.test(candidate.name)))
      if (!file) return
      const selection = new DataTransfer()
      selection.items.add(file)
      field.files = selection.files
      onSelect(file)
    }

    form.addEventListener('dragover', dragOver)
    form.addEventListener('dragleave', dragLeave)
    form.addEventListener('drop', drop)
    return () => {
      form.removeEventListener('dragover', dragOver)
      form.removeEventListener('dragleave', dragLeave)
      form.removeEventListener('drop', drop)
    }
  }, [disabled, onSelect])

  return { input, draggingImage: !disabled && draggingImage }
}
