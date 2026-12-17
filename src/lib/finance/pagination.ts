export interface Page<T> {
  items: T[];
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
}

/** Clamps navigation while retaining the full source collection for filtering and totals. */
export function paginate<T>(items: T[], requestedPage: number, pageSize = 100): Page<T> {
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(pageCount, Math.trunc(requestedPage) || 1));
  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), page, pageCount, pageSize, total };
}
