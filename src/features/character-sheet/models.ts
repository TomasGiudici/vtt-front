export type PdfValue = string | boolean | string[]
export interface PdfField {
  name: string
  kind: 'text' | 'checkbox' | 'radio' | 'select' | 'options'
  readonly: boolean
  options?: string[]
  multiple?: boolean
  multiline?: boolean
  maxLength?: number
}
export interface Sheet {
  pdfId: string
  revision: number
  fields: PdfField[]
  values: Record<string, PdfValue>
}
