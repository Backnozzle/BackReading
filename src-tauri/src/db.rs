use rusqlite::Connection;
use std::fs::{self, File};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use uuid::Uuid;

pub fn open_database(path: &Path) -> Result<Connection, String> {
    if let Some(parent) = path
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
    {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }

    let connection = Connection::open(path).map_err(|error| error.to_string())?;
    connection
        .busy_timeout(std::time::Duration::from_secs(5))
        .map_err(|error| error.to_string())?;
    connection
        .pragma_update(None, "foreign_keys", "ON")
        .map_err(|error| error.to_string())?;
    connection
        .pragma_update(None, "journal_mode", "WAL")
        .map_err(|error| error.to_string())?;
    connection
        .pragma_update(None, "synchronous", "FULL")
        .map_err(|error| error.to_string())?;

    let version: i64 = connection
        .pragma_query_value(None, "user_version", |row| row.get(0))
        .map_err(|error| error.to_string())?;

    if version == 0 {
        connection
            .execute_batch(include_str!("../migrations/001_initial.sql"))
            .map_err(|error| error.to_string())?;
    } else if version > 1 {
        return Err(format!("Unsupported database schema version: {version}"));
    }

    Ok(connection)
}

pub fn create_backup(database_path: &Path, data_dir: &Path) -> Result<PathBuf, String> {
    let backup_dir = data_dir.join("backups");
    fs::create_dir_all(&backup_dir).map_err(|error| error.to_string())?;

    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|error| error.to_string())?
        .as_millis();
    let backup_path = backup_dir.join(format!("library-{stamp}-{}.db", Uuid::new_v4()));
    let temporary_path = backup_path.with_extension("tmp");

    let result = (|| {
        let connection = Connection::open(database_path).map_err(|error| error.to_string())?;
        connection
            .pragma_update(None, "foreign_keys", "ON")
            .map_err(|error| error.to_string())?;
        connection
            .execute(
                "VACUUM INTO ?1",
                [temporary_path.to_string_lossy().as_ref()],
            )
            .map_err(|error| error.to_string())?;
        File::open(&temporary_path)
            .and_then(|file| file.sync_all())
            .map_err(|error| error.to_string())?;
        fs::rename(&temporary_path, &backup_path).map_err(|error| error.to_string())?;
        File::open(&backup_dir)
            .and_then(|directory| directory.sync_all())
            .map_err(|error| error.to_string())?;
        Ok::<(), String>(())
    })();

    if result.is_err() {
        let _ = fs::remove_file(&temporary_path);
        return result.map(|_| backup_path);
    }

    rotate_backups(&backup_dir, 5)?;
    Ok(backup_path)
}

fn rotate_backups(directory: &Path, keep: usize) -> Result<(), String> {
    let mut backups = fs::read_dir(directory)
        .map_err(|error| error.to_string())?
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|path| {
            path.extension().is_some_and(|extension| extension == "db")
                && path
                    .file_name()
                    .is_some_and(|name| name.to_string_lossy().starts_with("library-"))
        })
        .collect::<Vec<_>>();

    backups.sort_by(|left, right| right.file_name().cmp(&left.file_name()));
    for path in backups.into_iter().skip(keep) {
        fs::remove_file(path).map_err(|error| error.to_string())?;
    }
    File::open(directory)
        .and_then(|directory| directory.sync_all())
        .map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::{create_backup, open_database};
    use rusqlite::Connection;
    use std::fs;
    use std::path::Path;
    use uuid::Uuid;

    #[test]
    fn migration_enables_foreign_keys_and_cascade_delete() {
        let connection = open_database(Path::new(":memory:")).expect("database opens");
        let enabled: i64 = connection
            .pragma_query_value(None, "foreign_keys", |row| row.get(0))
            .expect("foreign key pragma is readable");
        assert_eq!(enabled, 1);

        connection
            .execute(
                "INSERT INTO books (id, title, file_path, format) VALUES ('book-1', 'Book', '/tmp/book.epub', 'epub')",
                [],
            )
            .expect("book inserts");
        connection
            .execute(
                "INSERT INTO annotations (id, book_id, locator_type, locator_value, highlighted_text) VALUES ('note-1', 'book-1', 'cfi_range', 'epubcfi(/6/2)', 'Text')",
                [],
            )
            .expect("annotation inserts");
        connection
            .execute("DELETE FROM books WHERE id = 'book-1'", [])
            .expect("book deletes");
        let count: i64 = connection
            .query_row("SELECT COUNT(*) FROM annotations", [], |row| row.get(0))
            .expect("annotation count is readable");
        assert_eq!(count, 0);
    }

    #[test]
    fn backup_contains_a_consistent_database_snapshot() {
        let directory = std::env::temp_dir().join(format!("backreading-test-{}", Uuid::new_v4()));
        fs::create_dir_all(&directory).expect("test directory creates");
        let database_path = directory.join("library.db");
        let connection = Connection::open(&database_path).expect("database opens");
        connection
            .execute_batch(
                "CREATE TABLE smoke (id INTEGER PRIMARY KEY); INSERT INTO smoke VALUES (42);",
            )
            .expect("test database initializes");
        drop(connection);

        let backup_path = create_backup(&database_path, &directory).expect("backup completes");
        let backup = Connection::open(backup_path).expect("backup opens");
        let value: i64 = backup
            .query_row("SELECT id FROM smoke", [], |row| row.get(0))
            .expect("snapshot row is readable");
        assert_eq!(value, 42);
        fs::remove_dir_all(directory).expect("test directory cleans up");
    }
}
