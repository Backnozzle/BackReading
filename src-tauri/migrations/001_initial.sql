BEGIN IMMEDIATE;

CREATE TABLE books (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    author TEXT,
    file_path TEXT NOT NULL,
    storage_mode TEXT NOT NULL DEFAULT 'copied' CHECK (storage_mode IN ('copied', 'linked')),
    is_missing INTEGER NOT NULL DEFAULT 0 CHECK (is_missing IN (0, 1)),
    cover_path TEXT,
format TEXT NOT NULL CHECK (format IN ('epub', 'md', 'txt', 'pdf')),
    locator_type TEXT NOT NULL DEFAULT 'cfi_point',
    locator_version INTEGER NOT NULL DEFAULT 1,
    current_locator TEXT,
    progress_percent REAL NOT NULL DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100),
    last_read_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE annotations (
    id TEXT PRIMARY KEY NOT NULL,
    book_id TEXT NOT NULL,
    locator_type TEXT NOT NULL,
    locator_version INTEGER NOT NULL DEFAULT 1,
    locator_value TEXT NOT NULL,
    chapter_label TEXT,
    highlighted_text TEXT NOT NULL,
    context_before TEXT,
    context_after TEXT,
    note_markdown TEXT,
    color TEXT NOT NULL DEFAULT 'yellow',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE TABLE settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
);

CREATE INDEX idx_annotations_book_id ON annotations(book_id);
CREATE INDEX idx_books_last_read ON books(last_read_at DESC);
PRAGMA user_version = 1;

COMMIT;
