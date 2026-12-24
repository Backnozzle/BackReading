<script lang="ts">
  import type { Annotation, Book, PageMode, ReaderTheme, TocItem } from '../../types'
  import type { TextSelection } from '../../readers/epubAdapter'
  import NotesPanel from './NotesPanel.svelte'
  import ReaderToolbar from './ReaderToolbar.svelte'
  import SelectionCard from './SelectionCard.svelte'
  import TocPanel from './TocPanel.svelte'

  type Props = {
    book: Book
    loading: boolean
    markdownHtml: string
    toc: TocItem[]
    tocExpanded: Record<string, boolean>
    annotations: Annotation[]
    selectedText: TextSelection | null
    currentChapterLabel: string
    tocOpen: boolean
    notesOpen: boolean
    mousePan: boolean
    pageMode: PageMode
    theme: ReaderTheme
    highlightColor: string
    readerElement?: FoliateReaderElement
    pdfContainer?: HTMLDivElement
    onToggleToc: () => void
    onToggleNotes: () => void
    onToggleMousePan: () => void
    onSetPageMode: (mode: PageMode) => void
    onSetTheme: (theme: ReaderTheme) => void
    onExportNotes: () => void
    onNavigateToc: (item: TocItem) => void
    onToggleTocExpand: (item: TocItem) => void
    onJumpAnnotation: (annotation: Annotation) => void
    onSaveNote: (annotation: Annotation) => void
    onRemoveAnnotation: (annotation: Annotation) => void
    onSelectHighlightColor: (color: string) => void
    onSaveHighlight: () => void
  }

  let {
    book,
    loading,
    markdownHtml,
    toc,
    tocExpanded,
    annotations,
    selectedText,
    currentChapterLabel,
    tocOpen,
    notesOpen,
    mousePan,
    pageMode,
    theme,
    highlightColor,
    readerElement = $bindable(),
    pdfContainer = $bindable(),
    onToggleToc,
    onToggleNotes,
    onToggleMousePan,
    onSetPageMode,
    onSetTheme,
    onExportNotes,
    onNavigateToc,
    onToggleTocExpand,
    onJumpAnnotation,
    onSaveNote,
    onRemoveAnnotation,
    onSelectHighlightColor,
    onSaveHighlight,
  }: Props = $props()

  const gridCols = $derived(
    tocOpen && notesOpen
      ? 'grid-cols-[228px_minmax(0,1fr)_315px] max-[1100px]:grid-cols-[190px_minmax(0,1fr)_280px]'
      : !tocOpen && notesOpen
        ? 'grid-cols-[minmax(0,1fr)_315px] max-[1100px]:grid-cols-[minmax(0,1fr)_280px]'
        : tocOpen && !notesOpen
          ? 'grid-cols-[228px_minmax(0,1fr)] max-[1100px]:grid-cols-[190px_minmax(0,1fr)]'
          : 'grid-cols-[minmax(0,1fr)]',
  )
</script>

<ReaderToolbar
  {book}
  {tocOpen}
  {notesOpen}
  {mousePan}
  {pageMode}
  {theme}
  {currentChapterLabel}
  {onToggleToc}
  {onToggleNotes}
  {onToggleMousePan}
  {onSetPageMode}
  {onSetTheme}
  {onExportNotes}
/>

<div class="grid h-[calc(100vh-124px)] min-h-[480px] overflow-hidden max-[850px]:grid-cols-[minmax(0,1fr)] {gridCols}">
  {#if tocOpen}
    <TocPanel
      {toc}
      {tocExpanded}
      {currentChapterLabel}
      onNavigate={onNavigateToc}
      onToggleExpand={onToggleTocExpand}
    />
  {/if}

  <main class="flex min-w-0 flex-col overflow-hidden bg-page">
    <div class="relative min-h-0 flex-1 overflow-hidden">
      {#if book.format === 'epub'}
        <foliate-view
          class="epub-view mx-auto block h-full text-ink [--overlayer-highlight-color:#f2d879] [--overlayer-highlight-opacity:0.48] {pageMode === 'double' ? 'w-[min(100%,1440px)]' : 'w-[min(100%,760px)]'}"
          bind:this={readerElement}
        ></foliate-view>
      {:else if book.format === 'pdf'}
        <div class="pdf-view h-full w-full overflow-auto bg-page" bind:this={pdfContainer}></div>
      {:else if !loading}
        <article
          class="text-view mx-auto h-full overflow-auto px-[clamp(24px,4vw,58px)] pt-10 pb-[72px] font-serif text-[18px] leading-[1.85] text-ink [column-fill:auto] [column-gap:48px] max-[850px]:w-[min(100%-36px,690px)] max-[850px]:pt-9 {pageMode === 'double' ? 'w-[min(100%,1440px)] [column-count:2]' : 'w-[min(100%,760px)] [column-count:1]'}"
        >
          {@html markdownHtml}
        </article>
      {/if}

      {#if loading}
        <div class="absolute inset-0 flex flex-col items-center justify-center gap-3 text-[11px] text-muted">
          <span
            class="grid h-[37px] w-[37px] animate-[breathe_1.3s_ease-in-out_infinite_alternate] place-items-center rounded-[10px_10px_10px_3px] bg-[#48694f] font-serif text-[19px] font-bold tracking-[-0.1em] text-white"
          >
            b.
          </span>
          <span>{book.format === 'pdf' ? 'Abriendo el PDF…' : 'Abriendo el libro…'}</span>
        </div>
      {/if}
    </div>

    {#if selectedText}
      <SelectionCard
        {selectedText}
        {highlightColor}
        onSelectColor={onSelectHighlightColor}
        onSave={onSaveHighlight}
      />
    {/if}
  </main>

  {#if notesOpen}
    <NotesPanel
      {annotations}
      onJump={onJumpAnnotation}
      {onSaveNote}
      onRemove={onRemoveAnnotation}
    />
  {/if}
</div>