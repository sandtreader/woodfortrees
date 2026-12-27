export type Load = (url: string) => Promise<unknown>;

/** Asks for each file only once, however many want it, unless that fails, and then the next to want it asks again. */
export function createLoader(get: Load): Load {
  const files = new Map<string, Promise<unknown>>();
  return (url) => {
    const known = files.get(url);
    if (known) return known;
    const file = get(url);
    files.set(url, file);
    file.catch(() => files.delete(url));
    return file;
  };
}

/** The one for the page, which the app and every graph in the text share. */
export const load = createLoader(getJson);

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} from ${url}`);
  return response.json();
}
