declare module "foliate-js/view.js";

declare module "foliate-js/epubcfi.js" {
    export function fromRange(range: Range): string;
    export function joinIndir(...parts: string[]): string;
    export function parse(value: string): unknown;
    export function toRange(document: Document, parts: unknown): Range;
}

declare module "foliate-js/overlayer.js" {
    export class Overlayer {
        static highlight(rects: DOMRect[], options?: { color?: string }): SVGElement;
    }
}

type FoliateTocItem = {
    label: string;
    href: string;
    subitems?: FoliateTocItem[];
};

type FoliateAnnotation = {
    id: string;
    locatorValue: string;
    color: string;
};

type FoliateContent = {
    doc: Document;
    index: number;
};

type FoliateLocation = {
    cfi?: string;
    progression?: number;
    fraction?: number;
    tocItem?: { label?: string };
};

type FoliateReaderElement = HTMLElement & {
    book: {
        metadata?: { title?: unknown; creator?: unknown; author?: unknown };
        toc?: FoliateTocItem[];
        sections: Array<{ cfi?: string; id: string }>;
        getCover?: () => Promise<Blob | null>;
        loadBlob: (href: string) => Promise<Blob>;
    };
    renderer: {
        getContents(): FoliateContent[];
        setAttribute(name: string, value: string): void;
        next(distance?: number): Promise<void>;
        prev(distance?: number): Promise<void>;
        firstSection(): Promise<void>;
        lastSection(): Promise<void>;
    };
    open(book: Blob | File | string): Promise<void>;
    close(): void;
    getCFI(index: number, range?: Range): string;
    getProgressOf(index: number, range?: Range): { tocItem?: { label?: string } };
    resolveCFI(value: string): { index: number; anchor: (document: Document) => Range };
    goTo(target: string): Promise<unknown>;
    select(target: string): Promise<void>;
    addAnnotation(annotation: { value: string; color?: string }): Promise<unknown>;
    deleteAnnotation(annotation: { value: string }): Promise<unknown>;
};

declare global {
    interface HTMLElementTagNameMap {
        "foliate-view": FoliateReaderElement;
    }
}
