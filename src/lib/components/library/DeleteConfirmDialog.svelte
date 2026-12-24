<script lang="ts">
  import { Trash2 } from '@lucide/svelte'

  type Props = {
    count: number
    onCancel: () => void
    onConfirm: () => void
  }

  let { count, onCancel, onConfirm }: Props = $props()
</script>

<div class="fixed inset-0 z-10 grid place-items-center bg-[#101510]/50 p-6 backdrop-blur-[3px]">
  <div
    class="w-[min(100%,430px)] rounded-[15px] border border-line bg-panel p-[27px] text-ink shadow-[0_20px_70px_rgba(0,0,0,0.2)]"
    role="dialog"
    aria-modal="true"
    aria-labelledby="delete-title"
    tabindex="-1"
  >
    <span class="text-[9px] font-bold tracking-[0.16em] text-muted">CONFIRMAR ACCIÓN</span>
    <h2 id="delete-title" class="my-2.5 font-serif text-[25px] font-normal">
      ¿Eliminar {count} {count === 1 ? 'libro' : 'libros'}?
    </h2>
    <p class="text-[12px] leading-[1.7] text-muted">
      También se borrarán los libros copiados a la biblioteca y sus notas. Los archivos vinculados originales se
      conservarán.
    </p>
    <div class="mt-[21px] flex justify-end gap-[9px]">
      <button
        class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-[7px] rounded-[9px] border border-transparent bg-transparent px-[15px] text-[11px] font-semibold text-muted transition hover:bg-soft hover:text-ink"
        onclick={onCancel}
      >
        Conservar
      </button>
      <button
        class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-[7px] rounded-[9px] border border-transparent bg-[#a44d3b] px-[15px] text-[11px] font-semibold text-white transition hover:bg-[#873e30]"
        onclick={onConfirm}
      >
        <Trash2 size={14} class="shrink-0" aria-hidden="true" /> Eliminar selección
      </button>
    </div>
  </div>
</div>