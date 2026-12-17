// The light behind a page. Each automation has its own, and its reel's cover replaces it when the browser may read the picture.
const TONES = ['#3550ff', '#d2471d', '#12a06e', '#b83a86', '#8a5cff', '#c98a12']
export const toneOf = (id: number) => TONES[Math.abs(id) % TONES.length]

// A cover's average colour is often muddy. Keeps its hue, and makes it strong enough to glow.
export function vivid(r: number, g: number, b: number): string | null {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  if (d < 14) return null // grey has no hue worth showing
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return `hsl(${Math.round(h * 60)} 78% 52%)`
}
