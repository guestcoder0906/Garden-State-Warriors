import React from 'react';

interface SheetMarkdownProps {
  text?: string | null;
  className?: string;
  inline?: boolean;
  inheritColor?: boolean;
}

const ALLOWED_URL_PROTOCOLS = /^(https?:|mailto:|tel:|\/)/i;
const DANGEROUS_PROTOCOLS = /^(javascript:|data:|vbscript:)/i;

/**
 * Unwraps Google Sheets =HYPERLINK("url", "label") or markdown [label](url)
 * into a clean target URL string when a cell is used purely as a link/website field.
 */
export function extractUrlFromCellValue(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';

  const hyperlinkMatch = s.match(
    /^=\s*HYPERLINK\s*\(\s*["']([^"']+)["'](?:\s*[,;]\s*["']([^"']*)["'])?\s*\)$/i
  );
  if (hyperlinkMatch && hyperlinkMatch[1]) {
    return hyperlinkMatch[1].trim();
  }

  const mdLinkMatch = s.match(/^\[([^\]]*)\]\(<?([^>\s]+)>?\)$/);
  if (mdLinkMatch && mdLinkMatch[2]) {
    return mdLinkMatch[2].trim();
  }

  return s;
}

/**
 * Sanitizes and normalizes any link href extracted from Markdown or Google Sheets.
 * Only permits safe http(s), mailto, tel, or root-relative paths.
 */
export function sanitizeMarkdownHref(rawUrl: string): string {
  const trimmed = String(rawUrl || '')
    .trim()
    .replace(/^<(.+)>$/, '$1')
    .trim();
  if (!trimmed || DANGEROUS_PROTOCOLS.test(trimmed)) return '';

  if (/^www\./i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  if (/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(trimmed)) {
    return `mailto:${trimmed}`;
  }

  if (ALLOWED_URL_PROTOCOLS.test(trimmed)) {
    return trimmed;
  }

  // Bare domain like example.org/tickets
  if (/^([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?(\/[^\s]*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  return '';
}

/**
 * Strips Markdown formatting into clean plain text (useful for aria-labels/alt text).
 */
export function extractMarkdownPlainText(raw?: string | null): string {
  if (!raw) return '';
  return String(raw)
    .replace(
      /=\s*HYPERLINK\s*\(\s*["']([^"']+)["']\s*[,;]\s*["']([^"']*)["']\s*\)/gi,
      (_m, u, l) => (l || u || '').trim()
    )
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/^```[^\n]*\n?|```$/g, ''))
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*\*|___)(.*?)\1/g, '$2')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/\\([\\`*_{}[\]()#+\-.!~|])/g, '$1')
    .trim();
}

/**
 * Finds the matching closing `)` for a markdown `[label](url)` link,
 * supporting nested parentheses inside URLs (e.g., Wikipedia links).
 */
function findClosingLinkParen(src: string, openParenIdx: number): number {
  let depth = 0;
  for (let i = openParenIdx; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\\') {
      i++;
      continue;
    }
    if (ch === '(') {
      depth++;
    } else if (ch === ')') {
      depth--;
      if (depth === 0) return i;
    } else if (ch === '\n') {
      return -1;
    }
  }
  return -1;
}

/**
 * Finds the closing `]` for a markdown link `[label]`, allowing inline brackets/formatting.
 */
function findClosingBracket(src: string, openBracketIdx: number): number {
  let depth = 0;
  for (let i = openBracketIdx; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\\') {
      i++;
      continue;
    }
    if (ch === '[') {
      depth++;
    } else if (ch === ']') {
      depth--;
      if (depth === 0) return i;
    } else if (ch === '\n') {
      return -1;
    }
  }
  return -1;
}

function splitTrailingUrlPunctuation(rawUrl: string): { url: string; trailing: string } {
  let url = rawUrl;
  let trailing = '';

  while (url.length > 0) {
    const last = url[url.length - 1];
    if (/[.,!?;:'"]/.test(last)) {
      trailing = last + trailing;
      url = url.slice(0, -1);
    } else if (last === ')') {
      const opens = (url.match(/\(/g) || []).length;
      const closes = (url.match(/\)/g) || []).length;
      if (closes > opens) {
        trailing = last + trailing;
        url = url.slice(0, -1);
      } else {
        break;
      }
    } else {
      break;
    }
  }

  return { url, trailing };
}

interface InlineOptions {
  inheritColor?: boolean;
  insideLink?: boolean;
  keyPrefix: string;
}

/**
 * Safe recursive inline tokenizer supporting:
 * - Escapes (\*, \_, etc.)
 * - =HYPERLINK("url", "label")
 * - [label](url)
 * - Bare URLs (https://..., http://..., www....) and bare emails
 * - Inline code (`code`)
 * - Bold + Italic (***text***, ___text___)
 * - Bold (**text**, __text__)
 * - Italic (*text*, _text_)
 * - Strikethrough (~~text~~)
 */
function renderInlineTokens(text: string, opts: InlineOptions): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let i = 0;
  let plainBuf = '';
  let tokenIdx = 0;

  const flushPlain = () => {
    if (plainBuf) {
      nodes.push(plainBuf);
      plainBuf = '';
    }
  };

  const nextKey = () => `${opts.keyPrefix}-i${tokenIdx++}`;
  const boldClass = opts.inheritColor ? 'font-bold' : 'font-bold text-white';

  while (i < text.length) {
    const ch = text[i];

    // 1. Backslash escape
    if (ch === '\\' && i + 1 < text.length && /[\\`*_{}[\]()#+\-.!~|]/.test(text[i + 1])) {
      plainBuf += text[i + 1];
      i += 2;
      continue;
    }

    // 2. Inline code `...`
    if (ch === '`') {
      const closeIdx = text.indexOf('`', i + 1);
      if (closeIdx > i + 1 && !text.slice(i + 1, closeIdx).includes('\n')) {
        flushPlain();
        nodes.push(
          <code
            key={nextKey()}
            className="px-1.5 py-0.5 rounded bg-white/10 text-neutral-100 font-mono text-[0.9em]"
          >
            {text.slice(i + 1, closeIdx)}
          </code>
        );
        i = closeIdx + 1;
        continue;
      }
    }

    // 3. Raw =HYPERLINK("url", "label") formula if present inline
    if (ch === '=' && /^=\s*HYPERLINK\s*\(/i.test(text.slice(i))) {
      const hlMatch = text
        .slice(i)
        .match(/^=\s*HYPERLINK\s*\(\s*["']([^"']+)["'](?:\s*[,;]\s*["']([^"']*)["'])?\s*\)/i);
      if (hlMatch) {
        const href = sanitizeMarkdownHref(hlMatch[1]);
        const label = (hlMatch[2] || hlMatch[1]).trim();
        if (href && !opts.insideLink) {
          flushPlain();
          const isExternal = /^https?:/i.test(href);
          nodes.push(
            <a
              key={nextKey()}
              href={href}
              target={isExternal ? '_blank' : undefined}
              rel={isExternal ? 'noopener noreferrer' : undefined}
              onClick={(e) => e.stopPropagation()}
              className="text-[#F87171] hover:text-[#FECACA] underline underline-offset-2 font-semibold break-words [-webkit-text-fill-color:currentColor]"
            >
              {label}
            </a>
          );
          i += hlMatch[0].length;
          continue;
        }
      }
    }

    // 4. Markdown Link [label](url)
    if (ch === '[' && !opts.insideLink) {
      const closeBracket = findClosingBracket(text, i);
      if (closeBracket !== -1 && text[closeBracket + 1] === '(') {
        const closeParen = findClosingLinkParen(text, closeBracket + 1);
        if (closeParen !== -1) {
          const rawLabel = text.slice(i + 1, closeBracket);
          const rawTarget = text.slice(closeBracket + 2, closeParen).trim();
          // Strip optional markdown link title e.g. (https://example.com "Title")
          const targetOnly = rawTarget.replace(/\s+["'][^"']*["']\s*$/, '').trim();
          const href = sanitizeMarkdownHref(targetOnly);
          if (href) {
            flushPlain();
            const isExternal = /^https?:/i.test(href);
            nodes.push(
              <a
                key={nextKey()}
                href={href}
                target={isExternal ? '_blank' : undefined}
                rel={isExternal ? 'noopener noreferrer' : undefined}
                onClick={(e) => e.stopPropagation()}
                className="text-[#F87171] hover:text-[#FECACA] underline underline-offset-2 font-semibold break-words [-webkit-text-fill-color:currentColor]"
              >
                {renderInlineTokens(rawLabel, {
                  inheritColor: true,
                  insideLink: true,
                  keyPrefix: `${opts.keyPrefix}-lnk${tokenIdx}`,
                })}
              </a>
            );
            i = closeParen + 1;
            continue;
          }
        }
      }
    }

    // 5. Bare URL auto-link (https://..., http://..., www....)
    if (
      !opts.insideLink &&
      (i === 0 || /[\s([{"'>]/.test(text[i - 1])) &&
      /^(https?:\/\/|www\.)/i.test(text.slice(i))
    ) {
      const urlMatch = text.slice(i).match(/^(https?:\/\/[^\s<>]+|www\.[^\s<>]+)/i);
      if (urlMatch) {
        const { url, trailing } = splitTrailingUrlPunctuation(urlMatch[0]);
        const href = sanitizeMarkdownHref(url);
        if (href && url.length > 4) {
          flushPlain();
          nodes.push(
            <a
              key={nextKey()}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="text-[#F87171] hover:text-[#FECACA] underline underline-offset-2 font-semibold break-all [-webkit-text-fill-color:currentColor]"
            >
              {url}
            </a>
          );
          if (trailing) plainBuf += trailing;
          i += urlMatch[0].length;
          continue;
        }
      }
    }

    // 6. Bare email auto-link
    if (
      !opts.insideLink &&
      (i === 0 || /[\s([{"'>]/.test(text[i - 1])) &&
      /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(text.slice(i))
    ) {
      const emailMatch = text
        .slice(i)
        .match(/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
      if (emailMatch) {
        flushPlain();
        nodes.push(
          <a
            key={nextKey()}
            href={`mailto:${emailMatch[0]}`}
            onClick={(e) => e.stopPropagation()}
            className="text-[#F87171] hover:text-[#FECACA] underline underline-offset-2 font-semibold break-all [-webkit-text-fill-color:currentColor]"
          >
            {emailMatch[0]}
          </a>
        );
        i += emailMatch[0].length;
        continue;
      }
    }

    // 7. Bold + Italic (***...*** or ___...___)
    if (text.startsWith('***', i) || text.startsWith('___', i)) {
      const delim = text.slice(i, i + 3);
      const closeIdx = text.indexOf(delim, i + 3);
      if (closeIdx > i + 3) {
        const inner = text.slice(i + 3, closeIdx);
        if (inner.trim() && !inner.startsWith(' ') && !inner.endsWith(' ')) {
          flushPlain();
          const k = nextKey();
          nodes.push(
            <strong key={k} className={`${boldClass} italic`}>
              {renderInlineTokens(inner, {
                inheritColor: opts.inheritColor,
                insideLink: opts.insideLink,
                keyPrefix: k,
              })}
            </strong>
          );
          i = closeIdx + 3;
          continue;
        }
      }
    }

    // 8. Bold (**...** or __...__)
    if (text.startsWith('**', i) || text.startsWith('__', i)) {
      const delim = text.slice(i, i + 2);
      const closeIdx = text.indexOf(delim, i + 2);
      if (closeIdx > i + 2) {
        const inner = text.slice(i + 2, closeIdx);
        if (inner.trim()) {
          flushPlain();
          const k = nextKey();
          nodes.push(
            <strong key={k} className={boldClass}>
              {renderInlineTokens(inner, {
                inheritColor: opts.inheritColor,
                insideLink: opts.insideLink,
                keyPrefix: k,
              })}
            </strong>
          );
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // 9. Strikethrough (~~...~~)
    if (text.startsWith('~~', i)) {
      const closeIdx = text.indexOf('~~', i + 2);
      if (closeIdx > i + 2) {
        const inner = text.slice(i + 2, closeIdx);
        if (inner.trim()) {
          flushPlain();
          const k = nextKey();
          nodes.push(
            <del key={k} className="line-through opacity-75">
              {renderInlineTokens(inner, {
                inheritColor: opts.inheritColor,
                insideLink: opts.insideLink,
                keyPrefix: k,
              })}
            </del>
          );
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // 10. Italic (*...* or _..._) — avoid splitting snake_case words like my_var
    if (ch === '*' || ch === '_') {
      const prevChar = i > 0 ? text[i - 1] : '';
      const nextChar = i + 1 < text.length ? text[i + 1] : '';
      const canOpen =
        nextChar !== '' &&
        nextChar !== ' ' &&
        nextChar !== '\n' &&
        nextChar !== ch &&
        !(ch === '_' && /[a-zA-Z0-9]/.test(prevChar));

      if (canOpen) {
        let searchFrom = i + 1;
        let closeIdx = -1;
        while (searchFrom < text.length) {
          const cand = text.indexOf(ch, searchFrom);
          if (cand === -1) break;
          if (text[cand - 1] === '\\') {
            searchFrom = cand + 1;
            continue;
          }
          // Skip ** or __ pairs while searching for single * / _
          if (text[cand + 1] === ch) {
            searchFrom = cand + 2;
            continue;
          }
          const afterClose = cand + 1 < text.length ? text[cand + 1] : '';
          if (
            text[cand - 1] !== ' ' &&
            !(ch === '_' && /[a-zA-Z0-9]/.test(afterClose))
          ) {
            closeIdx = cand;
            break;
          }
          searchFrom = cand + 1;
        }

        if (closeIdx > i + 1) {
          const inner = text.slice(i + 1, closeIdx);
          flushPlain();
          const k = nextKey();
          nodes.push(
            <em key={k} className="italic">
              {renderInlineTokens(inner, {
                inheritColor: opts.inheritColor,
                insideLink: opts.insideLink,
                keyPrefix: k,
              })}
            </em>
          );
          i = closeIdx + 1;
          continue;
        }
      }
    }

    plainBuf += ch;
    i++;
  }

  flushPlain();
  return nodes;
}

function renderLinesWithBreaks(
  lines: string[],
  inheritColor: boolean | undefined,
  keyPrefix: string
): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  lines.forEach((line, idx) => {
    if (idx > 0) out.push(<br key={`${keyPrefix}-br${idx}`} />);
    out.push(
      ...renderInlineTokens(line, {
        inheritColor,
        keyPrefix: `${keyPrefix}-l${idx}`,
      })
    );
  });
  return out;
}

function isBlockStart(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (/^```/.test(trimmed)) return true;
  if (/^#{1,6}\s+/.test(trimmed)) return true;
  if (/^>\s?/.test(trimmed)) return true;
  if (/^([-*_])\1{2,}$/.test(trimmed.replace(/\s+/g, ''))) return true;
  if (/^\s*([-*+•])\s+/.test(line)) return true;
  if (/^\s*\d+[.)]\s+/.test(line)) return true;
  return false;
}

function renderMarkdownBlocks(
  rawText: string,
  inheritColor?: boolean
): React.ReactNode[] {
  const normalized = rawText.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let bIdx = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // 1. Fenced code block ```...```
    if (/^```/.test(trimmed)) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push(
        <pre
          key={`blk-${bIdx++}`}
          className="p-3 rounded-lg bg-black/60 border border-white/10 text-neutral-200 font-mono text-xs overflow-x-auto"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // 2. Horizontal rule (---, ***, ___)
    if (/^([-*_])\1{2,}$/.test(trimmed.replace(/\s+/g, ''))) {
      blocks.push(<hr key={`blk-${bIdx++}`} className="border-white/15 my-2" />);
      i++;
      continue;
    }

    // 3. Headings (# .. ######)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = headingMatch[2].trim();
      const k = `blk-${bIdx++}`;
      const sizeClass =
        level === 1
          ? 'text-lg sm:text-xl font-extrabold font-display uppercase tracking-wide text-white'
          : level === 2
          ? 'text-base sm:text-lg font-bold font-display uppercase tracking-wide text-white'
          : 'text-sm font-bold text-white uppercase tracking-wide';
      blocks.push(
        <div key={k} className={sizeClass}>
          {renderInlineTokens(content, { inheritColor: true, keyPrefix: k })}
        </div>
      );
      i++;
      continue;
    }

    // 4. Blockquote (> ...)
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const k = `blk-${bIdx++}`;
      blocks.push(
        <blockquote
          key={k}
          className="pl-3 border-l-2 border-[#DC2626]/70 text-neutral-300 italic space-y-1"
        >
          {renderLinesWithBreaks(quoteLines, inheritColor, k)}
        </blockquote>
      );
      continue;
    }

    // 5. Unordered list (-, *, +, •)
    if (/^\s*([-*+•])\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*+•])\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*([-*+•])\s+/, ''));
        i++;
      }
      const listKey = `blk-${bIdx++}`;
      blocks.push(
        <ul key={listKey} className="list-disc pl-5 space-y-1 text-left">
          {items.map((item, idx) => (
            <li key={`${listKey}-li${idx}`}>
              {renderInlineTokens(item, {
                inheritColor,
                keyPrefix: `${listKey}-li${idx}`,
              })}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // 6. Ordered list (1. , 2. , ...)
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ''));
        i++;
      }
      const listKey = `blk-${bIdx++}`;
      blocks.push(
        <ol key={listKey} className="list-decimal pl-5 space-y-1 text-left">
          {items.map((item, idx) => (
            <li key={`${listKey}-li${idx}`}>
              {renderInlineTokens(item, {
                inheritColor,
                keyPrefix: `${listKey}-li${idx}`,
              })}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // 7. Standard paragraph (supports single line breaks cleanly)
    const paraLines: string[] = [line];
    i++;
    while (i < lines.length && !isBlockStart(lines[i])) {
      paraLines.push(lines[i]);
      i++;
    }
    const k = `blk-${bIdx++}`;
    blocks.push(
      <p key={k}>{renderLinesWithBreaks(paraLines, inheritColor, k)}</p>
    );
  }

  return blocks;
}

/**
 * Renders full Markdown formatting and clickable hyperlinks from Google Sheets cells safely
 * without HTML injection. Supports bold, italic, bold-italic, strikethrough, inline code,
 * code blocks, headings, blockquotes, lists, horizontal rules, markdown links, =HYPERLINK(),
 * and auto-linked URLs/emails.
 */
export const SheetMarkdown: React.FC<SheetMarkdownProps> = ({
  text,
  className = '',
  inline = false,
  inheritColor = false,
}) => {
  if (!text) return null;
  const raw = String(text);
  if (!raw.trim()) return null;

  if (inline) {
    const lines = raw.replace(/\r\n/g, '\n').split('\n');
    return (
      <span className={className}>
        {renderLinesWithBreaks(lines, inheritColor, 'inl')}
      </span>
    );
  }

  const blocks = renderMarkdownBlocks(raw, inheritColor);
  if (blocks.length === 1 && React.isValidElement(blocks[0]) && blocks[0].type === 'p') {
    const children = (blocks[0].props as { children?: React.ReactNode }).children;
    return <span className={`block ${className}`}>{children}</span>;
  }

  return <div className={`space-y-2 ${className}`}>{blocks}</div>;
};
