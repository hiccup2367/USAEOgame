import { useCallback, useEffect, useState } from 'react';

/**
 * Hash routing (#/market) so the static build works on any host, including
 * GitHub Pages sub-paths and file:// without server rewrites.
 */
const read = (): string => window.location.hash.replace(/^#\/?/, '').split('?')[0] ?? '';

export function useHashRoute(): [string, (path: string) => void] {
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => {
      setRoute(read());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  const navigate = useCallback((path: string) => {
    window.location.hash = `/${path}`;
  }, []);
  return [route, navigate];
}
