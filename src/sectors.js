// The simulation keeps cumulative crossings. Compare individual split lengths.
export function durations(crossings) {
  return crossings.map((ms, i) => ms - (crossings[i - 1] ?? 0))
}
export function splitColor(ms, record, personal) {
  if (record == null || ms < record) return 'purple'
  if (personal == null || ms < personal) return 'green'
  return 'yellow'
}
export function formatSplit(ms) {
  return (ms / 1000).toFixed(3)
}
