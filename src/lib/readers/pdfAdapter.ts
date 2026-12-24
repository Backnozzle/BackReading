import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { Annotation, ReaderTheme } from '../types'
import type { TextSelection } from './epubAdapter'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

export type PdfCallbacks = {
  pageMode: () => 'single' | 'double'
  getTheme: () => ReaderTheme
  isMousePan: () => boolean
  getAnnotations: () => Annotation[]
  initialPage?: number
  onProgress: (progress: {
    locatorValue: string
    progressPercent: number
    chapterLabel: string | null
  }) => void
  onSelection: (selection: TextSelection | null) => void
  onMetadata: (title: string | null, author: string | null) => void
}

function getCanvasFilter(theme: ReaderTheme): string {
  if (theme === 'sepia') return 'sepia(0.32) brightness(0.96) contrast(0.96)'
  if (theme === 'dark') return 'invert(0.88) hue-rotate(180deg) brightness(0.92)'
  return 'none'
}

export async function openPdf(
  container: HTMLElement,
  bytes: Uint8Array,
  callbacks: PdfCallbacks,
): Promise<{
  close: () => void
  goToPage: (page: number) => void
  setPageMode: (mode: 'single' | 'double') => void
  setTheme: (theme: ReaderTheme) => void
  refreshHighlights: () => void
}> {
  container.innerHTML = ''
  const data = bytes.slice()
  const loadingTask = pdfjsLib.getDocument({ data })
  const pdf = await loadingTask.promise
  const totalPages = pdf.numPages

  try {
    const metadata = await pdf.getMetadata()
    const info = metadata?.info as { Title?: string; Author?: string } | undefined
    if (info?.Title || info?.Author) {
      callbacks.onMetadata(info.Title?.trim() || null, info.Author?.trim() || null)
    }
  } catch {
    // Metadatos opcionales
  }

  let currentPage = Math.min(Math.max(1, callbacks.initialPage ?? 1), totalPages)
  let currentMode: 'single' | 'double' = callbacks.pageMode()
  let currentTheme: ReaderTheme = callbacks.getTheme()
  let isClosed = false

  const pagesWrapper = document.createElement('div')
  pagesWrapper.style.cssText =
    'display:flex; justify-content:center; align-items:flex-start; gap:24px; padding:24px; min-height:100%; box-sizing:border-box;'
  container.appendChild(pagesWrapper)

  const reportProgress = () => {
    const progressPercent = Math.round((currentPage / totalPages) * 100)
    callbacks.onProgress({
      locatorValue: JSON.stringify({ page: currentPage }),
      progressPercent,
      chapterLabel: `Página ${currentPage} de ${totalPages}`,
    })
  }

  const paintHighlightsForPage = (pageEl: HTMLElement, pageNum: number) => {
    const oldLayer = pageEl.querySelector('.pdf-highlight-layer')
    if (oldLayer) oldLayer.remove()

    const highlightLayer = document.createElement('div')
    highlightLayer.className = 'pdf-highlight-layer'
    highlightLayer.style.cssText = 'position:absolute; inset:0; pointer-events:none; z-index:2;'

    const pageAnnotations = callbacks.getAnnotations().filter((ann) => {
      try {
        const parsed = JSON.parse(ann.locatorValue) as { page?: number }
        return parsed.page === pageNum
      } catch {
        return false
      }
    })

    for (const ann of pageAnnotations) {
      try {
        const parsed = JSON.parse(ann.locatorValue) as {
          rects?: Array<{ x: number; y: number; w: number; h: number }>
        }
        if (!parsed.rects?.length) continue
        for (const r of parsed.rects) {
          const mark = document.createElement('div')
          mark.style.cssText = `position:absolute; left:${r.x * 100}%; top:${r.y * 100}%; width:${r.w * 100}%; height:${r.h * 100}%; background:${ann.color}; opacity:0.42; border-radius:2px; mix-blend-mode:multiply;`
          highlightLayer.appendChild(mark)
        }
      } catch {
        continue
      }
    }
    pageEl.appendChild(highlightLayer)
  }

  const renderPage = async (pageNum: number) => {
    const page = await pdf.getPage(pageNum)
    const baseViewport = page.getViewport({ scale: 1 })
    const availableHeight = Math.max(400, container.clientHeight - 48)
    const availableWidth =
      currentMode === 'double'
        ? Math.max(320, (container.clientWidth - 72) / 2)
        : Math.max(360, container.clientWidth - 48)

    const scale = Math.min(availableWidth / baseViewport.width, availableHeight / baseViewport.height, 2.2)
    const viewport = page.getViewport({ scale })
    const dpr = window.devicePixelRatio || 1

    const pageEl = document.createElement('div')
    pageEl.dataset.pageNumber = String(pageNum)
    pageEl.style.cssText = `position:relative; width:${viewport.width}px; height:${viewport.height}px; flex:0 0 auto; background:#fff; box-shadow:0 6px 24px rgba(0,0,0,0.12); overflow:hidden;`

    const canvas = document.createElement('canvas')
    canvas.width = Math.floor(viewport.width * dpr)
    canvas.height = Math.floor(viewport.height * dpr)
    canvas.style.cssText = `width:${viewport.width}px; height:${viewport.height}px; display:block; filter:${getCanvasFilter(currentTheme)};`
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      await page.render({ canvasContext: ctx, viewport, canvas }).promise
    }
    pageEl.appendChild(canvas)

    const textLayer = document.createElement('div')
    textLayer.className = 'pdf-text-layer'
    textLayer.style.cssText =
      'position:absolute; inset:0; overflow:hidden; line-height:1; user-select:text; -webkit-user-select:text; z-index:3;'
    const textContent = await page.getTextContent()
    for (const item of textContent.items) {
      if (!('str' in item) || !item.str.trim()) continue
      const tx = pdfjsLib.Util.transform(viewport.transform, item.transform)
      const fontHeight = Math.hypot(tx[2], tx[3])
      const span = document.createElement('span')
      span.textContent = item.str
      span.style.cssText = `position:absolute; left:${tx[4]}px; top:${tx[5] - fontHeight}px; font-size:${fontHeight}px; font-family:sans-serif; color:transparent; white-space:pre; cursor:text; transform-origin:0% 0%;`
      textLayer.appendChild(span)
    }
    pageEl.appendChild(textLayer)

    paintHighlightsForPage(pageEl, pageNum)
    return pageEl
  }

  const renderCurrent = async () => {
    if (isClosed) return
    pagesWrapper.innerHTML = ''
    const pagesToShow =
      currentMode === 'double' && currentPage < totalPages ? [currentPage, currentPage + 1] : [currentPage]
    for (const num of pagesToShow) {
      const el = await renderPage(num)
      if (isClosed) return
      pagesWrapper.appendChild(el)
    }
    reportProgress()
  }

  const goToPage = (page: number) => {
    const clamped = Math.min(Math.max(1, page), totalPages)
    if (clamped === currentPage) return
    currentPage = clamped
    void renderCurrent()
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const step = currentMode === 'double' ? 2 : 1
    if (['ArrowRight', 'PageDown', ' '].includes(event.key)) {
      event.preventDefault()
      goToPage(currentPage + step)
    } else if (['ArrowLeft', 'PageUp'].includes(event.key)) {
      event.preventDefault()
      goToPage(currentPage - step)
    } else if (event.key === 'Home') {
      event.preventDefault()
      goToPage(1)
    } else if (event.key === 'End') {
      event.preventDefault()
      goToPage(totalPages)
    }
  }

  const onPointerUpSelection = () => {
    if (callbacks.isMousePan()) return
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed) {
      callbacks.onSelection(null)
      return
    }
    const text = selection.toString().trim()
    if (!text) {
      callbacks.onSelection(null)
      return
    }

    const range = selection.getRangeAt(0)
    const node = range.commonAncestorContainer
    const el = node instanceof HTMLElement ? node : node.parentElement
    const pageEl = el?.closest<HTMLElement>('[data-page-number]')
    const pageNum = pageEl ? Number(pageEl.dataset.pageNumber) : currentPage

    let rects: Array<{ x: number; y: number; w: number; h: number }> = []
    if (pageEl) {
      const pageRect = pageEl.getBoundingClientRect()
      rects = Array.from(range.getClientRects())
        .filter((r) => r.width > 1 && r.height > 1)
        .map((r) => ({
          x: (r.left - pageRect.left) / pageRect.width,
          y: (r.top - pageRect.top) / pageRect.height,
          w: r.width / pageRect.width,
          h: r.height / pageRect.height,
        }))
    }

    callbacks.onSelection({
      locatorValue: JSON.stringify({ page: pageNum, quote: text.slice(0, 120), rects }),
      highlightedText: text,
      contextBefore: '',
      contextAfter: '',
      chapterLabel: `Página ${pageNum} de ${totalPages}`,
    })
  }

  // Arrastre con la "manito"
  let dragStart: { x: number; y: number; scrollLeft: number; scrollTop: number } | null = null
  const onPanDown = (event: PointerEvent) => {
    if (!callbacks.isMousePan() || event.button !== 0) return
    dragStart = {
      x: event.clientX,
      y: event.clientY,
      scrollLeft: container.scrollLeft,
      scrollTop: container.scrollTop,
    }
    container.style.cursor = 'grabbing'
    event.preventDefault()
  }
  const onPanMove = (event: PointerEvent) => {
    if (!dragStart) return
    container.scrollLeft = dragStart.scrollLeft - (event.clientX - dragStart.x)
    container.scrollTop = dragStart.scrollTop - (event.clientY - dragStart.y)
  }
  const onPanUp = () => {
    if (!dragStart) return
    dragStart = null
    container.style.cursor = callbacks.isMousePan() ? 'grab' : 'default'
  }

  document.addEventListener('keydown', onKeyDown)
  container.addEventListener('pointerup', onPointerUpSelection)
  container.addEventListener('pointerdown', onPanDown)
  window.addEventListener('pointermove', onPanMove)
  window.addEventListener('pointerup', onPanUp)

  await renderCurrent()

  return {
    close: () => {
      isClosed = true
      document.removeEventListener('keydown', onKeyDown)
      container.removeEventListener('pointerup', onPointerUpSelection)
      container.removeEventListener('pointerdown', onPanDown)
      window.removeEventListener('pointermove', onPanMove)
      window.removeEventListener('pointerup', onPanUp)
      void loadingTask.destroy()
      container.innerHTML = ''
    },
    goToPage,
    setPageMode: (mode: 'single' | 'double') => {
      if (mode === currentMode) return
      currentMode = mode
      void renderCurrent()
    },
    setTheme: (nextTheme: ReaderTheme) => {
      currentTheme = nextTheme
      const filter = getCanvasFilter(nextTheme)
      for (const canvas of pagesWrapper.querySelectorAll('canvas')) {
        canvas.style.filter = filter
      }
    },
    refreshHighlights: () => {
      for (const pageEl of pagesWrapper.querySelectorAll<HTMLElement>('[data-page-number]')) {
        const num = Number(pageEl.dataset.pageNumber)
        if (!Number.isNaN(num)) paintHighlightsForPage(pageEl, num)
      }
    },
  }
}