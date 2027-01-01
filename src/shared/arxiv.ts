const NEW_ID = /^\d{4}\.\d{4,5}(v\d+)?$/;
const OLD_ID = /^[a-z-]+(\.[A-Z]{2})?\/\d{7}(v\d+)?$/;
const HOSTS = new Set(['arxiv.org', 'www.arxiv.org', 'export.arxiv.org']);

/** Returns a canonical arXiv ID, or null. Only the ID is ever used to build a fetch URL. */
export function parseArxivId(input: string): string | null {
  let text = input.trim().replace(/^arxiv:\s*/i, '');
  if (/^(www\.|export\.)?arxiv\.org\//i.test(text)) text = `https://${text}`;
  if (text.includes('://')) {
    let url: URL;
    try { url = new URL(text); } catch { return null; }
    if (!/^https?:$/.test(url.protocol) || !HOSTS.has(url.hostname) || url.port || url.username) return null;
    const match = url.pathname.match(/^\/(?:abs|pdf|html)\/(.+?)(?:\.pdf)?\/?$/);
    if (!match) return null;
    text = match[1];
  }
  return NEW_ID.test(text) || OLD_ID.test(text) ? text : null;
}

export const arxivPdfUrl = (id: string) => `https://arxiv.org/pdf/${id}`;
export const arxivAbsUrl = (id: string) => `https://arxiv.org/abs/${id}`;
