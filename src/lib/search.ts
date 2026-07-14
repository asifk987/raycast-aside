// Multi-word, order-independent substring filter over title + url. Each whitespace-
// separated word must hit somewhere; cheaper than fuzzy match and good enough for
// the small N (tens-to-low-hundreds) of tabs and bookmarks.

interface Searchable {
  title?: string;
  url: string;
}

export function filterSearchable<T extends Searchable>(items: T[], query: string): T[] {
  if (!query) return items;
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return items;

  return items.filter((item) => {
    const title = item.title?.toLowerCase();
    const url = item.url.toLowerCase();
    return words.every((w) => (title && title.includes(w)) || url.includes(w));
  });
}
