<script lang="ts">
  import { ArrowUpRight, Maximize, Minimize } from '@lucide/svelte'
  import type { Book, ReaderTheme } from '../../types'

  type Props = {
    theme: ReaderTheme
    activeBook: Book | null
    isFullscreen: boolean
    onReturnToLibrary: () => void
    onCreateBackup: () => void
    onImportBook: () => void
    onToggleFullscreen: () => void
  }

  let {
    theme,
    activeBook,
    isFullscreen,
    onReturnToLibrary,
    onCreateBackup,
    onImportBook,
    onToggleFullscreen,
  }: Props = $props()
</script>

<header
  class="grid h-[72px] grid-cols-[1fr_minmax(180px,1fr)_1fr] items-center border-b border-line bg-panel px-[42px] max-[850px]:grid-cols-2 max-[850px]:px-5"
>
  <button
    class="flex w-fit cursor-pointer items-center gap-2.5 border-0 bg-transparent p-0 text-[15px] font-bold tracking-[-0.04em]"
    onclick={onReturnToLibrary}
    aria-label="Volver a la biblioteca"
  >
    <img
      class="h-[30px] w-[30px] object-contain {theme === 'dark' ? 'invert' : ''}"
      src={theme === 'dark' ? '/libro-oscuro.png' : '/libro-claro.png'}
      alt=""
    />
    <span>backreading</span>
  </button>

  {#if activeBook}
    <div
      class="flex min-w-0 flex-col items-center justify-center gap-0.5 max-[850px]:col-start-2 max-[850px]:row-start-1 max-[850px]:items-end max-[850px]:justify-self-end max-[850px]:pr-[94px]"
    >
      <span class="max-w-[320px] truncate text-[13px] font-semibold">{activeBook.title}</span>
      <span class="text-[11px] text-muted">{activeBook.author ?? activeBook.format.toUpperCase()}</span>
    </div>
  {:else}
    <div class="justify-self-center text-[11px] tracking-[0.02em] text-muted max-[850px]:hidden">
      Un lugar tranquilo para leer.
    </div>
  {/if}

  <div class="flex items-center justify-end gap-3 max-[850px]:absolute max-[850px]:right-4">
    <button
      class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-[7px] rounded-[9px] border border-transparent bg-transparent px-[15px] text-[11px] font-semibold text-muted transition hover:bg-soft hover:text-ink"
      title="Crear una copia local de tus datos"
      onclick={onCreateBackup}
    >
      <ArrowUpRight size={14} class="shrink-0" aria-hidden="true" /> Crear respaldo
    </button>

    {#if activeBook}
      <button
        class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-[7px] rounded-[9px] border border-transparent bg-[#476d52] px-[15px] text-[11px] font-semibold text-white transition hover:-translate-y-px hover:bg-[#35583f] max-[850px]:hidden {theme === 'dark' ? '!bg-[#a4c4a7] !text-[#172019]' : ''}"
        onclick={onImportBook}
      >
        Añadir libro
      </button>
    {/if}

    <button
      class="inline-grid h-[34px] w-[34px] cursor-pointer place-items-center rounded-[9px] border border-transparent bg-transparent text-[17px] text-muted transition hover:bg-soft hover:text-ink"
      onclick={onToggleFullscreen}
      aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Entrar en pantalla completa'}
      title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
    >
      {#if isFullscreen}
        <Minimize size={16} aria-hidden="true" />
      {:else}
        <Maximize size={16} aria-hidden="true" />
      {/if}
    </button>
  </div>
</header>