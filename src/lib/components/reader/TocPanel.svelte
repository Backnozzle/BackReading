<script lang="ts">
  import { Minus, Plus } from '@lucide/svelte'
  import type { TocItem } from '../../types'

  type Props = {
    toc: TocItem[]
    tocExpanded: Record<string, boolean>
    currentChapterLabel: string
    onNavigate: (item: TocItem) => void
    onToggleExpand: (item: TocItem) => void
  }

  let { toc, tocExpanded, currentChapterLabel, onNavigate, onToggleExpand }: Props = $props()

  function visibleToc(items: TocItem[], depth = 0): Array<TocItem & { depth: number }> {
    return items.flatMap((item) => [
      { ...item, depth },
      ...(tocExpanded[item.href] ? visibleToc(item.subitems ?? [], depth + 1) : []),
    ])
  }
</script>

<aside
  class="min-w-0 overflow-auto border-r border-line bg-panel px-4 py-6 max-[850px]:absolute max-[850px]:top-[124px] max-[850px]:bottom-0 max-[850px]:left-0 max-[850px]:z-[3] max-[850px]:w-[min(300px,85vw)] max-[850px]:shadow-[8px_0_30px_rgba(24,32,25,0.094)]"
>
  <div class="flex items-start justify-between px-2 pb-[15px]">
    <span class="text-[9px] font-bold tracking-[0.16em] text-muted">ÍNDICE</span>
    <span class="grid h-[21px] min-w-[21px] place-items-center rounded-[7px] bg-soft text-[9px] text-muted">
      {visibleToc(toc).length}
    </span>
  </div>

  {#if toc.length}
    <nav class="flex flex-col gap-[3px]" aria-label="Índice">
      {#each visibleToc(toc) as item (item.href)}
        <div class="flex min-w-0 items-center rounded-[7px]" style={`padding-left: ${item.depth * 13}px`}>
          <button
            class="min-h-[34px] w-0 flex-1 cursor-pointer truncate rounded-[7px] border-0 py-[7px] pr-1.5 pl-2 text-left text-[10px] transition hover:bg-soft hover:text-ink {currentChapterLabel === item.label ? 'bg-soft font-bold text-accent' : 'bg-transparent text-muted'}"
            onclick={() => onNavigate(item)}
            title={`Ir a ${item.label}`}
          >
            <span>{item.label}</span>
          </button>
          {#if item.subitems?.length}
            <button
              class="h-[27px] flex-[0_0_27px] cursor-pointer rounded-[6px] border-0 bg-transparent text-[15px] text-muted transition hover:bg-soft hover:text-ink"
              aria-label={tocExpanded[item.href] ? `Contraer ${item.label}` : `Expandir ${item.label}`}
              aria-expanded={tocExpanded[item.href] ?? false}
              onclick={() => onToggleExpand(item)}
            >
              {#if tocExpanded[item.href]}
                <Minus size={13} aria-hidden="true" />
              {:else}
                <Plus size={13} aria-hidden="true" />
              {/if}
            </button>
          {/if}
        </div>
      {/each}
    </nav>
  {:else}
    <div class="px-2 py-2.5 text-[10px] leading-[1.7] text-muted">
      Este archivo no contiene un índice de capítulos.
    </div>
  {/if}
</aside>