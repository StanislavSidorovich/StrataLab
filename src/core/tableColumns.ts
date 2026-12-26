// Table cards of different heights in two columns with no large hole: the tallest first on the left, then each next tallest to the
// column that stays shorter, the right one when both would end the same. Inside a column the cards keep their order. Pure.

export function twoColumns(heights: readonly number[]): [number[], number[]] {
  const out: [number[], number[]] = [[], []]
  const sum = [0, 0]
  const byHeight = heights.map((_, i) => i).sort((a, b) => heights[b] - heights[a] || a - b)
  for (const i of byHeight) {
    const side = !out[0].length || (out[1].length && sum[0] + heights[i] < sum[1] + heights[i]) ? 0 : 1
    out[side].push(i)
    sum[side] += heights[i]
  }
  return [out[0].sort((a, b) => a - b), out[1].sort((a, b) => a - b)]
}
