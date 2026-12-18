# Svelte + TS + Vite

This template should help get you started developing with Svelte and TypeScript in Vite.

## Recommended IDE Setup

[VS Code](https://code.visualstudio.com/) + [Svelte](https://marketplace.visualstudio.com/items?itemName=svelte.svelte-vscode).

## Need an official Svelte framework?

Check out [SvelteKit](https://github.com/sveltejs/kit#readme), which is also powered by Vite. Deploy anywhere with its serverless-first approach and adapt to various platforms, with out of the box support for TypeScript, SCSS, and Less, and easily-added support for mdsvex, GraphQL, PostCSS, Tailwind CSS, and more.

## Technical considerations

**Why use this over SvelteKit?**

This template contains as little as possible to get started with Vite + TypeScript + Svelte, while taking into account the developer experience with regards to HMR and intellisense. It demonstrates capabilities on par with the other `create-vite` templates and is a good starting point for beginners dipping their toes into a Vite + Svelte project.

Should you later need the extended capabilities and extensibility provided by SvelteKit, the template has been structured similarly to SvelteKit so that it is easy to migrate.

**Why `global.d.ts` instead of `compilerOptions.types` inside `jsconfig.json` or `tsconfig.json`?**

Setting `compilerOptions.types` shuts out all other types not explicitly listed in the configuration. Using triple-slash references keeps the default TypeScript setting of accepting type information from the entire workspace, while also adding `svelte` and `vite/client` type information.

**Why include `.vscode/extensions.json`?**

Other templates indirectly recommend extensions via the README, but this file allows VS Code to prompt the user to install the recommended extension upon opening the project.

**Why enable `allowJs` in the TS template?**

While `allowJs: false` would indeed prevent the use of `.js` files in the project, it does not prevent the use of JavaScript syntax in `.svelte` files. In addition, it would force `checkJs: false`, bringing the worst of both worlds: not being able to guarantee the entire codebase is TypeScript, and also having worse typechecking for the existing JavaScript. In addition, there are valid use cases in which a mixed codebase may be relevant.

**Why is HMR not preserving my local component state?**

HMR state preservation comes with a number of gotchas! It has been disabled by default in both `svelte-hmr` and `@sveltejs/vite-plugin-svelte` due to its often surprising behavior. You can read the details [here](https://github.com/rixo/svelte-hmr#svelte-hmr).

If you have state that's important to retain within a component, consider creating an external store which would not be replaced by HMR.

```ts
// store.ts
// An extremely simple external store
import { writable } from "svelte/store";
export default writable(0);
```

# BackReading

BackReading is a local-first Linux desktop reader for EPUB, Markdown, and plain-text books. The first implementation focuses on a private bookshelf, a distraction-free reading view, and notes anchored to EPUB CFI ranges.

## Stack

- Tauri v2 with Rust and `rusqlite`; Rust exclusively manages the database and book file access.
- Svelte 5, TypeScript, Vite, and Tailwind CSS.
- `foliate-js` for EPUB rendering and CFI navigation.
- `marked` with DOMPurify for sanitized Markdown rendering.

## Requirements

- Node.js and npm.
- Rust stable and Cargo.
- Linux WebKitGTK 4.1 development libraries and the Tauri Linux build prerequisites.

## Development

Install the JavaScript dependencies with `npm install`. Start the desktop app in development mode with `npm run tauri dev`. Run frontend diagnostics with `npm run check` and compile the frontend with `npm run build`. Run Rust tests from `src-tauri` with `cargo test`.

## Current functionality

- Import EPUB, Markdown, and TXT files by copying them into the app library or linking the original path.
- Detect missing linked files and show reading progress in the bookshelf.
- Render EPUB with a table of contents, selection capture, CFI range highlights, and restored annotations.
- Save notes locally, navigate back to their quoted passages, and export a book's notes as Markdown.
- Create rotating SQLite backups using `VACUUM INTO`, a temporary file, `fsync`, and atomic rename.
- Apply a restrictive Content Security Policy and block external EPUB links.

The EPUB spike is still being validated against real books and hostile-content fixtures. `foliate-js` is not a stable API; its version is pinned in the lockfile and should be upgraded deliberately after regression testing.

## Data location

Application data is stored in Tauri's platform-specific app data directory. Imported copies are stored under its `books` directory; database backups are stored under `backups`.

## Linux packages

Tauri is configured to create `.deb` and `.AppImage` bundles. GitHub Actions checks the frontend and Rust backend and builds the Linux bundles for tagged releases.
