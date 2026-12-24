use std::fs;
use std::fs::File;
use std::path::{Path, PathBuf};

pub struct PreparedBook {
    pub path: PathBuf,
    pub format: String,
    pub title: String,
}

pub fn prepare_book(
    source_path: &str,
    copy_into_library: bool,
    library_dir: &Path,
    book_id: &str,
) -> Result<PreparedBook, String> {
    let source = Path::new(source_path)
        .canonicalize()
        .map_err(|error| error.to_string())?;
    if !source.is_file() {
        return Err("La ruta seleccionada no es un archivo válido".to_string());
    }

    let extension = source
        .extension()
        .and_then(|value| value.to_str())
        .map(str::to_ascii_lowercase)
        .ok_or_else(|| "El archivo seleccionado no tiene una extensión compatible".to_string())?;
    if !["epub", "md", "txt", "pdf"].contains(&extension.as_str()) {
        return Err("Los formatos compatibles son EPUB, Markdown, texto plano y PDF".to_string());
    }

    let title = source
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("Libro sin título")
        .to_string();
    if fs::metadata(&source)
        .map_err(|error| error.to_string())?
        .len()
        > 512 * 1024 * 1024
    {
        return Err("Todavía no se admiten libros de más de 512 MiB".to_string());
    }
    let path = if copy_into_library {
        fs::create_dir_all(library_dir).map_err(|error| error.to_string())?;
        let destination = library_dir.join(format!("{book_id}.{extension}"));
        let temporary = library_dir.join(format!("{book_id}.{extension}.tmp"));
        let result = (|| {
            fs::copy(&source, &temporary).map_err(|error| error.to_string())?;
            File::open(&temporary)
                .and_then(|file| file.sync_all())
                .map_err(|error| error.to_string())?;
            fs::rename(&temporary, &destination).map_err(|error| error.to_string())?;
            File::open(library_dir)
                .and_then(|directory| directory.sync_all())
                .map_err(|error| error.to_string())
        })();
        if let Err(error) = result {
            let _ = fs::remove_file(&temporary);
            return Err(error);
        }
        destination
    } else {
        source
    };

    Ok(PreparedBook {
        path,
        format: extension,
        title,
    })
}

pub fn read_book(path: &Path) -> Result<Vec<u8>, String> {
    let metadata = fs::metadata(path).map_err(|error| error.to_string())?;
    if !metadata.is_file() {
        return Err("La ruta del libro no corresponde a un archivo válido".to_string());
    }
    if metadata.len() > 512 * 1024 * 1024 {
        return Err("Todavía no se admiten libros de más de 512 MiB".to_string());
    }
    fs::read(path).map_err(|error| error.to_string())
}

pub fn read_cover_image(path: &str) -> Result<(Vec<u8>, &'static str), String> {
    let path = Path::new(path)
        .canonicalize()
        .map_err(|error| error.to_string())?;
    if !path.is_file() {
        return Err("La ruta seleccionada no es una imagen válida".to_string());
    }
    let metadata = fs::metadata(&path).map_err(|error| error.to_string())?;
    if metadata.len() == 0 || metadata.len() > 10 * 1024 * 1024 {
        return Err("La imagen debe ocupar entre 1 byte y 10 MiB".to_string());
    }
    let bytes = fs::read(path).map_err(|error| error.to_string())?;
    let media_type = if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        "image/png"
    } else if bytes.starts_with(&[0xff, 0xd8, 0xff]) {
        "image/jpeg"
    } else if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        "image/gif"
    } else if bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        "image/webp"
    } else {
        return Err("La imagen debe ser JPEG, PNG, WebP o GIF".to_string());
    };
    Ok((bytes, media_type))
}

pub fn write_cover(
    directory: &Path,
    book_id: &str,
    bytes: &[u8],
    media_type: &str,
) -> Result<PathBuf, String> {
    if bytes.is_empty() || bytes.len() > 10 * 1024 * 1024 {
        return Err("La portada debe ocupar entre 1 byte y 10 MiB".to_string());
    }
    let extension = match media_type {
        "image/jpeg" => "jpg",
        "image/png" => "png",
        "image/webp" => "webp",
        "image/gif" => "gif",
        _ => return Err("El formato de imagen de portada no es compatible".to_string()),
    };
    fs::create_dir_all(directory).map_err(|error| error.to_string())?;
    let destination = directory.join(format!("{book_id}.{extension}"));
    let temporary = directory.join(format!("{book_id}.{extension}.tmp"));
    let result = (|| {
        use std::io::Write;
        let mut file = File::create(&temporary).map_err(|error| error.to_string())?;
        file.write_all(bytes).map_err(|error| error.to_string())?;
        file.sync_all().map_err(|error| error.to_string())?;
        fs::rename(&temporary, &destination).map_err(|error| error.to_string())?;
        File::open(directory)
            .and_then(|directory| directory.sync_all())
            .map_err(|error| error.to_string())
    })();
    if let Err(error) = result {
        let _ = fs::remove_file(&temporary);
        return Err(error);
    }
    Ok(destination)
}

pub fn write_export(destination: &str, contents: &str) -> Result<(), String> {
    let path = PathBuf::from(destination);
    if path.extension().and_then(|value| value.to_str()) != Some("md") {
        return Err("Las exportaciones Markdown deben usar la extensión .md".to_string());
    }
    fs::write(path, contents).map_err(|error| error.to_string())
}
