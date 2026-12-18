<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { invoke, isTauri } from '@tauri-apps/api/core'
  import { open, save } from '@tauri-apps/plugin-dialog'
  import { getCurrentWindow } from '@tauri-apps/api/window'
  import {
    ArrowUpRight,
    Archive,
    BookOpenText,
    Check,
    Columns2,
    FileText,
    Hand,
    Highlighter,
    Link2,
    List,
    Maximize,
    Minus,
    Minimize,
    NotebookText,
    Plus,
    Settings2,
    Trash2,
    X,
  } from '@lucide/svelte'
  import { openEpub, type TextSelection } from './lib/readers/epubAdapter'
  import { renderMarkdown, renderPlainText } from './lib/readers/markdownAdapter'
  import { attachTextReader, selectTextAnnotation } from './lib/readers/textAdapter'

  type Book = {
    id: string
    title: string
    author: string | null
    filePath: string
    coverPath: string | null
    storageMode: 'copied' | 'linked'
    isMissing: boolean
    format: 'epub' | 'md' | 'txt'
    currentLocator: string | null
    progressPercent: number
  }

  type Annotation = {
    id: string
    bookId: string
    locatorType: string
    locatorValue: string
    chapterLabel: string | null
    highlightedText: string
    noteMarkdown: string | null
    color: string
  }

  type TocItem = {
    label: string
    href: string
    subitems?: TocItem[]
  }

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
  let pageMode = $state<'single' | 'double'>('single')
  let isFullscreen = $state(false)
  let highlightColor = $state('#f2d879')
  let theme = $state<'light' | 'sepia' | 'dark'>('light')
  let loading = $state(false)
  let errorMessage = $state('')
  let feedbackKind = $state<'error' | 'success'>('error')
  let readerElement = $state<FoliateReaderElement | undefined>()
  let closeReader: (() => void) | undefined
  let progressTimer: ReturnType<typeof setTimeout> | undefined
  const highlightColors = [
    { name: 'Rojo suave', value: '#f0a2a2' },
    { name: 'Azul suave', value: '#9dc8ef' },
    { name: 'Rosa suave', value: '#edaed0' },
    { name: 'Amarillo suave', value: '#f2d879' },
    { name: 'Morado suave', value: '#c4afe8' },
    { name: 'Verde suave', value: '#a8d7ad' },
  ]

  onMount(() => {
    void refreshBooks()
    const savedPageMode = localStorage.getItem('reader-page-mode')
    if (savedPageMode === 'double' || savedPageMode === 'single') pageMode = savedPageMode
    let resizeListener: Promise<() => void> | undefined
    if (isTauri()) {
      const appWindow = getCurrentWindow()
      void appWindow.isFullscreen().then((value) => isFullscreen = value).catch(() => undefined)
      resizeListener = appWindow.onResized(() => {
        void appWindow.isFullscreen().then((value) => isFullscreen = value).catch(() => undefined)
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
      books = await invoke<Book[]>('list_books')
      selectedBookIds = selectedBookIds.filter((id) => books.some((book) => book.id === id))
      if (activeBook) {
        activeBook = books.find((book) => book.id === activeBook?.id) ?? activeBook
      }
      for (const book of books) {
        if (!book.coverPath || coverUrls[book.id]) continue
        try {
          const bytes = await invoke<Uint8Array>('read_book_cover', { bookId: book.id })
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
      await invoke('save_custom_book_cover', { bookId: book.id, sourcePath: path })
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
      const nextState = !await appWindow.isFullscreen()
      await appWindow.setFullscreen(nextState)
      isFullscreen = nextState
    } catch (error) {
      errorMessage = String(error)
    }
  }

  function setPageMode(mode: 'single' | 'double') {
    pageMode = mode
    localStorage.setItem('reader-page-mode', mode)
    const renderer = readerElement?.renderer
    if (!renderer) return
    renderer.setAttribute('flow', 'paginated')
    renderer.setAttribute('max-column-count', mode === 'double' ? '2' : '1')
    renderer.setAttribute('max-inline-size', mode === 'double' ? '540px' : '760px')
  }

  function scheduleProgress(bookId: string, locatorType: string, locatorValue: string, progressPercent: number) {
    if (progressTimer) clearTimeout(progressTimer)
    progressTimer = setTimeout(() => {
      void invoke('save_progress', { bookId, locatorType, locatorValue, progressPercent })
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
          textRoot.scrollTo({ left: pageMode === 'double' ? Math.max(0, locator.offset) : 0, top: pageMode === 'single' ? Math.max(0, locator.offset) : 0 })
        }
      } catch {
        textRoot.scrollTop = 0
      }
    }
    const saveScroll = () => {
      const offset = pageMode === 'double' ? textRoot.scrollLeft : textRoot.scrollTop
      const maxScroll = pageMode === 'double'
        ? textRoot.scrollWidth - textRoot.clientWidth
        : textRoot.scrollHeight - textRoot.clientHeight
      const progress = maxScroll > 0 ? (offset / maxScroll) * 100 : 0
      scheduleProgress(book.id, 'scroll_offset', JSON.stringify({ offset }), progress)
    }
    const navigateByKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      const horizontal = pageMode === 'double'
      const step = Math.max(240, Math.round((horizontal ? textRoot.clientWidth : textRoot.clientHeight) * 0.78))
      const forwardKeys = horizontal
        ? ['ArrowRight', 'PageDown', ' ']
        : ['ArrowDown', 'ArrowRight', 'PageDown', ' ']
      const backwardKeys = horizontal
        ? ['ArrowLeft', 'PageUp']
        : ['ArrowUp', 'ArrowLeft', 'PageUp']
      if (forwardKeys.includes(event.key)) {
        textRoot.scrollBy({ left: horizontal ? (event.key.startsWith('Arrow') ? step * 0.38 : step) : 0, top: horizontal ? 0 : (event.key.startsWith('Arrow') ? step * 0.38 : step), behavior: 'smooth' })
      } else if (backwardKeys.includes(event.key)) {
        textRoot.scrollBy({ left: horizontal ? (event.key.startsWith('Arrow') ? -step * 0.38 : -step) : 0, top: horizontal ? 0 : (event.key.startsWith('Arrow') ? -step * 0.38 : -step), behavior: 'smooth' })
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
        textRoot.scrollBy({ left: horizontal ? -distance * 1.8 : 0, top: horizontal ? 0 : -distance * 1.8, behavior: 'smooth' })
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
      filters: [{ name: 'Libros', extensions: ['epub', 'md', 'txt'] }],
    })
    if (typeof path !== 'string') return

    loading = true
    try {
      const book = await invoke<Book>('import_book', {
        sourcePath: path,
        copyIntoLibrary: copyOnImport,
      })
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
      const deleted = await invoke<number>('delete_books', { bookIds: selectedBookIds })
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
        book = await invoke<Book>('relink_book', { bookId: book.id, sourcePath: path })
        books = books.map((item) => item.id === book.id ? book : item)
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
      annotations = await invoke<Annotation[]>('list_annotations', { bookId: book.id })
      const bytes = await invoke<Uint8Array>('read_book_bytes', { bookId: book.id })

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
            void invoke('update_book_metadata', { bookId: book.id, title, author })
              .then(refreshBooks)
              .catch((error) => {
                errorMessage = String(error)
              })
          },
          onCover: async (cover) => {
            try {
              const bytes = Array.from(new Uint8Array(await cover.arrayBuffer()))
              await invoke('save_book_cover', {
                bookId: book.id,
                bytes,
                mediaType: cover.type || 'image/jpeg',
              })
              await refreshBooks()
            } catch (error) {
              errorMessage = String(error)
            }
          },
          isMousePan: () => mousePan,
        })
        toc = readerElement.book.toc ?? []
        if (book.currentLocator) await readerElement.goTo(book.currentLocator)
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
      const annotation = await invoke<Annotation>('save_annotation', {
        bookId: activeBook.id,
        locatorType: activeBook.format === 'epub' ? 'cfi_range' : 'text_range',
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
      await invoke('update_annotation_note', {
        annotationId: annotation.id,
        noteMarkdown: annotation.noteMarkdown ?? '',
      })
    } catch (error) {
      errorMessage = String(error)
    }
  }

  async function removeAnnotation(annotation: Annotation) {
    try {
      await invoke('delete_annotation', { annotationId: annotation.id })
      annotations = annotations.filter((item) => item.id !== annotation.id)
      if (activeBook?.format === 'epub') {
        await readerElement?.deleteAnnotation({ value: annotation.locatorValue })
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
      await invoke('export_book_notes', { bookId: activeBook.id, destination })
    } catch (error) {
      errorMessage = String(error)
    }
  }

  async function createBackup() {
    try {
      await invoke<string>('backup_database')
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

  function visibleToc(items: TocItem[], depth = 0): Array<TocItem & { depth: number }> {
    return items.flatMap((item) => [
      { ...item, depth },
      ...(tocExpanded[item.href] ? visibleToc(item.subitems ?? [], depth + 1) : []),
    ])
  }

  function toggleToc(item: TocItem) {
    tocExpanded = { ...tocExpanded, [item.href]: !tocExpanded[item.href] }
  }

  function toggleMousePan() {
    mousePan = !mousePan
    const textRoot = document.querySelector<HTMLElement>('.text-view')
    if (textRoot) textRoot.style.cursor = mousePan ? 'grab' : 'text'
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
  <header class="topbar">
    <button class="brand" onclick={returnToLibrary} aria-label="Volver a la biblioteca">
      <img class="brand-icon" src={theme === 'dark' ? '/libro-oscuro.png' : '/libro-claro.png'} alt="" />
      <span>backreading</span>
    </button>
    {#if activeBook}
      <div class="current-book">
        <span class="current-book-title">{activeBook.title}</span>
        <span class="current-book-meta">{activeBook.author ?? activeBook.format.toUpperCase()}</span>
      </div>
    {:else}
      <div class="topbar-caption">Un lugar tranquilo para leer.</div>
    {/if}
    <div class="topbar-actions">
      <button class="button button-quiet backup-button" title="Crear una copia local de tus datos" onclick={createBackup}>
        <ArrowUpRight size={14} aria-hidden="true" /> Crear respaldo
      </button>
      {#if activeBook}
        <button class="button button-primary topbar-import" onclick={importBook}>Añadir libro</button>
      {/if}
      <button class="icon-button fullscreen-button" onclick={toggleFullscreen} aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Entrar en pantalla completa'} title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}>
        {#if isFullscreen}<Minimize size={16} aria-hidden="true" />{:else}<Maximize size={16} aria-hidden="true" />{/if}
      </button>
    </div>
  </header>

  {#if errorMessage}
    <div class="error-banner" class:success-banner={feedbackKind === 'success'} role={feedbackKind === 'success' ? 'status' : 'alert'}>
      <span>{errorMessage}</span>
      <button class="icon-button" aria-label="Cerrar aviso" onclick={() => errorMessage = ''}><X size={15} aria-hidden="true" /></button>
    </div>
  {/if}

  {#if activeBook}
    <div class="reader-toolbar">
      <div class="reader-toolbar-group">
        <button class:toolbar-active={tocOpen} class="toolbar-button" onclick={() => tocOpen = !tocOpen} aria-label="Mostrar u ocultar el índice" title="Índice"><List size={16} aria-hidden="true" /></button>
        <button class:toolbar-active={notesOpen} class="toolbar-button" onclick={() => notesOpen = !notesOpen} aria-label="Mostrar u ocultar las notas" title="Cuaderno"><NotebookText size={16} aria-hidden="true" /></button>
        <button class:toolbar-active={mousePan} class="toolbar-button" onclick={toggleMousePan} aria-label={mousePan ? 'Desactivar desplazamiento arrastrando' : 'Activar desplazamiento arrastrando'} title={mousePan ? 'Arrastre activado: mueve la página manteniendo pulsado el botón izquierdo' : 'Activar arrastre para mover la página'}><Hand size={16} aria-hidden="true" /></button>
        <span class="toolbar-divider"></span>
        <span class="reader-format">{activeBook.format}</span>
      </div>
      <div class="reader-toolbar-group reader-center-tools">
        <div class="page-mode-toggle" role="group" aria-label="Diseño de lectura">
          <button class:toolbar-active={pageMode === 'single'} class="toolbar-button" onclick={() => setPageMode('single')} aria-label="Una página, ajustada a la altura" aria-pressed={pageMode === 'single'} title="Una página"><BookOpenText size={16} aria-hidden="true" /></button>
          <button class:toolbar-active={pageMode === 'double'} class="toolbar-button" onclick={() => setPageMode('double')} aria-label="Dos páginas" aria-pressed={pageMode === 'double'} title="Dos páginas"><Columns2 size={16} aria-hidden="true" /></button>
        </div>
        <span class="reading-progress">{currentChapterLabel || `${Math.round(activeBook.progressPercent)}% leído`}</span>
      </div>
      <div class="reader-toolbar-group">
        <button class="theme-button" class:theme-selected={theme === 'light'} aria-label="Tema claro" title="Claro" onclick={() => theme = 'light'}><span class="theme-dot theme-light"></span></button>
        <button class="theme-button" class:theme-selected={theme === 'sepia'} aria-label="Tema sepia" title="Sepia" onclick={() => theme = 'sepia'}><span class="theme-dot theme-sepia"></span></button>
        <button class="theme-button" class:theme-selected={theme === 'dark'} aria-label="Tema oscuro" title="Oscuro" onclick={() => theme = 'dark'}><span class="theme-dot theme-dark"></span></button>
        <button class="button button-quiet export-button" onclick={exportNotes}>Exportar notas</button>
      </div>
    </div>

    <div class="reader-layout" class:toc-hidden={!tocOpen} class:notes-hidden={!notesOpen}>
      {#if tocOpen}
        <aside class="toc-panel">
          <div class="panel-heading">
            <span class="eyebrow">ÍNDICE</span>
            <span class="panel-count">{visibleToc(toc).length}</span>
          </div>
          {#if toc.length}
            <nav class="toc-list" aria-label="Índice">
              {#each visibleToc(toc) as item (item.href)}
                <div class="toc-row" style={`--depth: ${item.depth}`}>
                  <button class:toc-current={currentChapterLabel === item.label} class="toc-item" onclick={() => navigateTo(item)} title={`Ir a ${item.label}`}>
                    <span>{item.label}</span>
                  </button>
                  {#if item.subitems?.length}
                    <button class="toc-expand" aria-label={tocExpanded[item.href] ? `Contraer ${item.label}` : `Expandir ${item.label}`} aria-expanded={tocExpanded[item.href] ?? false} onclick={() => toggleToc(item)}>{#if tocExpanded[item.href]}<Minus size={13} aria-hidden="true" />{:else}<Plus size={13} aria-hidden="true" />{/if}</button>
                  {/if}
                </div>
              {/each}
            </nav>
          {:else}
            <div class="panel-empty">Este archivo no contiene un índice de capítulos.</div>
          {/if}
        </aside>
      {/if}

      <main class="reading-column">
        <div class="reading-stage">
          {#if activeBook.format === 'epub'}
            <foliate-view class="epub-view" class:page-single={pageMode === 'single'} class:page-double={pageMode === 'double'} bind:this={readerElement}></foliate-view>
            {#if loading}
              <div class="loading-state"><span class="loading-mark">b.</span><span>Abriendo el libro…</span></div>
            {/if}
          {:else if loading}
            <div class="loading-state"><span class="loading-mark">b.</span><span>Abriendo el libro…</span></div>
          {:else}
            <article class="text-view" class:page-single={pageMode === 'single'} class:page-double={pageMode === 'double'}>{@html markdownHtml}</article>
          {/if}
        </div>
        {#if selectedText}
          <div class="selection-card">
            <div class="selection-copy">
              <span class="eyebrow">FRAGMENTO SELECCIONADO</span>
              <p>“{selectedText.highlightedText}”</p>
              {#if selectedText.chapterLabel}<span class="selection-chapter">{selectedText.chapterLabel}</span>{/if}
            </div>
            <div class="selection-actions">
              <div class="highlight-palette" role="group" aria-label="Color del subrayado">
                {#each highlightColors as color (color.value)}
                  <button class="highlight-swatch" class:color-selected={highlightColor === color.value} style={`--swatch-color: ${color.value}`} onclick={() => highlightColor = color.value} aria-label={color.name} aria-pressed={highlightColor === color.value} title={color.name}></button>
                {/each}
              </div>
              <button class="button button-primary" onclick={saveHighlight}><Highlighter size={14} aria-hidden="true" /> Guardar subrayado</button>
            </div>
          </div>
        {/if}
      </main>

      {#if notesOpen}
        <aside class="notes-panel">
          <div class="panel-heading notes-heading">
            <div>
              <span class="eyebrow">TUS ANOTACIONES</span>
              <h2>Cuaderno</h2>
            </div>
            <span class="panel-count">{annotations.length}</span>
          </div>
          {#if annotations.length}
            <div class="annotation-list">
              {#each annotations as annotation (annotation.id)}
                <article class="annotation-card">
                  <button class="annotation-quote" onclick={() => jumpToAnnotation(annotation)} title="Volver al fragmento subrayado">
                    <span class="quote-mark">“</span>{annotation.highlightedText}
                  </button>
                  {#if annotation.chapterLabel}<span class="annotation-chapter">{annotation.chapterLabel}</span>{/if}
                  <textarea
                    class="note-input"
                    placeholder="Añade una idea…"
                    rows="3"
                    bind:value={annotation.noteMarkdown}
                    onblur={() => saveNote(annotation)}
                    aria-label="Nota para el fragmento subrayado"
                  ></textarea>
                  <div class="annotation-footer">
                    <span class="annotation-date">Guardado localmente</span>
                    <button class="text-button delete-button" onclick={() => removeAnnotation(annotation)}>Eliminar</button>
                  </div>
                </article>
              {/each}
            </div>
          {:else}
            <div class="notes-empty">
              <div class="empty-glyph"><NotebookText size={25} aria-hidden="true" /></div>
              <h3>Deja una nota.</h3>
              <p>Selecciona un fragmento y guárdalo aquí con tus ideas.</p>
            </div>
          {/if}
        </aside>
      {/if}
    </div>
  {:else}
    <main class="library-page">
      <section class="library-intro">
        <div>
          <span class="eyebrow">TU ESPACIO PRIVADO DE LECTURA</span>
          <h1>Haz espacio<br />para un buen libro.</h1>
          <p>Tus libros, subrayados y notas permanecen en este dispositivo.</p>
        </div>
        <div class="intro-art" aria-hidden="true">
          <div class="art-sun"></div>
          <div class="art-book art-book-back"></div>
          <div class="art-book art-book-front"><span></span><i></i><b></b></div>
          <div class="art-shadow"></div>
        </div>
      </section>

      <section class="library-section">
        <div class="section-heading">
          <div>
            <span class="eyebrow">TU COLECCIÓN</span>
            <h2>Tu biblioteca <span class="book-total">{books.length.toString().padStart(2, '0')}</span></h2>
          </div>
          <div class="library-actions">
            {#if selectionMode}
              <button class="button button-quiet" onclick={cancelBookSelection}>Cancelar</button>
              {#if selectedBookIds.length}
                <button class="button button-danger" onclick={() => showDeleteDialog = true}>Eliminar ({selectedBookIds.length})</button>
              {/if}
            {:else}
              <div class="storage-toggle" aria-label="Modo de importación">
                <button class:storage-selected={copyOnImport} onclick={() => copyOnImport = true}>Copiar</button>
                <button class:storage-selected={!copyOnImport} onclick={() => copyOnImport = false}>Vincular</button>
              </div>
              {#if books.length}
                <button class="button button-quiet" onclick={() => selectionMode = true}>Seleccionar</button>
              {/if}
              <button class="button button-primary add-book-button" onclick={importBook} disabled={loading}>
                <Plus size={14} aria-hidden="true" /> {loading ? 'Procesando…' : 'Añadir libro'}
              </button>
            {/if}
          </div>
        </div>

        {#if books.length}
          <div class="book-grid">
            {#each books as book (book.id)}
              <article class="book-card" class:book-missing={book.isMissing} class:book-selected={selectedBookIds.includes(book.id)}>
                <button class="book-open-button" aria-pressed={selectionMode ? selectedBookIds.includes(book.id) : undefined} aria-label={selectionMode ? `${selectedBookIds.includes(book.id) ? 'Deseleccionar' : 'Seleccionar'} ${book.title}` : `Abrir ${book.title}`} onclick={() => selectionMode ? toggleBookSelection(book.id) : openBook(book)}>
                  {#if selectionMode}
                    <span class="book-select-indicator" aria-hidden="true">{#if selectedBookIds.includes(book.id)}<Check size={14} />{/if}</span>
                  {/if}
                  <div class="cover-art" class:cover-epub={book.format === 'epub'} class:cover-md={book.format === 'md'} class:cover-txt={book.format === 'txt'}>
                    {#if coverUrls[book.id]}
                      <img class="cover-image" src={coverUrls[book.id]} alt="Portada de {book.title}" />
                    {:else}
                      <span class="cover-format">{book.format}</span>
                      <span class="cover-title">{book.title}</span>
                      <span class="cover-author">{book.author ?? 'Autor desconocido'}</span>
                      <span class="cover-symbol" aria-hidden="true">
                        {#if book.format === 'epub'}<BookOpenText size={76} />{:else}<FileText size={76} />{/if}
                      </span>
                    {/if}
                  </div>
                  <div class="book-card-info">
                    <div class="book-title-row">
                      <span class="book-title">{book.title}</span>
                      <span class="storage-indicator" title={book.storageMode === 'copied' ? 'Guardado en la biblioteca' : 'Archivo vinculado'}>{#if book.storageMode === 'copied'}<Archive size={12} aria-hidden="true" />{:else}<Link2 size={12} aria-hidden="true" />{/if}</span>
                    </div>
                    <span class="book-author">{book.isMissing ? 'Archivo ausente — vuelve a vincularlo' : book.author ?? book.format.toUpperCase()}</span>
                    <div class="progress-track"><span style={`width: ${book.progressPercent}%;`}></span></div>
                  </div>
                </button>
                {#if !selectionMode}
                  <button class="cover-edit-button" onclick={(event) => { event.stopPropagation(); void changeBookCover(book) }} aria-label={`Cambiar portada de ${book.title}`} title="Cambiar portada"><Settings2 size={16} aria-hidden="true" /></button>
                {/if}
              </article>
            {/each}
          </div>
        {:else}
          <div class="empty-library">
            <div class="empty-stack" aria-hidden="true"><span></span><span></span><span></span></div>
            <h3>Tu próxima lectura te espera.</h3>
            <p>Añade un EPUB, Markdown o texto plano. Nada se sube ni se sincroniza.</p>
            <button class="button button-primary" onclick={importBook}>Añadir el primer libro</button>
          </div>
        {/if}
      </section>

      <footer class="library-footer">
        <span><span class="status-dot"></span> Guardado en este dispositivo</span>
        <span>EPUB · Markdown · Texto plano</span>
      </footer>
    </main>
    {#if showDeleteDialog}
      <div class="modal-backdrop">
        <div class="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-title" tabindex="-1">
          <span class="eyebrow">CONFIRMAR ACCIÓN</span>
          <h2 id="delete-title">¿Eliminar {selectedBookIds.length} {selectedBookIds.length === 1 ? 'libro' : 'libros'}?</h2>
          <p>También se borrarán los libros copiados a la biblioteca y sus notas. Los archivos vinculados originales se conservarán.</p>
          <div class="dialog-actions">
            <button class="button button-quiet" onclick={() => showDeleteDialog = false}>Conservar</button>
            <button class="button button-danger" onclick={deleteSelectedBooks}><Trash2 size={14} aria-hidden="true" /> Eliminar selección</button>
          </div>
        </div>
      </div>
    {/if}
  {/if}
</div>
