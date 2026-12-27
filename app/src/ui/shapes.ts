export function cutPoints(left: number, top: number, right: number, bottom: number, cut: number): string {
  return [
    [left + cut, top],
    [right - cut, top],
    [right, top + cut],
    [right, bottom - cut],
    [right - cut, bottom],
    [left + cut, bottom],
    [left, bottom - cut],
    [left, top + cut],
  ].map((point) => point.join(",")).join(" ");
}

export function hatchPath(x: number, y: number, count: number, height = 7, step = 9): string {
  return Array.from({ length: count }, (_, index) => `M${x + index * step} ${y + height}l${height - 1} ${-height}h4l${1 - height} ${height}z`).join("");
}

export function barsPath(bars: { x: number; center: number; height: number }[]): string {
  return bars.map(({ x, center, height }) => `M${x} ${(center - height / 2).toFixed(1)}v${height.toFixed(1)}`).join("");
}
