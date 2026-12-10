export const tokenSizeFeet = 5
export const defaultFeetPerPixel = 0.05

export function tokenSizePixels(feetPerPixel: number) {
  return tokenSizeFeet / feetPerPixel
}

export function scalePoint({ x, y }: { x: number; y: number }, ratio: number) {
  return { x: x * ratio, y: y * ratio }
}
