import type { TextSelection } from "./epubAdapter";

export type TextAnnotation = {
    id: string;
    locatorType: string;
    locatorValue: string;
    color: string;
};

type TextOffset = {
    start: number;
    end: number;
};

function selectionOffsets(root: HTMLElement, range: Range): TextOffset {
    const startRange = root.ownerDocument.createRange();
    startRange.selectNodeContents(root);
    startRange.setEnd(range.startContainer, range.startOffset);

    const endRange = root.ownerDocument.createRange();
    endRange.selectNodeContents(root);
    endRange.setEnd(range.endContainer, range.endOffset);

    return { start: startRange.toString().length, end: endRange.toString().length };
}

function rangeFromOffsets(root: HTMLElement, start: number, end: number): Range | null {
    const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode as Text);

    let total = 0;
    let startNode: Text | undefined;
    let startOffset = 0;
    let endNode: Text | undefined;
    let endOffset = 0;

    for (const node of textNodes) {
        const next = total + node.data.length;
        if (!startNode && start >= total && start <= next) {
            startNode = node;
            startOffset = start - total;
        }
        if (end >= total && end <= next) {
            endNode = node;
            endOffset = end - total;
            break;
        }
        total = next;
    }

    if (!startNode || !endNode) return null;
    const range = root.ownerDocument.createRange();
    range.setStart(startNode, startOffset);
    range.setEnd(endNode, endOffset);
    return range;
}

function parseLocator(value: string): TextOffset | null {
    try {
        const parsed = JSON.parse(value) as TextOffset;
        if (
            Number.isInteger(parsed.start) &&
            Number.isInteger(parsed.end) &&
            parsed.start >= 0 &&
            parsed.end > parsed.start
        ) {
            return parsed;
        }
    } catch {
        return null;
    }
    return null;
}

export function attachTextReader(
    root: HTMLElement,
    annotations: TextAnnotation[],
    onSelection: (selection: TextSelection) => void,
): () => void {
    const restored = annotations
        .filter(annotation => annotation.locatorType === "text_range")
        .map(annotation => ({ annotation, offset: parseLocator(annotation.locatorValue) }))
        .filter((item): item is { annotation: TextAnnotation; offset: TextOffset } => item.offset !== null)
        .sort((left, right) => right.offset.start - left.offset.start);

    for (const { annotation, offset } of restored) {
        const range = rangeFromOffsets(root, offset.start, offset.end);
        if (!range) continue;
        const mark = root.ownerDocument.createElement("mark");
        mark.className = "saved-highlight";
        mark.dataset.annotationId = annotation.id;
        mark.style.setProperty("--highlight-color", annotation.color === "yellow" ? "#f2d879" : annotation.color);
        try {
            mark.append(range.extractContents());
            range.insertNode(mark);
        } catch {
            continue;
        }
    }

    const handleSelection = () => {
        const selection = root.ownerDocument.getSelection();
        if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;
        const range = selection.getRangeAt(0);
        if (!root.contains(range.commonAncestorContainer)) return;
        const highlightedText = selection.toString().trim();
        if (!highlightedText) return;
        const offsets = selectionOffsets(root, range);
        const text = root.textContent ?? "";
        const heading = range.startContainer.parentElement?.closest("h1, h2, h3")?.textContent?.trim();
        onSelection({
            locatorValue: JSON.stringify(offsets),
            highlightedText,
            contextBefore: text.slice(Math.max(0, offsets.start - 48), offsets.start),
            contextAfter: text.slice(offsets.end, offsets.end + 48),
            chapterLabel: heading || null,
        });
    };

    const scheduleSelection = () => requestAnimationFrame(handleSelection);
    root.ownerDocument.addEventListener("selectionchange", scheduleSelection);
    root.addEventListener("pointerup", scheduleSelection);
    root.addEventListener("keyup", scheduleSelection);
    return () => {
        root.ownerDocument.removeEventListener("selectionchange", scheduleSelection);
        root.removeEventListener("pointerup", scheduleSelection);
        root.removeEventListener("keyup", scheduleSelection);
    };
}

export function selectTextAnnotation(root: HTMLElement, annotationId: string): void {
    const mark = Array.from(root.querySelectorAll<HTMLElement>("mark.saved-highlight")).find(
        element => element.dataset.annotationId === annotationId,
    );
    if (!mark) return;
    mark.scrollIntoView({ block: "center", behavior: "smooth" });
    const range = root.ownerDocument.createRange();
    range.selectNodeContents(mark);
    const selection = root.ownerDocument.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
}
