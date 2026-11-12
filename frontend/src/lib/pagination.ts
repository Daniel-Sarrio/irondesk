// Cuentas de una lista paginada: cuántas páginas hay y qué resultados se ven.
//   pageInfo(2, 25, 60) -> { pages: 3, first: 26, last: 50 }
export function pageInfo(page: number, pageSize: number, total: number) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return { pages, first, last };
}
