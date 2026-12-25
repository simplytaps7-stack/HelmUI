// Public pages from the approved mockups (Docs/ca-tax/helmui-professional-website.html, helmui-premium-sign-in.html):
// website -> sign-in -> dashboard. The mockup HTML is rendered as-is; only its buttons are wired to real sign-in.
import { useEffect, useRef, useState } from 'react';
import websiteHtml from './website.html?raw';
import signInHtml from './sign-in.html?raw';

const split = (html: string) => ({
  css: [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n'),
  body: html.slice(html.indexOf('>', html.indexOf('<body')) + 1, html.lastIndexOf('</body>')),
});
const PAGES = { website: split(websiteHtml), signin: split(signInHtml) };

export default function CaPublic({ onGoogleSignIn, onDevSignIn, notice }: { onGoogleSignIn: () => void; onDevSignIn: (email: string) => Promise<void>; notice?: string }) {
  const [page, setPage] = useState((location.hash === '#signin' ? 'signin' : 'website') as 'website' | 'signin');
  const ref = useRef(null as HTMLDivElement | null);

  useEffect(() => {
    const onHash = () => setPage(location.hash === '#signin' ? 'signin' : 'website');
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const root = ref.current!;
    const style = document.createElement('style');
    style.textContent = PAGES[page].css; // mockup CSS lives only while its page is shown
    document.head.appendChild(style);
    window.scrollTo(0, 0);
    const go = (p: string) => { location.hash = p; };
    const status = root.querySelector('#status') as HTMLElement | null;
    const say = (t: string) => { if (status) { status.textContent = t; status.classList.toggle('hidden', !t); } };
    if (notice) say(notice);
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      const a = t.closest('a[href="#website"]');
      if (a) { e.preventDefault(); go('website'); return; }
      if (t.closest('[data-dialog]')) { e.preventDefault(); go('signin'); return; }
      if (t.closest('#google')) { e.preventDefault(); onGoogleSignIn(); return; }
      if (t.closest('.menu')) { const nav = root.querySelector('#mobileNav'); const open = nav?.classList.toggle('open'); t.closest('.menu')!.setAttribute('aria-expanded', String(!!open)); }
    };
    const form = root.querySelector('#login') as HTMLFormElement | null;
    const onSubmit = async (e: Event) => {
      e.preventDefault();
      const btn = root.querySelector('#submit') as HTMLButtonElement;
      btn.disabled = true; say('Signing you in…');
      try { await onDevSignIn(((root.querySelector('#email') as HTMLInputElement)?.value || '').trim()); }
      catch (err: any) { say(String(err?.message || 'Sign-in failed. Try again or use Google.')); btn.disabled = false; }
    };
    root.addEventListener('click', onClick);
    form?.addEventListener('submit', onSubmit);
    const year = root.querySelector('#year'); if (year) year.textContent = String(new Date().getFullYear());
    return () => { style.remove(); root.removeEventListener('click', onClick); form?.removeEventListener('submit', onSubmit); };
  }, [page, notice]);

  return <div ref={ref} data-page={page} dangerouslySetInnerHTML={{ __html: PAGES[page].body }} />;
}
