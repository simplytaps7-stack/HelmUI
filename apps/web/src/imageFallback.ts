// Remote photos (Unsplash, image URLs users type) can be blocked, offline or deleted. A failed image is swapped once
// for a local illustration instead of showing the browser's broken-image text.
export function installImageFallback() {
  window.addEventListener('error', (e) => {
    const img = e.target as HTMLImageElement;
    if (img?.tagName !== 'IMG' || img.dataset.fallback || /^(data|blob):/.test(img.src)) return;
    img.dataset.fallback = '1';
    img.src = `${import.meta.env.BASE_URL}community.svg`;
  }, true);
}
