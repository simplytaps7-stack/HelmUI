// Remote photos can be blocked, offline or deleted. A failed image is swapped once for a calm local picture
// instead of showing the browser's broken-image text. Map tiles are left alone.
export function installImageFallback() {
  window.addEventListener('error', (e) => {
    const img = e.target as HTMLImageElement;
    if (img?.tagName !== 'IMG' || img.dataset.fallback || /^(data|blob):/.test(img.src) || img.closest('#area-map')) return;
    img.dataset.fallback = '1';
    img.src = `${import.meta.env.BASE_URL}helm-calm.svg`;
  }, true);
}
