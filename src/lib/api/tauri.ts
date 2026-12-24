import { invoke } from '@tauri-apps/api/core'
import type { Annotation, Book } from '../types'

export const api = {
  listBooks: () => invoke<Book[]>('list_books'),
  readBookCover: (bookId: string) => invoke<Uint8Array>('read_book_cover', { bookId }),
  saveCustomBookCover: (bookId: string, sourcePath: string) =>
    invoke('save_custom_book_cover', { bookId, sourcePath }),
  saveBookCover: (bookId: string, bytes: number[], mediaType: string) =>
    invoke('save_book_cover', { bookId, bytes, mediaType }),
  importBook: (sourcePath: string, copyIntoLibrary: boolean) =>
    invoke<Book>('import_book', { sourcePath, copyIntoLibrary }),
  deleteBooks: (bookIds: string[]) => invoke<number>('delete_books', { bookIds }),
  relinkBook: (bookId: string, sourcePath: string) =>
    invoke<Book>('relink_book', { bookId, sourcePath }),
  readBookBytes: (bookId: string) => invoke<Uint8Array>('read_book_bytes', { bookId }),
  updateBookMetadata: (bookId: string, title: string, author: string | null) =>
    invoke('update_book_metadata', { bookId, title, author }),
  saveProgress: (bookId: string, locatorType: string, locatorValue: string, progressPercent: number) =>
    invoke('save_progress', { bookId, locatorType, locatorValue, progressPercent }),
  listAnnotations: (bookId: string) => invoke<Annotation[]>('list_annotations', { bookId }),
  saveAnnotation: (payload: {
    bookId: string
    locatorType: string
    locatorValue: string
    chapterLabel: string | null
    highlightedText: string
    contextBefore: string
    contextAfter: string
    color: string
  }) => invoke<Annotation>('save_annotation', payload),
  updateAnnotationNote: (annotationId: string, noteMarkdown: string) =>
    invoke('update_annotation_note', { annotationId, noteMarkdown }),
  deleteAnnotation: (annotationId: string) => invoke('delete_annotation', { annotationId }),
  exportBookNotes: (bookId: string, destination: string) =>
    invoke('export_book_notes', { bookId, destination }),
  backupDatabase: () => invoke<string>('backup_database'),
}