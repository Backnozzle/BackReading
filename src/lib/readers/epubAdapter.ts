import { Overlayer } from "foliate-js/overlayer.js";
import "foliate-js/view.js";

export type ReaderAnnotation = {
    id: string;
    locatorValue: string;
    color: string;
};

export type TextSelection = {
    locatorValue: string;
    highlightedText: string;
    contextBefore: string;
    contextAfter: string;
    chapterLabel: string | null;
};

export type ReaderProgress = {
    locatorValue: string;
    progressPercent: number;
    chapterLabel: string | null;
};

export type EpubCallbacks = {
    annotations: ReaderAnnotation[];
    pageMode: () => "single" | "double";
    onSelection: (selection: TextSelection) => void;
    onProgress: (progress: ReaderProgress) => void;
    onMetadata: (title: string, author: string | null) => void;
    onCover: (cover: Blob) => void;
    isMousePan: () => boolean;
};

const plainText = (value: unknown): string | null => {
    if (typeof value === "string") return value;
    if (Array.isArray(value)) return value.map(plainText).filter(Boolean).join(", ");
    if (value && typeof value === "object") {
        const values = Object.values(value as Record<string, unknown>);
        return values.map(plainText).filter(Boolean).join(", ");
    }
    return null;
};

const lineHeightOf = (el: Element | null): number => {
    if (!el) return 0;
    const style = el.ownerDocument.defaultView?.getComputedStyle(el);
    if (!style) return 0;
    const lineHeight = Number.parseFloat(style.lineHeight);
    if (Number.isFinite(lineHeight)) return lineHeight;
    // line-height: "normal" → aproximación razonable del navegador
    return Number.parseFloat(style.fontSize) * 1.2;
};

// Altura de línea máxima de los nodos de texto que toca el rango
const maxLineHeightInRange = (range: Range): number => {
    const root = range.commonAncestorContainer;
    const doc = root.ownerDocument ?? (root as Document);
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let max = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (range.intersectsNode(node)) {
            max = Math.max(max, lineHeightOf(node.parentElement));
        }
    }
    // Si el rango está dentro de un solo nodo de texto, walker no lo recorre
    if (max === 0) {
        max = lineHeightOf(range.startContainer.parentElement ?? (range.startContainer as Element));
    }
    return max;
};

const drawExpandedHighlight =
    (range: Range): typeof Overlayer.highlight =>
    (rects, options) => {
        const target = maxLineHeightInRange(range);
        const expandedRects = rects.map(rect => {
            const height = Math.max(rect.height, target);
            const top = rect.top + rect.height / 2 - height / 2;
            return new DOMRect(rect.left, top, rect.width, height);
        });
        return Overlayer.highlight(expandedRects, options);
    };

export async function openEpub(view: FoliateReaderElement, file: File, callbacks: EpubCallbacks): Promise<() => void> {
    const onDraw = (event: Event) => {
        const detail = (
            event as CustomEvent<{
                draw: (renderer: typeof Overlayer.highlight, options: { color: string }) => void;
                annotation: { color?: string };
                range: Range;
            }>
        ).detail;
        detail.draw(drawExpandedHighlight(detail.range), {
            color: detail.annotation.color === "yellow" ? "#f2d879" : (detail.annotation.color ?? "#f2d879"),
        });
    };

    const onExternalLink = (event: Event) => event.preventDefault();

    const listeningDocuments = new Set<Document>();
    const selectionListeners = new Map<Document, () => void>();
    const responsiveImageUrls: string[] = [];
    let isClosed = false;

    const restoreResponsiveImages = (doc: Document, index: number) => {
        const sectionHref = view.book.sections[index]?.id;
        if (!sectionHref) return;
        for (const image of doc.querySelectorAll<HTMLImageElement>("img[srcset]")) {
            const candidate = image
                .getAttribute("srcset")
                ?.split(",")
                .map(value => value.trim().split(/\s+/)[0])
                .filter(Boolean)
                .at(-1);
            if (!candidate || /^(?:[a-z][a-z\d+.-]*:|\/\/|data:)/i.test(candidate)) continue;
            let href: string;
            try {
                const resolved = new URL(candidate, `https://local.invalid/${sectionHref}`);
                if (resolved.origin !== "https://local.invalid") continue;
                href = decodeURI(resolved.pathname.slice(1));
            } catch {
                continue;
            }
            void view.book
                .loadBlob(href)
                .then(blob => {
                    if (isClosed) return;
                    const url = URL.createObjectURL(blob);
                    responsiveImageUrls.push(url);
                    image.src = url;
                })
                .catch(() => undefined);
        }
    };

    const navigateByKey = (event: KeyboardEvent) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const target = event.target;
        if (
            target instanceof HTMLElement &&
            (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(target.tagName))
        )
            return;

        const step = Math.max(240, Math.round(window.innerHeight * 0.78));
        let action: Promise<void> | undefined;
        if (event.key === "ArrowRight" || event.key === "ArrowDown" || event.key === "PageDown" || event.key === " ") {
            action = view.renderer.next(event.key.startsWith("Arrow") ? step * 0.38 : undefined);
        } else if (event.key === "ArrowLeft" || event.key === "ArrowUp" || event.key === "PageUp") {
            action = view.renderer.prev(event.key.startsWith("Arrow") ? step * 0.38 : undefined);
        } else if (event.key === "Home") {
            action = view.renderer.firstSection();
        } else if (event.key === "End") {
            action = view.renderer.lastSection();
        }
        if (action) {
            event.preventDefault();
            void action;
        }
    };

    const onLoad = (event: Event) => {
        const { doc, index } = (event as CustomEvent<FoliateContent>).detail;
        listeningDocuments.add(doc);
        restoreResponsiveImages(doc, index);
        const imageStyles = doc.createElement("style");
        imageStyles.textContent = "img { max-width: 100%; height: auto; }";
        doc.head.append(imageStyles);
        doc.addEventListener("keydown", navigateByKey);
        let dragStart: number | null = null;
        doc.addEventListener("pointerdown", pointerEvent => {
            if (!callbacks.isMousePan() || pointerEvent.button !== 0) return;
            dragStart = pointerEvent.clientY;
            pointerEvent.preventDefault();
            (pointerEvent.target as HTMLElement).setPointerCapture?.(pointerEvent.pointerId);
        });
        doc.addEventListener("pointerup", pointerEvent => {
            if (dragStart === null) return;
            const distance = pointerEvent.clientY - dragStart;
            dragStart = null;
            if (Math.abs(distance) < 28) return;
            const amount = Math.max(240, Math.round(Math.abs(distance) * 1.8));
            void (distance < 0 ? view.renderer.next(amount) : view.renderer.prev(amount));
        });
        doc.documentElement.style.cursor = callbacks.isMousePan() ? "grab" : "text";
        const readSelection = () => {
            if (callbacks.isMousePan()) return;
            const selection = doc.defaultView?.getSelection();
            if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;
            const range = selection.getRangeAt(0);
            const highlightedText = selection.toString().trim();
            if (!highlightedText) return;
            try {
                const startText = range.startContainer.textContent ?? "";
                const endText = range.endContainer.textContent ?? "";
                const contextBefore = startText.slice(Math.max(0, range.startOffset - 48), range.startOffset);
                const contextAfter = endText.slice(range.endOffset, range.endOffset + 48);
                const progress = view.getProgressOf(index, range);
                callbacks.onSelection({
                    locatorValue: view.getCFI(index, range),
                    highlightedText,
                    contextBefore,
                    contextAfter,
                    chapterLabel: progress.tocItem?.label ?? null,
                });
            } catch {
                return;
            }
        };
        const scheduleSelection = () => requestAnimationFrame(readSelection);
        doc.addEventListener("selectionchange", scheduleSelection);
        doc.addEventListener("pointerup", scheduleSelection);
        doc.addEventListener("keyup", scheduleSelection);
        selectionListeners.set(doc, () => {
            doc.removeEventListener("selectionchange", scheduleSelection);
            doc.removeEventListener("pointerup", scheduleSelection);
            doc.removeEventListener("keyup", scheduleSelection);
        });

        for (const annotation of callbacks.annotations) {
            try {
                if (view.resolveCFI(annotation.locatorValue).index === index) {
                    void view.addAnnotation({ value: annotation.locatorValue, ...annotation });
                }
            } catch {
                continue;
            }
        }
    };

    const onRelocate = (event: Event) => {
        const location = (event as CustomEvent<FoliateLocation>).detail;
        if (!location.cfi) return;
        callbacks.onProgress({
            locatorValue: location.cfi,
            progressPercent: Math.round((location.progression ?? location.fraction ?? 0) * 100),
            chapterLabel: location.tocItem?.label ?? null,
        });
    };

    view.addEventListener("draw-annotation", onDraw);
    view.addEventListener("external-link", onExternalLink);
    view.addEventListener("load", onLoad);
    view.addEventListener("relocate", onRelocate);
    document.addEventListener("keydown", navigateByKey);

    try {
        await view.open(file);
        view.renderer.setAttribute("flow", "paginated");
        view.renderer.setAttribute("max-column-count", callbacks.pageMode() === "double" ? "2" : "1");
        view.renderer.setAttribute("max-inline-size", callbacks.pageMode() === "double" ? "540px" : "760px");
    } catch (error) {
        isClosed = true;
        for (const url of responsiveImageUrls) URL.revokeObjectURL(url);
        document.removeEventListener("keydown", navigateByKey);
        view.removeEventListener("draw-annotation", onDraw);
        view.removeEventListener("external-link", onExternalLink);
        view.removeEventListener("load", onLoad);
        view.removeEventListener("relocate", onRelocate);
        throw error;
    }

    callbacks.onMetadata(
        plainText(view.book.metadata?.title) ?? file.name.replace(/\.epub$/i, ""),
        plainText(view.book.metadata?.creator ?? view.book.metadata?.author),
    );
    const cover = await view.book.getCover?.();
    if (cover) callbacks.onCover(cover);

    return () => {
        isClosed = true;
        document.removeEventListener("keydown", navigateByKey);
        for (const url of responsiveImageUrls) URL.revokeObjectURL(url);
        for (const doc of listeningDocuments) doc.removeEventListener("keydown", navigateByKey);
        for (const removeListeners of selectionListeners.values()) removeListeners();
        view.removeEventListener("draw-annotation", onDraw);
        view.removeEventListener("external-link", onExternalLink);
        view.removeEventListener("load", onLoad);
        view.removeEventListener("relocate", onRelocate);
        view.close();
    };
}
