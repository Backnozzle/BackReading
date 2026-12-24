<script lang="ts">
  import { NotebookText } from '@lucide/svelte'
  import type { Annotation } from '../../types'

  type Props = {
    annotations: Annotation[]
    onJump: (annotation: Annotation) => void
    onSaveNote: (annotation: Annotation) => void
    onRemove: (annotation: Annotation) => void
  }

  let { annotations, onJump, onSaveNote, onRemove }: Props = $props()
</script>

<aside
  class="min-w-0 overflow-auto border-l border-line bg-panel px-[17px] py-6 max-[850px]:absolute max-[850px]:top-[124px] max-[850px]:right-0 max-[850px]:bottom-0 max-[850px]:z-[3] max-[850px]:w-[min(300px,85vw)] max-[850px]:shadow-[-8px_0_30px_rgba(24,32,25,0.094)]"
>
  <div class="flex items-center justify-between px-0.5 pb-[17px]">
    <div>
      <span class="text-[9px] font-bold tracking-[0.16em] text-muted">TUS ANOTACIONES</span>
      <h2 class="mt-[5px] font-serif text-[21px] font-normal tracking-[-0.04em]">Cuaderno</h2>
    </div>
    <span class="grid h-[21px] min-w-[21px] place-items-center rounded-[7px] bg-soft text-[9px] text-muted">
      {annotations.length}
    </span>
  </div>

  {#if annotations.length}
    <div class="flex flex-col gap-[11px]">
      {#each annotations as annotation (annotation.id)}
        <article class="rounded-[10px] border border-line bg-panel px-[13px] pt-[13px] pb-2.5 shadow-[0_3px_12px_rgba(36,43,38,0.03)]">
          <button
            class="relative block w-full cursor-pointer border-0 bg-transparent pl-[13px] text-left font-serif text-[12px] leading-[1.65] text-ink transition hover:text-accent"
            onclick={() => onJump(annotation)}
            title="Volver al fragmento subrayado"
          >
            <span class="absolute left-0 text-[19px] leading-none text-[#b69a67]">“</span>{annotation.highlightedText}
          </button>
          {#if annotation.chapterLabel}
            <span class="mt-[7px] mb-2 ml-[13px] block text-[8px] text-muted">{annotation.chapterLabel}</span>
          {/if}
          <textarea
            class="min-h-[54px] w-full resize-y rounded-[7px] border border-transparent bg-soft px-[9px] py-2 font-sans text-[10px] leading-[1.55] text-ink placeholder:text-muted focus:border-line focus:outline-none"
            placeholder="Añade una idea…"
            rows="3"
            bind:value={annotation.noteMarkdown}
            onblur={() => onSaveNote(annotation)}
            aria-label="Nota para el fragmento subrayado"
          ></textarea>
          <div class="mt-1.5 flex items-center justify-between">
            <span class="text-[8px] text-muted">Guardado localmente</span>
            <button
              class="cursor-pointer border-0 bg-transparent p-[3px] text-[8px] text-muted transition hover:text-[#a44d3b]"
              onclick={() => onRemove(annotation)}
            >
              Eliminar
            </button>
          </div>
        </article>
      {/each}
    </div>
  {:else}
    <div class="flex min-h-[220px] flex-col items-center justify-center p-6 text-center">
      <div class="mb-[9px] text-[25px] text-[#b69a67]"><NotebookText size={25} aria-hidden="true" /></div>
      <h3 class="m-0 font-serif text-[18px] font-normal">Deja una nota.</h3>
      <p class="my-2 max-w-[190px] text-[10px] leading-[1.65] text-muted">
        Selecciona un fragmento y guárdalo aquí con tus ideas.
      </p>
    </div>
  {/if}
</aside>