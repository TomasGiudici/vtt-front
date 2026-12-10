import type { CSSProperties } from 'react'
import type { PdfField, PdfValue } from './models'

export interface PdfWidget {
  id: string
  subtype: string
  fieldName: string
  rect: number[]
  buttonValue?: string
  exportValue?: string
  hidden?: boolean
  readOnly?: boolean
  password?: boolean
  hasAppearance?: boolean
  fieldValue?: string | string[]
  textAlignment?: number
  rotation?: number
  defaultAppearanceData?: { fontName?: string; fontSize?: number; fontColor?: Uint8ClampedArray }
  options?: { exportValue: string; displayValue: string }[]
}

export interface SheetWidget {
  annotation: PdfWidget
  field: PdfField
  style: CSSProperties
}

const fontFamilies = {
  sans: 'Arial, Helvetica, sans-serif',
  serif: '"Times New Roman", Times, serif',
  mono: '"Courier New", Courier, monospace',
}

export function widgetStyle(annotation: PdfWidget, rect: number[], scale: number, pageRotation: number, multiline: boolean): CSSProperties {
  const [x1, y1, x2, y2] = rect
  const rotation = (pageRotation - (annotation.rotation ?? 0) + 360) % 360
  const sideways = rotation === 90 || rotation === 270
  const boxWidth = Math.abs(x2 - x1)
  const boxHeight = Math.abs(y2 - y1)
  const width = sideways ? boxHeight : boxWidth
  const height = sideways ? boxWidth : boxHeight
  const appearance = annotation.defaultAppearanceData
  const font = appearance?.fontName ?? ''
  const color = appearance?.fontColor
  const inset = scale
  // A zero-size AcroForm font is automatic. Start with a legible size for
  // multiline text and allow the full value to scroll inside the original box.
  const automaticSize = multiline ? 10 : Math.min(20, (height / scale - 2) / 1.16)
  const fontSize = (appearance?.fontSize || automaticSize) * scale
  return {
    left: (x1 + x2 - width) / 2,
    top: (y1 + y2 - height) / 2,
    width,
    height,
    transform: rotation ? `rotate(${rotation}deg)` : undefined,
    paddingInline: inset,
    paddingBlock: multiline ? inset : 0,
    fontFamily: /^(ti|times|serif)/i.test(font) ? fontFamilies.serif : /^(cou|mono)/i.test(font) ? fontFamilies.mono : fontFamilies.sans,
    fontWeight: /bold|^(hebo|tibo|cobo)/i.test(font) ? 700 : 400,
    fontStyle: /italic|oblique|^(heit|tiit|coit)/i.test(font) ? 'italic' : 'normal',
    fontSize: Math.max(scale, Math.min(fontSize, (height - 2 * inset) / 1.12)),
    textAlign: annotation.textAlignment === 1 ? 'center' : annotation.textAlignment === 2 ? 'right' : 'left',
    '--sheet-original-ink': color ? `rgb(${color[0]} ${color[1]} ${color[2]})` : undefined,
  } as CSSProperties
}

export function buttonChecked({ annotation, field }: SheetWidget, value: PdfValue | undefined) {
  if (field.kind === 'checkbox') return value === true
  const option = annotation.buttonValue ?? annotation.exportValue
  return option !== undefined && value === option
}

export function hasNativeAppearance({ annotation, field }: SheetWidget) {
  if (field.kind === 'checkbox' || field.kind === 'radio') return !!annotation.hasAppearance
  return field.kind === 'text' && !field.multiline && (field.readonly || !!annotation.readOnly)
}
