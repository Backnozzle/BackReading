# EPUB spike acceptance checklist

The spike is approved only when all checks pass in a Tauri Linux build.

## Reader behavior

- Open a small EPUB from the native file chooser and render its first reading section.
- Render nested table-of-contents items and navigate to each selected entry.
- Select text across inline markup and capture a CFI range, quote, chapter label, and nearby context.
- Persist an annotation, close and reopen the book, and confirm the exact text is highlighted again.
- Select an annotation card and confirm the reader navigates to and selects the stored range.
- Resize the window and change reading theme; confirm annotations remain aligned with their text.

## Hostile-content checks

Use a locally-created test EPUB containing an inline script that changes a visible sentinel, an external image, an external stylesheet, an external script, and an external hyperlink.

- The sentinel must remain unchanged after opening the book.
- No request to an external host may appear in WebKit inspector or a local test server log.
- A book frame must not invoke a Tauri command or access local files.
- Clicking the external hyperlink must not navigate away from the reader.
- Embedded local images, fonts, and stylesheets must still render when the EPUB requires them.

Markdown rendering must remove executable HTML and external `href`/`src` attributes before insertion into the document.

## Backup checks

- Create a backup while the app is open and verify it opens as a SQLite database with the expected rows.
- Close the app and confirm a final backup is created.
- Interrupt a test backup and verify a failed `.tmp` file is cleaned up and existing backups remain intact.
- Create more than five backups and verify rotation retains only the five newest database snapshots.
