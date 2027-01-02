import { useSyncExternalStore } from 'react';
import { CompilerPage } from './CompilerPage';
import { Link } from './Link';
import { useTheme } from './useTheme';
import { WorkbenchPage } from './Workbench';

const subscribe = (notify: () => void) => {
  addEventListener('popstate', notify);
  return () => removeEventListener('popstate', notify);
};
const usePath = () => useSyncExternalStore(subscribe, () => location.pathname);

function route(path: string) {
  if (path === '/') return { page: 'workbench' as const, slug: 'sir-1927' };
  const slug = path.match(/^\/sim\/([a-z0-9-]{1,40})\/?$/)?.[1];
  if (slug) return { page: 'workbench' as const, slug };
  return { page: /^\/specimens\/?$/.test(path) ? 'specimens' as const : 'missing' as const };
}

export function App() {
  const { mode, next, theme } = useTheme();
  const at = route(usePath());
  const tab = (active: boolean) => ({ className: 'nav-link', 'aria-current': active ? ('page' as const) : undefined });
  return (
    <>
      <header className="glass sticky top-0 z-30 border-b border-line">
        <div className="mx-auto flex h-14 max-w-[1500px] items-center gap-2 px-4 sm:gap-6 sm:px-6">
          <Link href="/" className="flex min-h-11 items-center font-display text-lg">Paper2Sim</Link>
          <nav className="flex gap-1 text-sm">
            <Link href="/" {...tab(at.page === 'workbench')}>Workbench</Link>
            <Link href="/specimens" {...tab(at.page === 'specimens')}>Specimens</Link>
          </nav>
          <button className="btn-quiet ml-auto text-sm capitalize" onClick={next} aria-label={`Theme: ${mode}. Change theme`}>{mode}</button>
        </div>
      </header>
      <main>
        {at.page === 'workbench' && <WorkbenchPage key={at.slug} slug={at.slug} theme={theme} />}
        {at.page === 'specimens' && <CompilerPage theme={theme} />}
        {at.page === 'missing' && (
          <div className="mx-auto max-w-xl px-4 py-20">
            <h1 className="font-display text-3xl">There is no page here</h1>
            <p className="mt-3 text-muted">Check the address, or pick a simulation to open.</p>
            <Link href="/specimens" className="btn-primary mt-6">Browse specimens</Link>
          </div>
        )}
      </main>
      <footer className="mx-auto max-w-[1500px] px-4 pb-8 sm:px-6">
        <div className="border-t border-line pt-4 text-xs text-muted">
          <p>Educational mathematical models only. Not medical or public-health advice.</p>
          <p className="mt-1">Thank you to arXiv for use of its open access interoperability.</p>
        </div>
      </footer>
    </>
  );
}
