export function isKahootImage(url) {
  if (typeof url !== 'string' || url.length > 4000) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password && !parsed.port &&
      ['media.kahoot.it', 'images-cdn.kahoot.it'].includes(parsed.hostname);
  } catch { return false; }
}

export function lensSearchUrl(imageUrl) {
  if (!isKahootImage(imageUrl)) throw new Error('image-unavailable');
  const url = new URL('https://lens.google.com/uploadbyurl');
  url.searchParams.set('url', imageUrl);
  url.searchParams.set('hl', 'vi');
  return url.href;
}

export function isGoogleSearchPage(url) {
  return (url.origin === 'https://www.google.com' && url.pathname === '/search') ||
    (url.origin === 'https://lens.google.com' && ['/uploadbyurl', '/search'].includes(url.pathname));
}

export function lensPromptUrl(resultUrl, query) {
  const url = new URL(resultUrl);
  if (url.origin !== 'https://www.google.com' || url.pathname !== '/search' || !url.searchParams.get('vsrid')) return null;
  url.searchParams.set('q', query);
  return url.href;
}

export function matchesLensPrompt(resultUrl, context, query) {
  const url = new URL(resultUrl);
  const normalize = value => value?.replace(/\s+/gu, ' ').trim();
  return url.origin === 'https://www.google.com' && url.pathname === '/search' &&
    url.searchParams.get('vsrid') === context && normalize(url.searchParams.get('q')) === normalize(query);
}
