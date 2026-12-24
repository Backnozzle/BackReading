export type Book = {
  id: string
  title: string
  author: string | null
  filePath: string
  coverPath: string | null
  storageMode: 'copied' | 'linked'
  isMissing: boolean
  format: 'epub' | 'pdf' | 'md' | 'txt'
  currentLocator: string | null
  progressPercent: number
}

export type Annotation = {
  id: string
  bookId: string
  locatorType: string
  locatorValue: string
  chapterLabel: string | null
  highlightedText: string
  noteMarkdown: string | null
  color: string
}

export type TocItem = {
  label: string
  href: string
  subitems?: TocItem[]
}

export type ReaderTheme = 'light' | 'sepia' | 'dark'
export type PageMode = 'single' | 'double'