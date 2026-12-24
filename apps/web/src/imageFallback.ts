// Remote photos (Unsplash, image URLs users type) can be blocked, offline or deleted. A failed image is swapped once
// for a local illustration (public/re/*.svg) instead of showing the browser's broken-image text. Map tiles and
// app-served images (live computer/browser screenshots, uploaded files) are left alone.
const BASE = `${import.meta.env.BASE_URL}re/`;
const EXTERIOR = ['home-exterior', 'villa-dusk', 'villa-sage'];
export function fallbackFor(src: string, alt: string): string {
  const a = alt.toLowerCase();
  if (/interior|living|room|lightwell/.test(a)) return `${BASE}interior.svg`;
  if (/tower|office|building|commercial|mixed-use|portfolio/.test(a)) return `${BASE}tower.svg`;
  let h = 0; for (const c of src) h = (h * 31 + c.charCodeAt(0)) >>> 0; // same photo -> same picture, different photos vary
  return `${BASE}${[...EXTERIOR, 'interior-warm'][h % 4]}.svg`;
}
export function installImageFallback() {
  window.addEventListener('error', (e) => {
    const img = e.target as HTMLImageElement;
    if (img?.tagName !== 'IMG' || img.dataset.fallback || /^(data|blob):/.test(img.src) || img.src.includes('/v1/') || img.closest('#area-map')) return;
    img.dataset.fallback = '1';
    img.src = fallbackFor(img.currentSrc || img.src, img.alt || '');
  }, true);
}
