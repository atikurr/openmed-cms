export type TableQuery = {
  search: string;
  filter: string;
  sort: string;
  descending: boolean;
  page: number;
  size: number;
};

export function queryRows<T>(
  rows: readonly T[],
  query: TableQuery,
  values: (row: T) => Record<string, string>,
  category?: (row: T) => string,
) {
  const filtered = rows.filter(
    (row) =>
      (!query.filter || category?.(row) === query.filter) &&
      Object.values(values(row)).some((value) =>
        value.toLowerCase().includes(query.search.toLowerCase()),
      ),
  );
  if (query.sort) {
    filtered.sort(
      (a, b) =>
        values(a)[query.sort].localeCompare(values(b)[query.sort], "en", {
          numeric: true,
        }) * (query.descending ? -1 : 1),
    );
  }
  const offset = query.page * query.size;
  return {
    total: filtered.length,
    items: filtered.slice(offset, offset + query.size),
  };
}
