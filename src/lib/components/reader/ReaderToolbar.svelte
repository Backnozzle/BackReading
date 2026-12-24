<script lang="ts">
  import { BookOpenText, Columns2, Hand, List, NotebookText } from '@lucide/svelte'
  import type { Book, PageMode, ReaderTheme } from '../../types'

  type Props = {
    book: Book
    tocOpen: boolean
    notesOpen: boolean
    mousePan: boolean
    pageMode: PageMode
    theme: ReaderTheme
    currentChapterLabel: string
    onToggleToc: () => void
    onToggleNotes: () => void
    onToggleMousePan: () => void
    onSetPageMode: (mode: PageMode) => void
    onSetTheme: (theme: ReaderTheme) => void
    onExportNotes: () => void
  }

  let {
    book,
    tocOpen,
    notesOpen,
    mousePan,
    pageMode,
    theme,
    currentChapterLabel,
    onToggleToc,
    onToggleNotes,
    onToggleMousePan,
    onSetPageMode,
    onSetTheme,
    onExportNotes,
  }: Props = $props()

  const toolBtnBase =
    'inline-grid h-[30px] w-[30px] cursor-pointer place-items-center rounded-[9px] border border-line text-[15px] transition hover:bg-soft hover:text-ink'
</script>

<div class="flex h-[52px] items-center justify-between border-b border-line bg-panel px-6 max-[850px]:px-3">
  <div class="flex items-center gap-[5px]">
    <button
      class="{toolBtnBase} {tocOpen ? 'bg-soft text-accent' : 'bg-transparent text-muted'}"
      onclick={onToggleToc}
      aria-label="Mostrar u ocultar el índice"
      title="Índice"
    >
      <List size={16} aria-hidden="true" />
    </button>
    <button
      class="{toolBtnBase} {notesOpen ? 'bg-soft text-accent' : 'bg-transparent text-muted'}"
      onclick={onToggleNotes}
      aria-label="Mostrar u ocultar las notas"
      title="Cuaderno"
    >
      <NotebookText size={16} aria-hidden="true" />
    </button>
    <button
      class="{toolBtnBase} {mousePan ? 'bg-soft text-accent' : 'bg-transparent text-muted'}"
      onclick={onToggleMousePan}
      aria-label={mousePan ? 'Desactivar desplazamiento arrastrando' : 'Activar desplazamiento arrastrando'}
      title={mousePan
        ? 'Arrastre activado: mueve la página manteniendo pulsado el botón izquierdo'
        : 'Activar arrastre para mover la página'}
    >
      <Hand size={16} aria-hidden="true" />
    </button>
    <span class="mx-2 h-[17px] w-px bg-line max-[600px]:hidden"></span>
    <span class="text-[9px] font-bold tracking-[0.1em] text-muted uppercase max-[600px]:hidden">{book.format}</span>
  </div>

  <div class="flex items-center gap-[5px] text-[10px] text-muted max-[850px]:hidden">
    <div class="flex gap-0.5 rounded-[9px] border border-line bg-panel p-0.5" role="group" aria-label="Diseño de lectura">
      <button
        class="{toolBtnBase} {pageMode === 'single' ? 'bg-soft text-accent' : 'bg-transparent text-muted'}"
        onclick={() => onSetPageMode('single')}
        aria-label="Una página, ajustada a la altura"
        aria-pressed={pageMode === 'single'}
        title="Una página"
      >
        <BookOpenText size={16} aria-hidden="true" />
      </button>
      <button
        class="{toolBtnBase} {pageMode === 'double' ? 'bg-soft text-accent' : 'bg-transparent text-muted'}"
        onclick={() => onSetPageMode('double')}
        aria-label="Dos páginas"
        aria-pressed={pageMode === 'double'}
        title="Dos páginas"
      >
        <Columns2 size={16} aria-hidden="true" />
      </button>
    </div>
    <span>{currentChapterLabel || `${Math.round(book.progressPercent)}% leído`}</span>
  </div>

  <div class="flex items-center gap-[5px]">
    <button
      class="inline-grid h-[25px] w-[25px] cursor-pointer place-items-center rounded-full border transition hover:bg-soft {theme === 'light' ? 'border-line bg-soft' : 'border-transparent bg-transparent'}"
      aria-label="Tema claro"
      title="Claro"
      onclick={() => onSetTheme('light')}
    >
      <span class="h-3 w-3 rounded-full border border-black/15 bg-[#faf9f2]"></span>
    </button>
    <button
      class="inline-grid h-[25px] w-[25px] cursor-pointer place-items-center rounded-full border transition hover:bg-soft {theme === 'sepia' ? 'border-line bg-soft' : 'border-transparent bg-transparent'}"
      aria-label="Tema sepia"
      title="Sepia"
      onclick={() => onSetTheme('sepia')}
    >
      <span class="h-3 w-3 rounded-full border border-black/15 bg-[#e5d6b8]"></span>
    </button>
    <button
      class="inline-grid h-[25px] w-[25px] cursor-pointer place-items-center rounded-full border transition hover:bg-soft {theme === 'dark' ? 'border-line bg-soft' : 'border-transparent bg-transparent'}"
      aria-label="Tema oscuro"
      title="Oscuro"
      onclick={() => onSetTheme('dark')}
    >
      <span class="h-3 w-3 rounded-full border border-black/15 bg-[#252a27]"></span>
    </button>
    <button
      class="ml-2 inline-flex min-h-9 cursor-pointer items-center justify-center gap-[7px] rounded-[9px] border border-transparent bg-transparent px-[15px] text-[10px] font-semibold text-muted transition hover:bg-soft hover:text-ink max-[600px]:px-[7px]"
      onclick={onExportNotes}
    >
      Exportar notas
    </button>
  </div>
</div>