import type { MapDimensions } from './models'

export function readMapDimensions(data: FormData): MapDimensions {
  const widthFeet = Number(data.get('widthFeet'))
  const heightFeet = Number(data.get('heightFeet'))
  if (!(widthFeet > 0 && heightFeet > 0 && Number.isFinite(widthFeet) && Number.isFinite(heightFeet))) {
    throw new Error('Ingresá un ancho y un alto mayores que cero.')
  }
  return { widthFeet, heightFeet }
}

export function MapDimensionFields({ dimensions }: { dimensions?: MapDimensions }) {
  return <div className="field-grid">
    <label className="field"><span>Ancho (pies)</span><input name="widthFeet" type="number" min="0" max={dimensions ? undefined : 10000} step="any" placeholder="60" defaultValue={dimensions?.widthFeet} required /></label>
    <label className="field"><span>Alto (pies)</span><input name="heightFeet" type="number" min="0" max={dimensions ? undefined : 10000} step="any" placeholder="40" defaultValue={dimensions?.heightFeet} required /></label>
  </div>
}
