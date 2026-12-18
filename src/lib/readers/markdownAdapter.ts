import DOMPurify from "dompurify";
import { marked } from "marked";

type BinaryContent = Uint8Array | number[];

const toBytes = (bytes: BinaryContent) => (bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));

export async function renderMarkdown(bytes: BinaryContent): Promise<string> {
    const source = new TextDecoder().decode(toBytes(bytes));
    const html = await marked.parse(source, { gfm: true, breaks: false });
    const sanitized = DOMPurify.sanitize(html, {
        USE_PROFILES: { html: true },
        FORBID_TAGS: ["script", "style", "iframe", "object", "embed", "form"],
        FORBID_ATTR: ["style", "srcset"],
    });
    const document = new DOMParser().parseFromString(sanitized, "text/html");
    for (const element of document.querySelectorAll("[href], [src]")) {
        for (const attribute of ["href", "src"]) {
            const value = element.getAttribute(attribute);
            if (value && /^(?:https?:|mailto:|javascript:|data:|\/\/)/i.test(value.trim())) {
                element.removeAttribute(attribute);
            }
        }
    }
    return document.body.innerHTML;
}

export function renderPlainText(bytes: BinaryContent): string {
    const source = new TextDecoder().decode(toBytes(bytes));
    return `<pre>${source.replace(/[&<>"']/g, character => {
        const entities: Record<string, string> = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
        };
        return entities[character];
    })}</pre>`;
}
