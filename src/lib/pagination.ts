// Shared pagination: one page size for every list, one way to
// read ?page=, and one result shape for every paginated
// repository method. A page past the last one clamps to the
// last page instead of erroring; a missing or non-numeric
// ?page= is page 1.
export const PAGE_SIZE = 10;

export type PageResult<T> = {
  items: T[];
  total: number;
  // The page actually served: the requested page clamped into
  // range, so the UI never has to re-query or show an empty
  // page for an out-of-range ?page=.
  page: number;
};

export type PaginationOptions = {
  page?: number;
  pageSize?: number;
};

export function parsePage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const page = Number(raw);
  return Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
}

export function pageCount(total: number, pageSize: number = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

export function clampPage(page: number, totalPages: number): number {
  return Math.min(Math.max(1, page), Math.max(1, totalPages));
}

export function pageOffset(page: number, pageSize: number = PAGE_SIZE): number {
  return (page - 1) * pageSize;
}
