<script lang="ts">
  import { Plus } from '@lucide/svelte'
  import type { Book } from '../../types'
  import BookCard from './BookCard.svelte'
  import DeleteConfirmDialog from './DeleteConfirmDialog.svelte'

  type Props = {
    books: Book[]
    coverUrls: Record<string, string>
    loading: boolean
    copyOnImport: boolean
    selectionMode: boolean
    selectedBookIds: string[]
    showDeleteDialog: boolean
    onImportBook: () => void
    onOpenBook: (book: Book) => void
    onChangeCover: (book: Book) => void
    onSetCopyOnImport: (value: boolean) => void
    onEnterSelectionMode: () => void
    onCancelSelection: () => void
    onToggleBookSelection: (bookId: string) => void
    onOpenDeleteDialog: () => void
    onCloseDeleteDialog: () => void
    onConfirmDelete: () => void
  }

  let {
    books,
    coverUrls,
    loading,
    copyOnImport,
    selectionMode,
    selectedBookIds,
    showDeleteDialog,
    onImportBook,
    onOpenBook,
    onChangeCover,
    onSetCopyOnImport,
    onEnterSelectionMode,
    onCancelSelection,
    onToggleBookSelection,
    onOpenDeleteDialog,
    onCloseDeleteDialog,
    onConfirmDelete,
  }: Props = $props()
</script>

<main class="mx-auto max-w-[1380px] px-[7.2vw] pt-[54px] pb-6 max-[1100px]:px-[5vw] max-[850px]:px-6 max-[850px]:pt-8 max-[850px]:pb-5">
  <section
    class="flex min-h-[264px] items-center justify-between border-b border-line px-[3.2%] pb-[26px] max-[600px]:min-h-[210px] max-[600px]:pl-0"
  >
    <div>
      <span class="text-[9px] font-bold tracking-[0.16em] text-muted">TU ESPACIO PRIVADO DE LECTURA</span>
      <h1 class="mt-[15px] mb-2.5 font-serif text-[clamp(36px,4vw,52px)] leading-[0.99] font-normal tracking-[-0.055em] max-[600px]:text-[36px]">
        Haz espacio<br />para un buen libro.
      </h1>
      <p class="mt-[17px] max-w-[385px] text-[12px] leading-[1.8] text-muted max-[600px]:max-w-[260px] max-[600px]:text-[10px]">
        Tus libros, subrayados y notas permanecen en este dispositivo.
      </p>
    </div>

    <div
      class="relative mr-[8%] h-[210px] w-[260px] max-[850px]:mr-0 max-[850px]:w-[190px] max-[850px]:origin-right max-[850px]:scale-[0.8] max-[600px]:-mr-[38px] max-[600px]:w-[110px] max-[600px]:scale-[0.58]"
      aria-hidden="true"
    >
      <div class="absolute top-[7px] right-[45px] h-32 w-32 rounded-full bg-[#e8dfc7]"></div>
      <div
        class="absolute right-[80px] bottom-[21px] h-[155px] w-28 -rotate-12 rounded-r-[11px] rounded-l-[4px] bg-[#c3d0b8] shadow-[12px_12px_28px_rgba(50,72,51,0.094)]"
      ></div>
      <div
        class="absolute right-[38px] bottom-[28px] flex h-[155px] w-28 rotate-8 flex-col items-center justify-center overflow-hidden rounded-r-[11px] rounded-l-[4px] bg-[#b47754] shadow-[12px_12px_28px_rgba(50,72,51,0.094)]"
      >
        <span class="h-[46px] w-[46px] rounded-full border border-[#efd6b1]"></span>
        <i class="mt-[13px] h-px w-[42px] bg-[#efd6b1]"></i>
        <b class="mt-[5px] h-px w-7 bg-[#efd6b1]"></b>
      </div>
      <div class="absolute right-2 bottom-[17px] h-2.5 w-[170px] rounded-full bg-[#242e28]/10 blur-[7px]"></div>
    </div>
  </section>

  <section class="px-[3.2%] pt-[30px] max-[600px]:px-0">
    <div class="mb-[25px] flex items-end justify-between max-[600px]:items-start max-[600px]:gap-2">
      <div>
        <span class="text-[9px] font-bold tracking-[0.16em] text-muted">TU COLECCIÓN</span>
        <h2 class="mt-[7px] font-serif text-[25px] font-normal tracking-[-0.04em] max-[600px]:text-[21px]">
          Tu biblioteca
          <span class="ml-[5px] align-[4px] font-sans text-[13px] text-muted">
            {books.length.toString().padStart(2, '0')}
          </span>
        </h2>
      </div>

      <div class="flex items-center gap-3 max-[600px]:flex-col-reverse max-[600px]:items-end max-[600px]:gap-[7px]">
        {#if selectionMode}
          <button
            class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-[7px] rounded-[9px] border border-transparent bg-transparent px-[15px] text-[11px] font-semibold text-muted transition hover:bg-soft hover:text-ink"
            onclick={onCancelSelection}
          >
            Cancelar
          </button>
          {#if selectedBookIds.length}
            <button
              class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-[7px] rounded-[9px] border border-transparent bg-[#a44d3b] px-[15px] text-[11px] font-semibold text-white transition hover:bg-[#873e30]"
              onclick={onOpenDeleteDialog}
            >
              Eliminar ({selectedBookIds.length})
            </button>
          {/if}
        {:else}
          <div class="flex rounded-[9px] border border-line bg-panel p-[3px]" aria-label="Modo de importación">
            <button
              class="cursor-pointer rounded-[6px] border-0 px-2.5 py-1.5 text-[10px] max-[600px]:px-2 max-[600px]:py-[5px] {copyOnImport ? 'bg-soft font-semibold text-ink' : 'bg-transparent text-muted'}"
              onclick={() => onSetCopyOnImport(true)}
            >
              Copiar
            </button>
            <button
              class="cursor-pointer rounded-[6px] border-0 px-2.5 py-1.5 text-[10px] max-[600px]:px-2 max-[600px]:py-[5px] {!copyOnImport ? 'bg-soft font-semibold text-ink' : 'bg-transparent text-muted'}"
              onclick={() => onSetCopyOnImport(false)}
            >
              Vincular
            </button>
          </div>

          {#if books.length}
            <button
              class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-[7px] rounded-[9px] border border-transparent bg-transparent px-[15px] text-[11px] font-semibold text-muted transition hover:bg-soft hover:text-ink"
              onclick={onEnterSelectionMode}
            >
              Seleccionar
            </button>
          {/if}

          <button
            class="inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-[7px] rounded-[9px] border border-transparent bg-[#476d52] px-[15px] text-[11px] font-semibold text-white transition hover:-translate-y-px hover:bg-[#35583f] disabled:cursor-not-allowed disabled:opacity-70"
            onclick={onImportBook}
            disabled={loading}
          >
            <Plus size={14} class="shrink-0" aria-hidden="true" /> {loading ? 'Procesando…' : 'Añadir libro'}
          </button>
        {/if}
      </div>
    </div>

    {#if books.length}
      <div class="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-5 gap-y-[26px] max-[600px]:grid-cols-2 max-[600px]:gap-x-3.5 max-[600px]:gap-y-[22px]">
        {#each books as book (book.id)}
          <BookCard
            {book}
            coverUrl={coverUrls[book.id]}
            {selectionMode}
            selected={selectedBookIds.includes(book.id)}
            onOpen={onOpenBook}
            onToggleSelect={onToggleBookSelection}
            {onChangeCover}
          />
        {/each}
      </div>
    {:else}
      <div class="flex min-h-[300px] flex-col items-center justify-center rounded-[14px] border border-dashed border-line p-[30px] text-center">
        <div class="relative mb-[18px] h-12 w-14" aria-hidden="true">
          <span class="absolute top-[5px] left-2 h-[9px] w-10 -rotate-9 rounded-[3px] border border-[#aeb8a9] bg-panel"></span>
          <span class="absolute top-[19px] left-2 h-[9px] w-10 rotate-7 rounded-[3px] border border-[#aeb8a9] bg-panel"></span>
          <span class="absolute top-8 left-2 h-[9px] w-10 -rotate-2 rounded-[3px] border border-[#aeb8a9] bg-panel"></span>
        </div>
        <h3 class="m-0 font-serif text-[20px] font-normal">Tu próxima lectura te espera.</h3>
        <p class="mt-[9px] mb-[19px] max-w-[360px] text-[11px] leading-[1.7] text-muted">
          Añade un EPUB, Markdown o texto plano. Nada se sube ni se sincroniza.
        </p>
        <button
          class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-[7px] rounded-[9px] border border-transparent bg-[#476d52] px-[15px] text-[11px] font-semibold text-white transition hover:-translate-y-px hover:bg-[#35583f]"
          onclick={onImportBook}
        >
          Añadir el primer libro
        </button>
      </div>
    {/if}
  </section>

  <footer class="mx-[3.2%] mt-12 flex items-center justify-between border-t border-line pt-[15px] text-[9px] text-muted max-[600px]:mx-0">
    <span class="flex items-center gap-[7px]">
      <span class="h-1.5 w-1.5 rounded-full bg-[#7a9c7d]"></span> Guardado en este dispositivo
    </span>
    <span class="max-[600px]:hidden">EPUB · Markdown · Texto plano</span>
  </footer>
</main>

{#if showDeleteDialog}
  <DeleteConfirmDialog count={selectedBookIds.length} onCancel={onCloseDeleteDialog} onConfirm={onConfirmDelete} />
{/if}