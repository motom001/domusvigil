/**
 * The manual's Markdown as HTML. Headings get the anchors GitHub gives them, links between pages stay on the
 * site, links to anything else in the repository lead to GitHub.
 */
import { existsSync, statSync } from "node:fs";
import { join, posix } from "node:path";
import { Marked } from "marked";

export const GITHUB = "https://github.com/motom001/domusvigil";

export const escape = (text) =>
  String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const plain = (html) =>
  html
    .replace(/<[^>]*>/gu, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&");

const anchorOf = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "")
    .trim()
    .replace(/\s/gu, "-");

/**
 * `file` is the place of the source in the repository, `pageAt(path)` the address of the page made from a
 * file (or undefined), `image(path)` the address and size of a picture.
 */
export function render(source, { root, file, pageAt, image, codeLabel }) {
  const headings = [];
  let title = "";

  const target = (href) => {
    if (href.startsWith("#") || /^[a-z]+:/u.test(href)) return href;
    const [path, hash] = posix.join(posix.dirname(file), href).split("#");
    const after = hash ? `#${hash}` : "";
    const page = pageAt(path);
    if (page) return page + after;
    if (path.startsWith("..") || !existsSync(join(root, path)))
      throw new Error(`${file}: the link ${href} leads nowhere`);
    const kind = statSync(join(root, path)).isDirectory() ? "tree" : "blob";
    return `${GITHUB}/${kind}/main/${path}${after}`;
  };

  const marked = new Marked({
    gfm: true,
    renderer: {
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        const text = plain(inner);
        if (depth === 1) {
          title = text;
          return "";
        }
        const id = anchorOf(text);
        if (headings.some((h) => h.id === id)) throw new Error(`${file}: "${text}" stands twice`);
        headings.push({ id, text, depth });
        return `<h${depth} id="${escape(id)}">${inner}</h${depth}>\n`;
      },
      link({ href, tokens }) {
        return `<a href="${escape(target(href))}">${this.parser.parseInline(tokens)}</a>`;
      },
      image({ href, text }) {
        const { src, width, height } = image(posix.join(posix.dirname(file), href));
        const shape = height > width ? "phone" : "wide";
        return `<img class="shot shot--${shape}" src="${escape(src)}" alt="${escape(text)}" width="${width}" height="${height}">`;
      },
      code({ text }) {
        return `<pre tabindex="0" role="region" aria-label="${escape(codeLabel)}"><code>${escape(text)}</code></pre>\n`;
      },
      table({ header, rows }) {
        const row = (cells, tag) =>
          `<tr>${cells.map((c, i) => `<${tag}${tag === "td" ? ` data-label="${escape(plain(this.parser.parseInline(header[i].tokens)))}"` : ' scope="col"'}>${this.parser.parseInline(c.tokens)}</${tag}>`).join("")}</tr>`;
        return `<table><thead>${row(header, "th")}</thead><tbody>${rows.map((r) => row(r, "td")).join("")}</tbody></table>\n`;
      },
    },
  });

  // The switch between the languages on top is for GitHub; the site has its own in the header.
  const html = marked.parse(source.replace(/^.*(?:\*\*Deutsch\*\*|\*\*English\*\*).*$/mu, ""));
  return { title, html, headings };
}
