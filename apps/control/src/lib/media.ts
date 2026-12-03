import { useEffect, useState } from 'react';

/** The machine's touch screen (DESIGN.md §4): the context panel lies as a sheet along the bottom (`App`'s layout choice) */
export const SHEET_QUERY = '(max-width: 1023px), (orientation: portrait)';

/**
 * Whether a media query matches, followed live. Without `matchMedia` (a test's jsdom, nothing to ask) it does not match –
 * `App` has always had it, a component that only wants to know the layout must not need a stub for it.
 */
export function useMediaQuery(query: string): boolean {
  const ask = () => (typeof matchMedia === 'function' ? matchMedia(query) : null);
  const [matches, setMatches] = useState(() => ask()?.matches ?? false);
  useEffect(() => {
    const list = ask();
    if (!list) return;
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `ask` only closes over `query`
  }, [query]);
  return matches;
}
