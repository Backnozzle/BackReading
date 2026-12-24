<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { isTauri } from '@tauri-apps/api/core'
  import { open, save } from '@tauri-apps/plugin-dialog'
  import { getCurrentWindow } from '@tauri-apps/api/window'
  import { X } from '@lucide/svelte'
  import { api } from './lib/api/tauri'
  import { openPdf } from './lib/readers/pdfAdapter'
  import Topbar from './lib/components/layout/Topbar.svelte'
  import LibraryView from './lib/components/library/LibraryView.svelte'
  import ReaderView from './lib/components/reader/ReaderView.svelte'
  import { openEpub, type TextSelection } from './lib/readers/epubAdapter'
  import { renderMarkdown, renderPlainText } from './lib/readers/markdownAdapter'
  import { attachTextReader, selectTextAnnotation } from './lib/readers/textAdapter'
  import type { Annotation, Book, PageMode, ReaderTheme, TocItem } from './lib/types'

  let books = $state<Book[]>([])
  let coverUrls = $state<Record<string, string>>({})
  let activeBook = $state<Book | null>(null)
  let annotations = $state<Annotation[]>([])
  let toc = $state<TocItem[]>([])
  let tocExpanded = $state<Record<string, boolean>>({})
  let currentChapterLabel = $state('')
  let markdownHtml = $state('')
  let selectedText = $state<TextSelection | null>(null)
  let selectedBookIds = $state<string[]>([])
  let selectionMode = $state(false)
  let showDeleteDialog = $state(false)
  let copyOnImport = $state(true)
  let tocOpen = $state(true)
  let notesOpen = $state(true)
  let mousePan = $state(false)
  let pageMode = $state<PageMode>('single')
  let isFullscreen = $state(false)
  let highlightColor = $state('#f2d879')
  let theme = $state<ReaderTheme>('light')
  let loading = $state(false)
  let errorMessage = $state('')
  let feedbackKind = $state<'error' | 'success'>('error')
  let readerElement = $state<FoliateReaderElement | undefined>()
  let closeReader: (() => void) | undefined
  let progressTimer: ReturnType<typeof setTimeout> | undefined
  let pdfContainer = $state<HTMLDivElement | undefined>()
  let pdfController: {
    close: () => void
    goToPage: (page: number) => void
    setPageMode: (mode: PageMode) => void
    setTheme: (theme: ReaderTheme) => void
    refreshHighlights: () => void
  } | undefined

  onMount(() => {
    void refreshBooks()
    const savedPageMode = localStorage.getItem('reader-page-mode')
    if (savedPageMode === 'double' || savedPageMode === 'single') pageMode = savedPageMode
    let resizeListener: Promise<() => void> | undefined
    if (isTauri()) {
      const appWindow = getCurrentWindow()
      void appWindow.isFullscreen().then((value) => (isFullscreen = value)).catch(() => undefined)
      resizeListener = appWindow.onResized(() => {
        void appWindow.isFullscreen().then((value) => (isFullscreen = value)).catch(() => undefined)
      })
    }
    return () => {
      closeReader?.()
      void resizeListener?.then((unlisten) => unlisten()).catch(() => undefined)
      if (progressTimer) clearTimeout(progressTimer)
    }
  })

  async function refreshBooks() {
    try {
      books = await api.listBooks()
      selectedBookIds = selectedBookIds.filter((id) => books.some((book) => book.id === id))
      if (activeBook) {
        activeBook = books.find((book) => book.id === activeBook?.id) ?? activeBook
      }
      for (const book of books) {
        if (!book.coverPath || coverUrls[book.id]) continue
        try {
          const bytes = await api.readBookCover(book.id)
          const extension = book.coverPath.split('.').pop()?.toLowerCase()
          const mediaType = extension === 'jpg' ? 'image/jpeg' : `image/${extension ?? 'png'}`
          const buffer = new Uint8Array(bytes).buffer as ArrayBuffer
          coverUrls = { ...coverUrls, [book.id]: URL.createObjectURL(new Blob([buffer], { type: mediaType })) }
        } catch {
          continue
        }
      }
    } catch (error) {
      errorMessage = String(error)
    }
  }

  async function changeBookCover(book: Book) {
    try {
      const path = await open({
        multiple: false,
        filters: [{ name: 'Imágenes', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'] }],
      })
      if (typeof path !== 'string') return
      await api.saveCustomBookCover(book.id, path)
      const oldUrl = coverUrls[book.id]
      if (oldUrl) URL.revokeObjectURL(oldUrl)
      coverUrls = Object.fromEntries(Object.entries(coverUrls).filter(([id]) => id !== book.id))
      await refreshBooks()
      feedbackKind = 'success'
      errorMessage = 'Portada actualizada.'
    } catch (error) {
      feedbackKind = 'error'
      errorMessage = String(error)
    }
  }

  async function toggleFullscreen() {
    try {
      const appWindow = getCurrentWindow()
      const nextState = !(await appWindow.isFullscreen())
      await appWindow.setFullscreen(nextState)
      isFullscreen = nextState
    } catch (error) {
      errorMessage = String(error)
    }
  }

  function setPageMode(mode: PageMode) {
    pageMode = mode
    localStorage.setItem('reader-page-mode', mode)
    const renderer = readerElement?.renderer
    pdfController?.setPageMode(mode)
    if (!renderer) return
    renderer.setAttribute('flow', 'paginated')
    renderer.setAttribute('max-column-count', mode === 'double' ? '2' : '1')
    renderer.setAttribute('max-inline-size', mode === 'double' ? '540px' : '760px')
  }

  function scheduleProgress(bookId: string, locatorType: string, locatorValue: string, progressPercent: number) {
    if (progressTimer) clearTimeout(progressTimer)
    progressTimer = setTimeout(() => {
      void api.saveProgress(bookId, locatorType, locatorValue, progressPercent)
        .then(refreshBooks)
        .catch((error) => {
          errorMessage = String(error)
        })
    }, 500)
  }

  function attachTextDocument(book: Book): (() => void) | undefined {
    const textRoot = document.querySelector<HTMLElement>('.text-view')
    if (!textRoot) return undefined
    textRoot.tabIndex = 0
    textRoot.style.cursor = mousePan ? 'grab' : 'text'
    const detachSelection = attachTextReader(textRoot, annotations, (selection) => {
      selectedText = selection
    })
    if (book.currentLocator) {
      try {
        const locator = JSON.parse(book.currentLocator) as { offset?: number }
        if (typeof locator.offset === 'number' && Number.isFinite(locator.offset)) {
          textRoot.scrollTo({
            left: pageMode === 'double' ? Math.max(0, locator.offset) : 0,
            top: pageMode === 'single' ? Math.max(0, locator.offset) : 0,
          })
        }
      } catch {
        textRoot.scrollTop = 0
      }
    }
    const saveScroll = () => {
      const offset = pageMode === 'double' ? textRoot.scrollLeft : textRoot.scrollTop
      const maxScroll =
        pageMode === 'double'
          ? textRoot.scrollWidth - textRoot.clientWidth
          : textRoot.scrollHeight - textRoot.clientHeight
      const progress = maxScroll > 0 ? (offset / maxScroll) * 100 : 0
      scheduleProgress(book.id, 'scroll_offset', JSON.stringify({ offset }), progress)
    }
    const navigateByKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      const horizontal = pageMode === 'double'
      const step = Math.max(240, Math.round((horizontal ? textRoot.clientWidth : textRoot.clientHeight) * 0.78))
      const forwardKeys = horizontal ? ['ArrowRight', 'PageDown', ' '] : ['ArrowDown', 'ArrowRight', 'PageDown', ' ']
      const backwardKeys = horizontal ? ['ArrowLeft', 'PageUp'] : ['ArrowUp', 'ArrowLeft', 'PageUp']
      if (forwardKeys.includes(event.key)) {
        textRoot.scrollBy({
          left: horizontal ? (event.key.startsWith('Arrow') ? step * 0.38 : step) : 0,
          top: horizontal ? 0 : event.key.startsWith('Arrow') ? step * 0.38 : step,
          behavior: 'smooth',
        })
      } else if (backwardKeys.includes(event.key)) {
        textRoot.scrollBy({
          left: horizontal ? (event.key.startsWith('Arrow') ? -step * 0.38 : -step) : 0,
          top: horizontal ? 0 : event.key.startsWith('Arrow') ? -step * 0.38 : -step,
          behavior: 'smooth',
        })
      } else if (event.key === 'Home') {
        textRoot.scrollTo({ left: 0, top: 0, behavior: 'smooth' })
      } else if (event.key === 'End') {
        textRoot.scrollTo({ left: textRoot.scrollWidth, top: textRoot.scrollHeight, behavior: 'smooth' })
      } else {
        return
      }
      event.preventDefault()
    }
    let dragStart: { x: number; y: number } | null = null
    const onPointerDown = (event: PointerEvent) => {
      if (!mousePan || event.button !== 0) return
      dragStart = { x: event.clientX, y: event.clientY }
      event.preventDefault()
      textRoot.setPointerCapture(event.pointerId)
    }
    const onPointerUp = (event: PointerEvent) => {
      if (dragStart === null) return
      const horizontal = pageMode === 'double'
      const distance = horizontal ? event.clientX - dragStart.x : event.clientY - dragStart.y
      dragStart = null
      if (Math.abs(distance) >= 28) {
        textRoot.scrollBy({
          left: horizontal ? -distance * 1.8 : 0,
          top: horizontal ? 0 : -distance * 1.8,
          behavior: 'smooth',
        })
      }
    }
    textRoot.addEventListener('keydown', navigateByKey)
    textRoot.addEventListener('pointerdown', onPointerDown)
    textRoot.addEventListener('pointerup', onPointerUp)
    textRoot.addEventListener('scroll', saveScroll, { passive: true })
    textRoot.focus({ preventScroll: true })
    return () => {
      detachSelection()
      textRoot.removeEventListener('keydown', navigateByKey)
      textRoot.removeEventListener('pointerdown', onPointerDown)
      textRoot.removeEventListener('pointerup', onPointerUp)
      textRoot.removeEventListener('scroll', saveScroll)
    }
  }

  function returnToLibrary() {
    closeReader?.()
    closeReader = undefined
    activeBook = null
    selectedText = null
    void refreshBooks()
  }

  async function importBook() {
    errorMessage = ''
    const path = await open({
      multiple: false,
      filters: [{ name: 'Libros', extensions: ['epub', 'md', 'txt', 'pdf'] }],
    })
    if (typeof path !== 'string') return

    loading = true
    try {
      const book = await api.importBook(path, copyOnImport)
      books = [book, ...books]
      await openBook(book)
    } catch (error) {
      errorMessage = String(error)
    } finally {
      loading = false
    }
  }

  function toggleBookSelection(bookId: string) {
    selectedBookIds = selectedBookIds.includes(bookId)
      ? selectedBookIds.filter((id) => id !== bookId)
      : [...selectedBookIds, bookId]
  }

  function cancelBookSelection() {
    selectionMode = false
    selectedBookIds = []
    showDeleteDialog = false
  }

  async function deleteSelectedBooks() {
    try {
      const deleted = await api.deleteBooks(selectedBookIds)
      for (const id of selectedBookIds) {
        const coverUrl = coverUrls[id]
        if (coverUrl) URL.revokeObjectURL(coverUrl)
      }
      coverUrls = Object.fromEntries(Object.entries(coverUrls).filter(([id]) => !selectedBookIds.includes(id)))
      books = books.filter((book) => !selectedBookIds.includes(book.id))
      feedbackKind = 'success'
      errorMessage = `${deleted} ${deleted === 1 ? 'libro eliminado' : 'libros eliminados'}.`
      cancelBookSelection()
    } catch (error) {
      errorMessage = String(error)
    }
  }

  async function openBook(book: Book) {
    if (book.isMissing) {
      const path = await open({
        multiple: false,
        filters: [{ name: 'Formato del libro', extensions: [book.format] }],
      })
      if (typeof path !== 'string') return
      try {
        book = await api.relinkBook(book.id, path)
        books = books.map((item) => (item.id === book.id ? book : item))
      } catch (error) {
        errorMessage = String(error)
        return
      }
    }

    errorMessage = ''
    loading = true
    closeReader?.()
    closeReader = undefined
    activeBook = book
    selectedText = null
    toc = []
    tocExpanded = {}
    currentChapterLabel = ''
    mousePan = false
    markdownHtml = ''

    try {
      annotations = await api.listAnnotations(book.id)
      const bytes = await api.readBookBytes(book.id)

      if (book.format === 'epub') {
        await tick()
        if (!readerElement) throw new Error('No se pudo iniciar el lector EPUB')
        const file = new File([new Uint8Array(bytes).buffer as ArrayBuffer], `${book.title}.epub`, {
          type: 'application/epub+zip',
        })
        closeReader = await openEpub(readerElement, file, {
          annotations,
          pageMode: () => pageMode,
          onSelection: (selection) => {
            selectedText = selection
          },
          onProgress: (progress) => {
            if (progress.chapterLabel) currentChapterLabel = progress.chapterLabel
            scheduleProgress(book.id, 'cfi_point', progress.locatorValue, progress.progressPercent)
          },
          onMetadata: (title, author) => {
            void api.updateBookMetadata(book.id, title, author)
              .then(refreshBooks)
              .catch((error) => {
                errorMessage = String(error)
              })
          },
          onCover: async (cover) => {
            try {
              const coverBytes = Array.from(new Uint8Array(await cover.arrayBuffer()))
              await api.saveBookCover(book.id, coverBytes, cover.type || 'image/jpeg')
              await refreshBooks()
            } catch (error) {
              errorMessage = String(error)
            }
          },
          isMousePan: () => mousePan,
        })
        toc = readerElement.book.toc ?? []
        if (book.currentLocator) await readerElement.goTo(book.currentLocator)
      } else if (book.format === 'pdf') {
        await tick()
        if (!pdfContainer) throw new Error('No se pudo iniciar el lector PDF')
        let initialPage = 1
        if (book.currentLocator) {
          try {
            const parsed = JSON.parse(book.currentLocator) as { page?: number }
            if (typeof parsed.page === 'number') initialPage = parsed.page
          } catch {
            initialPage = 1
          }
        }
        pdfController = await openPdf(pdfContainer, bytes, {
          pageMode: () => pageMode,
          getTheme: () => theme,
          isMousePan: () => mousePan,
          getAnnotations: () => annotations,
          initialPage,
          onSelection: (selection) => {
            selectedText = selection
          },
          onProgress: (progress) => {
            if (progress.chapterLabel) currentChapterLabel = progress.chapterLabel
            scheduleProgress(book.id, 'pdf_page', progress.locatorValue, progress.progressPercent)
          },
          onMetadata: (title, author) => {
            if (!title && !author) return
            void api.updateBookMetadata(book.id, title ?? book.title, author ?? book.author)
              .then(refreshBooks)
              .catch((error) => {
                errorMessage = String(error)
              })
          },
        })
        closeReader = () => {
          pdfController?.close()
          pdfController = undefined
        }
      } else if (book.format === 'md') {
        markdownHtml = await renderMarkdown(bytes)
        await tick()
        closeReader = attachTextDocument(book)
      } else {
        markdownHtml = renderPlainText(bytes)
        await tick()
        closeReader = attachTextDocument(book)
      }
    } catch (error) {
      errorMessage = String(error)
      activeBook = null
    } finally {
      loading = false
    }
  }

  async function saveHighlight() {
    if (!activeBook || !selectedText) return
    try {
      const annotation = await api.saveAnnotation({
        bookId: activeBook.id,
        locatorType: activeBook.format === 'epub' ? 'cfi_range' : activeBook.format === 'pdf' ? 'pdf_page' : 'text_range',
        locatorValue: selectedText.locatorValue,
        chapterLabel: selectedText.chapterLabel,
        highlightedText: selectedText.highlightedText,
        contextBefore: selectedText.contextBefore,
        contextAfter: selectedText.contextAfter,
        color: highlightColor,
      })
      annotations = [...annotations, annotation]
      if (activeBook.format === 'epub') {
        await readerElement?.addAnnotation({ value: annotation.locatorValue, color: annotation.color })
      } else if (activeBook.format === 'pdf') {
        pdfController?.refreshHighlights()
        window.getSelection()?.removeAllRanges()
      } else {
        await openBook(activeBook)
      }
      selectedText = null
    } catch (error) {
      errorMessage = String(error)
    }
  }

  async function saveNote(annotation: Annotation) {
    try {
      await api.updateAnnotationNote(annotation.id, annotation.noteMarkdown ?? '')
    } catch (error) {
      errorMessage = String(error)
    }
  }

  async function removeAnnotation(annotation: Annotation) {
    try {
      await api.deleteAnnotation(annotation.id)
      annotations = annotations.filter((item) => item.id !== annotation.id)
      if (activeBook?.format === 'epub') {
        await readerElement?.deleteAnnotation({ value: annotation.locatorValue })
      } else if (activeBook?.format === 'pdf') {
        pdfController?.refreshHighlights()
      } else if (activeBook) {
        await openBook(activeBook)
      }
    } catch (error) {
      errorMessage = String(error)
    }
  }

  async function jumpToAnnotation(annotation: Annotation) {
    try {
      if (activeBook?.format === 'epub' && readerElement) {
        await readerElement.select(annotation.locatorValue)
      } else if (activeBook?.format === 'pdf' && pdfController) {
        const parsed = JSON.parse(annotation.locatorValue) as { page?: number }
        if (typeof parsed.page === 'number') pdfController.goToPage(parsed.page)
      } else {
        const textRoot = document.querySelector<HTMLElement>('.text-view')
        if (textRoot) selectTextAnnotation(textRoot, annotation.id)
      }
    } catch (error) {
      errorMessage = String(error)
    }
  }

  async function exportNotes() {
    if (!activeBook) return
    const destination = await save({
      defaultPath: `${activeBook.title}-notes.md`,
      filters: [{ name: 'Markdown', extensions: ['md'] }],
    })
    if (!destination) return
    try {
      await api.exportBookNotes(activeBook.id, destination)
    } catch (error) {
      errorMessage = String(error)
    }
  }

  async function createBackup() {
    try {
      await api.backupDatabase()
      feedbackKind = 'success'
      errorMessage = 'Copia de seguridad creada correctamente.'
    } catch (error) {
      feedbackKind = 'error'
      errorMessage = String(error)
    }
  }

  function navigateTo(item: TocItem) {
    void readerElement?.goTo(item.href)
  }

  function toggleToc(item: TocItem) {
    tocExpanded = { ...tocExpanded, [item.href]: !tocExpanded[item.href] }
  }

  function toggleMousePan() {
    mousePan = !mousePan
    const textRoot = document.querySelector<HTMLElement>('.text-view')
    if (textRoot) textRoot.style.cursor = mousePan ? 'grab' : 'text'
    if (pdfContainer) pdfContainer.style.cursor = mousePan ? 'grab' : 'default'
    for (const { doc } of readerElement?.renderer.getContents() ?? []) {
      doc.documentElement.style.cursor = mousePan ? 'grab' : 'text'
    }
  }
</script>

<svelte:head>
  <title>BackReading — lectura y notas privadas</title>
  <meta name="description" content="Lector local con notas vinculadas al texto." />
</svelte:head>

<div class="app-shell" data-theme={theme}>
  <Topbar
    {theme}
    {activeBook}
    {isFullscreen}
    onReturnToLibrary={returnToLibrary}
    onCreateBackup={createBackup}
    onImportBook={importBook}
    onToggleFullscreen={toggleFullscreen}
  />

  {#if errorMessage}
    <div
      class="error-banner"
      class:success-banner={feedbackKind === 'success'}
      role={feedbackKind === 'success' ? 'status' : 'alert'}
    >
      <span>{errorMessage}</span>
      <button class="icon-button" aria-label="Cerrar aviso" onclick={() => (errorMessage = '')}>
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  {/if}

  {#if activeBook}
    <ReaderView
      book={activeBook}
      {loading}
      {markdownHtml}
      {toc}
      {tocExpanded}
      {annotations}
      {selectedText}
      {currentChapterLabel}
      {tocOpen}
      {notesOpen}
      {mousePan}
      {pageMode}
      {theme}
      {highlightColor}
      bind:readerElement
      bind:pdfContainer
      onToggleToc={() => (tocOpen = !tocOpen)}
      onToggleNotes={() => (notesOpen = !notesOpen)}
      onToggleMousePan={toggleMousePan}
      onSetPageMode={setPageMode}
      onSetTheme={(value) => {
        theme = value
        pdfController?.setTheme(value)
      }}
      onExportNotes={exportNotes}
      onNavigateToc={navigateTo}
      onToggleTocExpand={toggleToc}
      onJumpAnnotation={jumpToAnnotation}
      onSaveNote={saveNote}
      onRemoveAnnotation={removeAnnotation}
      onSelectHighlightColor={(color) => (highlightColor = color)}
      onSaveHighlight={saveHighlight}
    />
  {:else}
    <LibraryView
      {books}
      {coverUrls}
      {loading}
      {copyOnImport}
      {selectionMode}
      {selectedBookIds}
      {showDeleteDialog}
      onImportBook={importBook}
      onOpenBook={openBook}
      onChangeCover={changeBookCover}
      onSetCopyOnImport={(value) => (copyOnImport = value)}
      onEnterSelectionMode={() => (selectionMode = true)}
      onCancelSelection={cancelBookSelection}
      onToggleBookSelection={toggleBookSelection}
      onOpenDeleteDialog={() => (showDeleteDialog = true)}
      onCloseDeleteDialog={() => (showDeleteDialog = false)}
      onConfirmDelete={deleteSelectedBooks}
    />
  {/if}
</div>