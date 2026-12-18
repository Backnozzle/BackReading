mod db;
mod files;

use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{Manager, State};
use uuid::Uuid;

struct AppState {
    connection: Mutex<Connection>,
    database_path: PathBuf,
    data_dir: PathBuf,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Book {
    id: String,
    title: String,
    author: Option<String>,
    file_path: String,
    storage_mode: String,
    is_missing: bool,
    cover_path: Option<String>,
    format: String,
    locator_type: String,
    locator_version: i64,
    current_locator: Option<String>,
    progress_percent: f64,
    last_read_at: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Annotation {
    id: String,
    book_id: String,
    locator_type: String,
    locator_version: i64,
    locator_value: String,
    chapter_label: Option<String>,
    highlighted_text: String,
    context_before: Option<String>,
    context_after: Option<String>,
    note_markdown: Option<String>,
    color: String,
    created_at: String,
}

fn lock_connection(state: &AppState) -> Result<std::sync::MutexGuard<'_, Connection>, String> {
    state
        .connection
        .lock()
        .map_err(|_| "No se pudo acceder a la base de datos".to_string())
}

fn map_book(row: &rusqlite::Row<'_>) -> rusqlite::Result<Book> {
    Ok(Book {
        id: row.get("id")?,
        title: row.get("title")?,
        author: row.get("author")?,
        file_path: row.get("file_path")?,
        storage_mode: row.get("storage_mode")?,
        is_missing: row.get::<_, i64>("is_missing")? != 0,
        cover_path: row.get("cover_path")?,
        format: row.get("format")?,
        locator_type: row.get("locator_type")?,
        locator_version: row.get("locator_version")?,
        current_locator: row.get("current_locator")?,
        progress_percent: row.get("progress_percent")?,
        last_read_at: row.get("last_read_at")?,
    })
}

fn map_annotation(row: &rusqlite::Row<'_>) -> rusqlite::Result<Annotation> {
    Ok(Annotation {
        id: row.get("id")?,
        book_id: row.get("book_id")?,
        locator_type: row.get("locator_type")?,
        locator_version: row.get("locator_version")?,
        locator_value: row.get("locator_value")?,
        chapter_label: row.get("chapter_label")?,
        highlighted_text: row.get("highlighted_text")?,
        context_before: row.get("context_before")?,
        context_after: row.get("context_after")?,
        note_markdown: row.get("note_markdown")?,
        color: row.get("color")?,
        created_at: row.get("created_at")?,
    })
}

#[tauri::command]
fn list_books(state: State<'_, AppState>) -> Result<Vec<Book>, String> {
    let connection = lock_connection(&state)?;
    let mut statement = connection
        .prepare("SELECT * FROM books ORDER BY COALESCE(last_read_at, created_at) DESC")
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map([], map_book)
        .map_err(|error| error.to_string())?;
    let mut books = rows
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())?;

    for book in &mut books {
        let missing = !Path::new(&book.file_path).is_file();
        if book.is_missing != missing {
            connection
                .execute(
                    "UPDATE books SET is_missing = ?1 WHERE id = ?2",
                    params![i64::from(missing), book.id],
                )
                .map_err(|error| error.to_string())?;
            book.is_missing = missing;
        }
    }
    Ok(books)
}

#[tauri::command]
async fn import_book(
    state: State<'_, AppState>,
    source_path: String,
    copy_into_library: bool,
) -> Result<Book, String> {
    let id = Uuid::new_v4().to_string();
    let library_dir = state.data_dir.join("books");
    let copy_id = id.clone();
    let prepared = tauri::async_runtime::spawn_blocking(move || {
        files::prepare_book(&source_path, copy_into_library, &library_dir, &copy_id)
    })
    .await
    .map_err(|error| error.to_string())??;
    let storage_mode = if copy_into_library {
        "copied"
    } else {
        "linked"
    };
    let connection = lock_connection(&state)?;
    let result = connection.execute(
        "INSERT INTO books (id, title, file_path, storage_mode, format) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![id, prepared.title, prepared.path.to_string_lossy(), storage_mode, prepared.format],
    );
    if let Err(error) = result {
        if copy_into_library {
            let _ = std::fs::remove_file(prepared.path);
        }
        return Err(error.to_string());
    }
    connection
        .query_row("SELECT * FROM books WHERE id = ?1", [&id], map_book)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn relink_book(
    state: State<'_, AppState>,
    book_id: String,
    source_path: String,
) -> Result<Book, String> {
    let path = Path::new(&source_path)
        .canonicalize()
        .map_err(|error| error.to_string())?;
    if !path.is_file() {
        return Err("La ruta seleccionada no es un archivo válido".to_string());
    }
    let extension = path
        .extension()
        .and_then(|value| value.to_str())
        .map(str::to_ascii_lowercase)
        .ok_or_else(|| "El archivo seleccionado no tiene una extensión compatible".to_string())?;
    let connection = lock_connection(&state)?;
    let expected_format: String = connection
        .query_row(
            "SELECT format FROM books WHERE id = ?1",
            [&book_id],
            |row| row.get(0),
        )
        .map_err(|error| error.to_string())?;
    if extension != expected_format {
        return Err("El archivo de reemplazo debe tener el mismo formato".to_string());
    }
    connection
        .execute(
            "UPDATE books SET file_path = ?1, storage_mode = 'linked', is_missing = 0 WHERE id = ?2",
            params![path.to_string_lossy(), book_id],
        )
        .map_err(|error| error.to_string())?;
    connection
        .query_row("SELECT * FROM books WHERE id = ?1", [&book_id], map_book)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn delete_books(state: State<'_, AppState>, book_ids: Vec<String>) -> Result<usize, String> {
    let mut connection = lock_connection(&state)?;
    let transaction = connection
        .transaction()
        .map_err(|error| error.to_string())?;
    let mut owned_files = Vec::new();
    let mut deleted = 0;

    for book_id in book_ids {
        let record = transaction
            .query_row(
                "SELECT file_path, storage_mode, cover_path FROM books WHERE id = ?1",
                [&book_id],
                |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, Option<String>>(2)?,
                    ))
                },
            )
            .optional()
            .map_err(|error| error.to_string())?;
        let Some((file_path, storage_mode, cover_path)) = record else {
            continue;
        };
        transaction
            .execute("DELETE FROM books WHERE id = ?1", [&book_id])
            .map_err(|error| error.to_string())?;
        if storage_mode == "copied" {
            owned_files.push((Some(file_path), cover_path));
        } else {
            owned_files.push((None, cover_path));
        }
        deleted += 1;
    }

    transaction.commit().map_err(|error| error.to_string())?;

    let library_dir = state.data_dir.join("books");
    let cover_dir = state.data_dir.join("covers");
    for (book_path, cover_path) in owned_files {
        remove_owned_file(book_path.as_deref(), &library_dir);
        remove_owned_file(cover_path.as_deref(), &cover_dir);
    }
    Ok(deleted)
}

fn remove_owned_file(file_path: Option<&str>, owner_directory: &Path) {
    let (Some(file_path), Ok(owner_directory)) = (file_path, owner_directory.canonicalize()) else {
        return;
    };
    let file_path = Path::new(file_path);
    if file_path
        .canonicalize()
        .is_ok_and(|canonical_path| canonical_path.starts_with(&owner_directory))
    {
        let _ = std::fs::remove_file(file_path);
    }
}

#[tauri::command]
async fn read_book_bytes(
    state: State<'_, AppState>,
    book_id: String,
) -> Result<tauri::ipc::Response, String> {
    let path: String = {
        let connection = lock_connection(&state)?;
        connection
            .query_row(
                "SELECT file_path FROM books WHERE id = ?1",
                [&book_id],
                |row| row.get(0),
            )
            .map_err(|error| error.to_string())?
    };
    tauri::async_runtime::spawn_blocking(move || files::read_book(Path::new(&path)))
        .await
        .map_err(|error| error.to_string())?
        .map(tauri::ipc::Response::new)
}

#[tauri::command]
async fn save_book_cover(
    state: State<'_, AppState>,
    book_id: String,
    bytes: Vec<u8>,
    media_type: String,
) -> Result<(), String> {
    let cover_dir = state.data_dir.join("covers");
    let file_id = book_id.clone();
    let path = tauri::async_runtime::spawn_blocking(move || {
        files::write_cover(&cover_dir, &file_id, &bytes, &media_type)
    })
    .await
    .map_err(|error| error.to_string())??;
    let connection = lock_connection(&state)?;
    connection
        .execute(
            "UPDATE books SET cover_path = ?1 WHERE id = ?2",
            params![path.to_string_lossy(), book_id],
        )
        .map(|_| ())
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn save_custom_book_cover(
    state: State<'_, AppState>,
    book_id: String,
    source_path: String,
) -> Result<(), String> {
    let cover_dir = state.data_dir.join("covers");
    let file_id = book_id.clone();
    let path = tauri::async_runtime::spawn_blocking(move || {
        let (bytes, media_type) = files::read_cover_image(&source_path)?;
        files::write_cover(&cover_dir, &file_id, &bytes, media_type)
    })
    .await
    .map_err(|error| error.to_string())??;
    let connection = lock_connection(&state)?;
    connection
        .execute(
            "UPDATE books SET cover_path = ?1 WHERE id = ?2",
            params![path.to_string_lossy(), book_id],
        )
        .map(|_| ())
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn read_book_cover(
    state: State<'_, AppState>,
    book_id: String,
) -> Result<tauri::ipc::Response, String> {
    let path: Option<String> = {
        let connection = lock_connection(&state)?;
        connection
            .query_row(
                "SELECT cover_path FROM books WHERE id = ?1",
                [&book_id],
                |row| row.get(0),
            )
            .map_err(|error| error.to_string())?
    };
    let path = path.ok_or_else(|| "Este libro no tiene una portada guardada".to_string())?;
    tauri::async_runtime::spawn_blocking(move || std::fs::read(path))
        .await
        .map_err(|error| error.to_string())?
        .map(tauri::ipc::Response::new)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn update_book_metadata(
    state: State<'_, AppState>,
    book_id: String,
    title: String,
    author: Option<String>,
) -> Result<(), String> {
    let connection = lock_connection(&state)?;
    connection
        .execute(
            "UPDATE books SET title = ?1, author = ?2 WHERE id = ?3",
            params![title.trim(), author, book_id],
        )
        .map(|_| ())
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn save_progress(
    state: State<'_, AppState>,
    book_id: String,
    locator_type: String,
    locator_value: String,
    progress_percent: f64,
) -> Result<(), String> {
    let connection = lock_connection(&state)?;
    connection
        .execute(
            "UPDATE books SET locator_type = ?1, current_locator = ?2, progress_percent = ?3, last_read_at = CURRENT_TIMESTAMP WHERE id = ?4",
            params![locator_type, locator_value, progress_percent.clamp(0.0, 100.0), book_id],
        )
        .map(|_| ())
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn list_annotations(
    state: State<'_, AppState>,
    book_id: String,
) -> Result<Vec<Annotation>, String> {
    let connection = lock_connection(&state)?;
    let mut statement = connection
        .prepare("SELECT * FROM annotations WHERE book_id = ?1 ORDER BY created_at ASC")
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map([book_id], map_annotation)
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn save_annotation(
    state: State<'_, AppState>,
    book_id: String,
    locator_type: String,
    locator_value: String,
    chapter_label: Option<String>,
    highlighted_text: String,
    context_before: Option<String>,
    context_after: Option<String>,
    color: String,
) -> Result<Annotation, String> {
    if highlighted_text.trim().is_empty() || locator_value.trim().is_empty() {
        return Err("La anotación necesita un fragmento seleccionado y su ubicación".to_string());
    }
    if ![
        "#f0a2a2", "#9dc8ef", "#edaed0", "#f2d879", "#c4afe8", "#a8d7ad",
    ]
    .contains(&color.as_str())
    {
        return Err("El color del subrayado no es válido".to_string());
    }
    let id = Uuid::new_v4().to_string();
    let connection = lock_connection(&state)?;
    connection
        .execute(
            "INSERT INTO annotations (id, book_id, locator_type, locator_value, chapter_label, highlighted_text, context_before, context_after, color) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![id, book_id, locator_type, locator_value, chapter_label, highlighted_text, context_before, context_after, color],
        )
        .map_err(|error| error.to_string())?;
    connection
        .query_row(
            "SELECT * FROM annotations WHERE id = ?1",
            [&id],
            map_annotation,
        )
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn update_annotation_note(
    state: State<'_, AppState>,
    annotation_id: String,
    note_markdown: String,
) -> Result<(), String> {
    let connection = lock_connection(&state)?;
    connection
        .execute(
            "UPDATE annotations SET note_markdown = ?1 WHERE id = ?2",
            params![note_markdown, annotation_id],
        )
        .map(|_| ())
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn delete_annotation(state: State<'_, AppState>, annotation_id: String) -> Result<(), String> {
    let connection = lock_connection(&state)?;
    connection
        .execute("DELETE FROM annotations WHERE id = ?1", [&annotation_id])
        .map(|_| ())
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn backup_database(state: State<'_, AppState>) -> Result<String, String> {
    let database_path = state.database_path.clone();
    let data_dir = state.data_dir.clone();
    tauri::async_runtime::spawn_blocking(move || db::create_backup(&database_path, &data_dir))
        .await
        .map_err(|error| error.to_string())?
        .map(|path| path.to_string_lossy().to_string())
}

#[tauri::command]
fn export_book_notes(
    state: State<'_, AppState>,
    book_id: String,
    destination: String,
) -> Result<(), String> {
    let connection = lock_connection(&state)?;
    let title: String = connection
        .query_row("SELECT title FROM books WHERE id = ?1", [&book_id], |row| {
            row.get(0)
        })
        .map_err(|error| error.to_string())?;
    let mut statement = connection
        .prepare("SELECT chapter_label, highlighted_text, note_markdown, created_at FROM annotations WHERE book_id = ?1 ORDER BY created_at ASC")
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map([book_id], |row| {
            Ok((
                row.get::<_, Option<String>>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, Option<String>>(2)?,
                row.get::<_, String>(3)?,
            ))
        })
        .map_err(|error| error.to_string())?;
    let mut markdown = format!("# {}\n\n", title.replace('\n', " "));
    for row in rows {
        let (chapter, quote, note, created_at) = row.map_err(|error| error.to_string())?;
        markdown.push_str(&format!(
            "## {}\n\n> {}\n\n",
            chapter.unwrap_or_else(|| "Subrayado".to_string()),
            quote.replace('\n', "\n> ")
        ));
        if let Some(note) = note.filter(|value| !value.trim().is_empty()) {
            markdown.push_str(&format!("{}\n\n", note));
        }
        markdown.push_str(&format!("*{}*\n\n---\n\n", created_at));
    }
    files::write_export(&destination, &markdown)
}

fn setup_state(data_dir: &Path) -> Result<AppState, String> {
    std::fs::create_dir_all(data_dir).map_err(|error| error.to_string())?;
    let database_path = data_dir.join("library.db");
    let connection = db::open_database(&database_path)?;
    Ok(AppState {
        connection: Mutex::new(connection),
        database_path,
        data_dir: data_dir.to_path_buf(),
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            app.manage(setup_state(&data_dir).map_err(std::io::Error::other)?);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_books,
            import_book,
            relink_book,
            delete_books,
            read_book_bytes,
            save_book_cover,
            save_custom_book_cover,
            read_book_cover,
            update_book_metadata,
            save_progress,
            list_annotations,
            save_annotation,
            update_annotation_note,
            delete_annotation,
            backup_database,
            export_book_notes
        ])
        .on_window_event(|window, event| {
            if matches!(event, tauri::WindowEvent::CloseRequested { .. }) {
                let state = window.state::<AppState>();
                if let Ok(_connection) = state.connection.lock() {
                    let _ = db::create_backup(&state.database_path, &state.data_dir);
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("BackReading failed to start");
}
