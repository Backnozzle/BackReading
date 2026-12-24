<script lang="ts">
  import { Archive, BookOpenText, Check, FileText, Link2, Settings2 } from '@lucide/svelte'
  import type { Book } from '../../types'

  type Props = {
    book: Book
    coverUrl?: string
    selectionMode: boolean
    selected: boolean
    onOpen: (book: Book) => void
    onToggleSelect: (bookId: string) => void
    onChangeCover: (book: Book) => void
  }

  let { book, coverUrl, selectionMode, selected, onOpen, onToggleSelect, onChangeCover }: Props = $props()

  const coverGradient = $derived(
  book.format === 'epub'
    ? 'bg-[linear-gradient(148deg,#647e68,#344f43)] text-[#f5f0e2]'
    : book.format === 'md'
      ? 'bg-[linear-gradient(148deg,#e4c79e,#ba8c5a)] text-[#392f26]'
      : book.format === 'pdf'
        ? 'bg-[linear-gradient(148deg,#b86b5e,#7d3f35)] text-[#f5f0e2]'
        : 'bg-[linear-gradient(148deg,#75869a,#3e5265)] text-[#f5f0e2]',
)

  
</script>

<article class="group relative min-w-0 rounded-[10px] border-0 bg-transparent p-0 text-left">
  <button
    class="block w-full cursor-pointer rounded-[inherit] border-0 bg-transparent p-0 text-left text-inherit"
    aria-pressed={selectionMode ? selected : undefined}
    aria-label={selectionMode ? `${selected ? 'Deseleccionar' : 'Seleccionar'} ${book.title}` : `Abrir ${book.title}`}
    onclick={() => (selectionMode ? onToggleSelect(book.id) : onOpen(book))}
  >
    {#if selectionMode}
      <span
        class="absolute top-[9px] right-[9px] z-[2] grid h-6 w-6 place-items-center rounded-full border border-line bg-accent text-[13px] font-bold text-white"
        aria-hidden="true"
      >
        {#if selected}<Check size={14} />{/if}
      </span>
    {/if}

    <div
      class="relative flex h-[205px] flex-col items-start overflow-hidden rounded-r-[10px] rounded-l-[5px] px-[15px] py-[17px] shadow-[4px_7px_16px_rgba(48,53,45,0.086),inset_4px_0_rgba(0,0,0,0.047)] transition duration-150 group-hover:-translate-y-1 group-hover:-rotate-1 group-hover:shadow-[8px_13px_22px_rgba(48,53,45,0.125),inset_4px_0_rgba(0,0,0,0.047)] max-[600px]:h-[190px] {coverGradient} {selected ? 'outline-[3px] outline-offset-[3px] outline-accent' : ''} {book.isMissing ? 'opacity-[0.62] grayscale-[0.85]' : ''}"
    >
      {#if coverUrl}
        <img class="absolute inset-0 h-full w-full object-cover" src={coverUrl} alt="Portada de {book.title}" />
      {:else}
        <span class="text-[8px] font-bold tracking-[0.14em] uppercase opacity-80">{book.format}</span>
        <span class="z-[1] mt-[29px] line-clamp-4 max-w-full overflow-hidden font-serif text-[19px] leading-[1.13]">
          {book.title}
        </span>
        <span class="z-[1] mt-[9px] max-w-full truncate text-[8px] opacity-80">
          {book.author ?? 'Autor desconocido'}
        </span>
        <span class="absolute right-3 -bottom-4 font-serif text-[100px] opacity-[0.13] [&_svg]:stroke-[1.15]" aria-hidden="true">
          {#if book.format === 'epub'}<BookOpenText size={76} />{:else}<FileText size={76} />{/if}
        </span>
      {/if}
    </div>

    <div class="px-px pt-2.5">
      <div class="flex items-center justify-between gap-1.5">
        <span class="truncate text-[11px] font-semibold">{book.title}</span>
        <span
          class="inline-flex items-center text-[9px] text-muted"
          title={book.storageMode === 'copied' ? 'Guardado en la biblioteca' : 'Archivo vinculado'}
        >
          {#if book.storageMode === 'copied'}
            <Archive size={12} aria-hidden="true" />
          {:else}
            <Link2 size={12} aria-hidden="true" />
          {/if}
        </span>
      </div>
      <span class="mt-1 block min-h-4 truncate text-[9px] text-muted">
        {book.isMissing ? 'Archivo ausente — vuelve a vincularlo' : (book.author ?? book.format.toUpperCase())}
      </span>
      <div class="mt-2 h-0.5 overflow-hidden rounded-[3px] bg-line">
        <span class="block h-full rounded-[inherit] bg-accent" style={`width: ${book.progressPercent}%;`}></span>
      </div>
    </div>
  </button>

  {#if !selectionMode}
    <button
      class="pointer-events-none absolute top-[9px] right-[9px] z-[3] inline-grid h-[34px] w-[34px] cursor-pointer place-items-center rounded-[9px] border border-white/50 bg-[#172019]/65 text-white opacity-0 transition duration-150 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 hover:-translate-y-px hover:bg-[#172019]/85"
      onclick={(event) => {
        event.stopPropagation()
        onChangeCover(book)
      }}
      aria-label={`Cambiar portada de ${book.title}`}
      title="Cambiar portada"
    >
      <Settings2 size={16} aria-hidden="true" />
    </button>
  {/if}
</article>