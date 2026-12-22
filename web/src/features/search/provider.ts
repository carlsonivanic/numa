export interface SearchHit {
  id: string
  title: string
  subtitle?: string
  /** App route, or `href` for a server page. */
  to?: string
  href?: string
}

/** Results for Cmd+K. WP-3B connects this to GET /api/numa/search. */
export async function searchProvider(_query: string): Promise<SearchHit[]> {
  return []
}
