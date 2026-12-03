import { PROJECTS } from './content.ts';

/**
 * What a link can open: the desk, a set's booklet (`/sets/<id>`) or the green plate to build on
 * (`/build`). Each set also gets its own page at build time (`setPagesPlugin`), so a shared link
 * previews with that set's title and picture.
 */
export type Route = { kind: 'desk' } | { kind: 'set'; id: string } | { kind: 'build' };

export function parseRoute(pathname: string): Route {
  const path = pathname.replace(/\/+$/, '');
  const set = /^\/sets\/([\w-]+)$/.exec(path);
  if (set && PROJECTS.some((project) => project.id === set[1])) return { kind: 'set', id: set[1] };
  if (path === '/build') return { kind: 'build' };
  return { kind: 'desk' };
}

export function pathOf(route: Route) {
  if (route.kind === 'set') return `/sets/${route.id}`;
  if (route.kind === 'build') return '/build';
  return '/';
}

/** Marks history entries the page pushed itself, so closing one goes back rather than forward. */
const PUSHED = 'portfolio-route';

/**
 * Puts the route in the address bar. Opening something pushes an entry, so Back closes it;
 * closing what the page opened goes back to where it was rather than pushing the desk again.
 */
export function navigate(route: Route) {
  const path = pathOf(route);
  if (location.pathname.replace(/\/+$/, '') === path.replace(/\/+$/, '')) return;
  const state = history.state as { [PUSHED]?: boolean } | null;
  if (route.kind === 'desk' && state?.[PUSHED]) {
    history.back();
    return;
  }
  const url = path + location.search + location.hash;
  if (route.kind === 'desk') history.replaceState(null, '', url);
  else history.pushState({ [PUSHED]: true }, '', url);
}
