<script lang="ts">
  import { Highlighter } from '@lucide/svelte'
  import { HIGHLIGHT_COLORS } from '../../constants/reader'
  import type { TextSelection } from '../../readers/epubAdapter'

  type Props = {
    selectedText: TextSelection
    highlightColor: string
    onSelectColor: (color: string) => void
    onSave: () => void
  }

  let { selectedText, highlightColor, onSelectColor, onSave }: Props = $props()
</script>

<div class="flex items-center justify-between gap-[18px] border-t border-line bg-panel px-[22px] py-[13px] max-[600px]:flex-col max-[600px]:items-start">
  <div class="min-w-0 max-[600px]:w-full">
    <span class="text-[9px] font-bold tracking-[0.16em] text-muted">FRAGMENTO SELECCIONADO</span>
    <p class="mt-1 mb-0.5 truncate font-serif text-[12px]">“{selectedText.highlightedText}”</p>
    {#if selectedText.chapterLabel}<span class="text-[9px] text-muted">{selectedText.chapterLabel}</span>{/if}
  </div>

  <div class="flex flex-wrap items-center justify-end gap-[13px] max-[600px]:w-full max-[600px]:justify-between">
    <div class="flex items-center gap-[7px]" role="group" aria-label="Color del subrayado">
      {#each HIGHLIGHT_COLORS as color (color.value)}
        <button
          class="h-[18px] w-[18px] cursor-pointer rounded-full border-2 border-panel p-0 transition hover:scale-[1.12] {highlightColor === color.value ? 'shadow-[0_0_0_2px_var(--accent)]' : 'shadow-[0_0_0_1px_var(--line)]'}"
          style={`background-color: ${color.value}`}
          onclick={() => onSelectColor(color.value)}
          aria-label={color.name}
          aria-pressed={highlightColor === color.value}
          title={color.name}
        ></button>
      {/each}
    </div>
    <button
      class="inline-flex min-h-9 shrink-0 cursor-pointer items-center justify-center gap-[7px] rounded-[9px] border border-transparent bg-[#476d52] px-[15px] text-[11px] font-semibold text-white transition hover:-translate-y-px hover:bg-[#35583f] max-[600px]:self-end"
      onclick={onSave}
    >
      <Highlighter size={14} class="shrink-0" aria-hidden="true" /> Guardar subrayado
    </button>
  </div>
</div>