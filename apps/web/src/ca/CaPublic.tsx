// Public pages from the approved mockups (Docs/ca-tax/helmui-professional-website.html, helmui-premium-sign-in.html):
// website -> sign-in -> dashboard. The mockup HTML is rendered as-is; only its buttons are wired to real sign-in.
import { useEffect, useRef, useState } from 'react';
import websiteHtml from './website.html?raw';
import signInHtml from './sign-in.html?raw';

const split = (html: string) => ({
  // The page lives in a shadow root, so app styles (.nav, .hero, .actions…) cannot reach it; its html/body rules move to the host.
  css: ':host{all:initial;display:block;min-height:100vh}\n' + [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n').replace(/(^|[},\s])(?::root|body)(?=\s*[{,])/g, '$1:host'),
  body: html.slice(html.indexOf('>', html.indexOf('<body')) + 1, html.lastIndexOf('</body>')),
});
const PAGES = { website: split(websiteHtml), signin: split(signInHtml) };

// Round photo when given; otherwise the initials (first and last name) on a colour taken from the name.
function avatar(name: string, photo: string | null, company = false): HTMLElement {
  const el = document.createElement(photo ? 'img' : 'div');
  const base = `width:56px;height:56px;border-radius:${company ? '12px' : '50%'};margin-bottom:12px;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 3px #fff,0 0 0 4px #cfe5e1`;
  if (photo) { (el as HTMLImageElement).src = photo; (el as HTMLImageElement).alt = `Photo of ${name}`; el.style.cssText = base + (company ? ';object-fit:contain;background:#fff' : ';object-fit:cover'); return el; }
  const words = name.trim().split(/\s+/).filter(Boolean);
  const initials = ((words[0]?.[0] ?? '') + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase() || '?';
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0);
  el.textContent = initials; el.setAttribute('aria-label', `${name} initials`);
  el.style.cssText = base + `;background:hsl(${hue} 45% 38%);color:#fff;font-weight:700;font-size:18px;letter-spacing:.5px`;
  return el;
}
// Public testimonials (consenting consultants only): built with text nodes, never innerHTML, so the words cannot run as markup.
async function addTestimonials(root: ShadowRoot) {
  try {
    const { testimonials } = await fetch('/v1/feedback/public/testimonials').then((r) => (r.ok ? r.json() : Promise.reject(new Error('unavailable'))));
    if (!testimonials.length || root.querySelector('#testimonials')) return;
    const sec = document.createElement('section'); sec.id = 'testimonials';
    sec.style.cssText = 'padding:56px 24px;max-width:1100px;margin:0 auto';
    const h = document.createElement('h2'); h.textContent = 'What tax consultants say'; h.style.cssText = 'margin:0 0 6px;font-size:28px';
    const sub = document.createElement('p'); sub.textContent = 'Shared with permission. Names and roles only.'; sub.style.cssText = 'margin:0 0 22px;color:#5b6678';
    const grid = document.createElement('div'); grid.style.cssText = 'display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr))';
    sec.append(h, sub, grid);
    for (const t of testimonials) {
      const card = document.createElement('figure'); card.style.cssText = 'margin:0;padding:18px;border:1px solid #e5e0d6;border-radius:14px;background:#fff';
      card.append(avatar(t.name, t.photo, t.role === 'Company'));
      const q = document.createElement('blockquote'); q.textContent = `“${t.message}”`; q.style.cssText = 'margin:0;line-height:1.5';
      const cap = document.createElement('figcaption'); cap.style.cssText = 'margin-top:12px;color:#5b6678;font-size:14px';
      const who = document.createElement('b'); who.textContent = t.name; who.style.color = '#1b2333';
      cap.append(who, document.createTextNode(t.role ? `, ${t.role}` : ''));
      if (t.rating) cap.append(document.createTextNode(` · ${'★'.repeat(t.rating)}`));
      if (t.link && /^https:\/\//.test(t.link)) { const a = document.createElement('a'); a.href = t.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = ' · View profile'; cap.append(a); }
      card.append(q, cap); grid.append(card);
    }
    for (const host of [root.querySelector('.links'), root.querySelector('#mobileNav')]) { // the menu link only appears when there are testimonials
      if (!host) continue; const a = document.createElement('a'); a.href = '#testimonials'; a.textContent = 'Testimonials'; host.insertBefore(a, host.querySelector('button') ?? null);
    }
    const footer = root.querySelector('footer'); (footer?.parentElement ?? root).insertBefore(sec, footer ?? null);
  } catch { /* no testimonials: the page is complete without them */ }
}

export default function CaPublic({ onGoogleSignIn, onDevSignIn, notice }: { onGoogleSignIn: () => void; onDevSignIn: (email: string) => Promise<void>; notice?: string }) {
  const [page, setPage] = useState((location.hash === '#signin' ? 'signin' : 'website') as 'website' | 'signin');
  const ref = useRef(null as HTMLDivElement | null);

  useEffect(() => {
    const onHash = () => setPage(location.hash === '#signin' ? 'signin' : 'website');
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const root = ref.current!.shadowRoot ?? ref.current!.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${PAGES[page].css}</style>${PAGES[page].body}`;
    window.scrollTo(0, 0);
    if (page === 'website') void addTestimonials(root);
    const go = (p: string) => { location.hash = p; };
    const status = root.querySelector('#status') as HTMLElement | null;
    const say = (t: string) => { if (status) { status.textContent = t; status.classList.toggle('hidden', !t); } };
    if (notice) say(notice);
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      const a = t.closest('a[href="#website"]');
      if (a) { e.preventDefault(); go('website'); return; }
      const section = t.closest('a[href^="#"]:not([data-dialog])')?.getAttribute('href'); // the browser cannot jump to an id inside a shadow root
      if (section && section.length > 1) { e.preventDefault(); root.querySelector('#mobileNav')?.classList.remove('open'); root.querySelector(section)?.scrollIntoView({ behavior: 'smooth' }); return; }
      const demo = t.closest('[data-demo]') as HTMLButtonElement | null;
      if (demo) { e.preventDefault(); demo.disabled = true; demo.textContent = 'Opening the demo…'; onDevSignIn('').catch(() => { demo.disabled = false; demo.textContent = 'Demo unavailable, try again'; }); return; }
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
    root.addEventListener('click', onClick as EventListener);
    form?.addEventListener('submit', onSubmit);
    const year = root.querySelector('#year'); if (year) year.textContent = String(new Date().getFullYear());
    return () => { root.removeEventListener('click', onClick as EventListener); form?.removeEventListener('submit', onSubmit); };
  }, [page, notice]);

  return <div ref={ref} data-page={page} />;
}
