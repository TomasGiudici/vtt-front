export const tokenSizeFeet = 5
export const defaultFeetPerPixel = tokenSizeFeet / 64

export function tokenSizePixels(feetPerPixel: number) {
  return tokenSizeFeet / feetPerPixel
}
