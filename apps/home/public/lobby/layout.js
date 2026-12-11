// Center the shorter rows at the two ends. Keep the entire collection in view.
export function rows(count, aspect, xr) {
  const columns = Math.min(count, xr ? 9 : Math.max(1, Math.round(Math.sqrt(count * aspect))));
  const height = Math.ceil(count / columns);
  const sizes = Array(height).fill(columns);
  const spare = height * columns - count;
  sizes[0] -= Math.floor(spare / 2);
  sizes[height - 1] -= Math.ceil(spare / 2);
  return sizes;
}
