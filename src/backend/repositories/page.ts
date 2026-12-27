export interface PageRequest {
  page: number;
  pageSize: number;
}

export interface EntityPage<Entity> {
  entries: Entity[];
  totalEntries: number;
}

export function toSkipAndTake({ page, pageSize }: PageRequest): { skip: number; take: number } {
  return { skip: (page - 1) * pageSize, take: pageSize };
}
