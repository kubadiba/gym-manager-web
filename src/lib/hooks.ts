import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

/** Sets document.title and, on route change, moves focus to the page <h1> (WCAG 2.4.3). */
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = `${title} · Пульс`;
  }, [title]);
}

export function useRouteFocus() {
  const { pathname } = useLocation();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const h = document.getElementById('page-title');
    (h ?? document.getElementById('main'))?.focus({ preventScroll: false });
  }, [pathname]);
}

export function useDebounced<T>(value: T, delay = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), delay);
    return () => window.clearTimeout(t);
  }, [value, delay]);
  return v;
}
