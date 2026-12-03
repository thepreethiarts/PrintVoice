use rusqlite::{params, Result as SqlResult};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Debug, Serialize, Deserialize)]
pub struct GarviStatus {
    pub is_running: bool,
    pub folder_path: String,
    pub folder_exists: bool,
    pub candidate_files_count: usize,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GarviImageMatch {
    pub item_id: i64,
    pub file_name: String,
    pub matched_image_path: String,
    pub confidence: String,
}

pub fn check_garvi_status() -> GarviStatus {
    let mut is_running = false;
    // Check with tasklist on Windows (no console window flash)
    if let Ok(output) = super::hidden_command("tasklist")
        .args(["/FI", "IMAGENAME eq GarviAssistant.exe", "/NH"])
        .output()
    {
        let stdout = String::from_utf8_lossy(&output.stdout);
        if stdout.contains("GarviAssistant.exe") {
            is_running = true;
        }
    }

    let folder = resolve_garvi_folder();
    let folder_exists = Path::new(&folder).is_dir();
    let mut count = 0;
    if folder_exists {
        if let Ok(entries) = std::fs::read_dir(&folder) {
            for entry in entries.flatten() {
                let p = entry.path();
                if let Some(ext) = p.extension() {
                    let ext_str = ext.to_string_lossy().to_lowercase();
                    if matches!(ext_str.as_str(), "jpg" | "jpeg" | "png" | "webp" | "tif" | "tiff") {
                        count += 1;
                    }
                }
            }
        }
    }

    GarviStatus {
        is_running,
        folder_path: folder,
        folder_exists,
        candidate_files_count: count,
    }
}

pub fn resolve_garvi_folder() -> String {
    // 1. Check AppSettings from DB
    if let Ok(settings) = super::settings::get_app_settings() {
        if !settings.folder.is_empty() {
            let p = Path::new(&settings.folder).join("designs");
            if p.is_dir() {
                return p.to_string_lossy().to_string();
            }
        }
    }

    // 2. LocalAppData
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let p = PathBuf::from(&local_app_data).join("Garvi Assistant").join("invoice_images");
        if p.is_dir() {
            return p.to_string_lossy().to_string();
        }
    }

    // 3. Common fallback paths
    let candidates = [
        r"D:\My Invoices\designs",
        r"E:\Desktop Projects\Garvi Assistant\invoice_images",
    ];
    for c in &candidates {
        if Path::new(c).is_dir() {
            return c.to_string();
        }
    }

    r"D:\My Invoices\designs".to_string()
}

pub fn auto_match_client_images(dc_id: i64) -> SqlResult<Vec<GarviImageMatch>> {
    let conn = super::open_db()?;
    let client_name: String = conn.query_row(
        "SELECT client_name FROM delivery_challans WHERE id = ?1",
        params![dc_id],
        |r| r.get(0),
    ).unwrap_or_default();

    let root_folder = resolve_garvi_folder();
    let root_path = Path::new(&root_folder);

    // Look for client-specific subdirectory or root
    let search_dir = {
        let client_sub = root_path.join(&client_name);
        if client_sub.is_dir() {
            client_sub
        } else {
            root_path.to_path_buf()
        }
    };

    let mut available_files = Vec::new();
    if let Ok(entries) = std::fs::read_dir(&search_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_file() {
                if let Some(stem) = p.file_stem() {
                    available_files.push((stem.to_string_lossy().to_lowercase(), p.to_string_lossy().to_string()));
                }
            }
        }
    }

    // Query unattached items for this DC
    let sql = "SELECT id, file_name, details FROM delivery_items WHERE dc_id = ?1";
    let mut stmt = conn.prepare(sql)?;
    let rows = stmt.query_map(params![dc_id], |row| {
        Ok((
            row.get::<_, i64>(0)?,
            row.get::<_, Option<String>>(1)?.unwrap_or_default(),
            row.get::<_, Option<String>>(2)?.unwrap_or_default(),
        ))
    })?;

    let mut matches = Vec::new();
    for r in rows {
        if let Ok((item_id, file_name, _details)) = r {
            if file_name.trim().is_empty() {
                continue;
            }
            let target = file_name.trim().to_lowercase();
            // Try exact match or substring
            let mut found_path = None;
            let mut confidence = "None";

            for (stem, full_path) in &available_files {
                if stem == &target {
                    found_path = Some(full_path.clone());
                    confidence = "Exact";
                    break;
                } else if stem.contains(&target) || target.contains(stem) {
                    found_path = Some(full_path.clone());
                    confidence = "Fuzzy";
                }
            }

            if let Some(matched_path) = found_path {
                matches.push(GarviImageMatch {
                    item_id,
                    file_name,
                    matched_image_path: matched_path,
                    confidence: confidence.to_string(),
                });
            }
        }
    }

    Ok(matches)
}

const BUSINESS_SUFFIXES: &[&str] = &[
    "tex", "textiles", "textile", "garments", "garment", "clothing", "prints", "printing",
    "mills", "mill", "exports", "export", "apparel", "apparels", "fashions", "fashion",
    "knitwear", "knits", "creations", "hosiery", "fabrics", "fabric", "india", "pvt", "ltd",
    "private", "limited", "co", "company", "corp", "corporation"
];

fn find_client_subfolder(root: &Path, client_name: &str) -> Option<PathBuf> {
    if !root.is_dir() {
        return None;
    }
    let c_clean = client_name.trim();
    if c_clean.is_empty() {
        return None;
    }
    let c_lower = c_clean.to_lowercase();

    // 1. Direct match
    let direct = root.join(c_clean);
    if direct.is_dir() {
        return Some(direct);
    }

    let entries = std::fs::read_dir(root).ok()?;
    let mut folders = Vec::new();
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_dir() {
            if let Some(name) = p.file_name().and_then(|n| n.to_str()) {
                folders.push((name.to_string(), p));
            }
        }
    }

    // Exact case-insensitive match
    for (name, path) in &folders {
        if name.trim().to_lowercase() == c_lower {
            return Some(path.clone());
        }
    }

    // Tokenized core comparison
    let c_tokens: Vec<&str> = c_lower.split(|c: char| c.is_whitespace() || c == '_' || c == '-').filter(|s| !s.is_empty()).collect();
    let c_core: Vec<&str> = c_tokens.iter().copied().filter(|t| !BUSINESS_SUFFIXES.contains(t)).collect();
    let c_core = if c_core.is_empty() { c_tokens.clone() } else { c_core };

    let mut best_folder = None;
    let mut best_score = -1;

    for (name, path) in &folders {
        let f_lower = name.trim().to_lowercase();
        let f_tokens: Vec<&str> = f_lower.split(|c: char| c.is_whitespace() || c == '_' || c == '-').filter(|s| !s.is_empty()).collect();
        let f_core: Vec<&str> = f_tokens.iter().copied().filter(|t| !BUSINESS_SUFFIXES.contains(t)).collect();
        let f_core = if f_core.is_empty() { f_tokens.clone() } else { f_core };

        let mut score = 0;
        if c_core == f_core {
            score = 800 + f_tokens.len() as i32;
        } else if f_core.len() == 1 && c_core.contains(&f_core[0]) {
            score = 700 + name.len() as i32;
        } else if c_lower.starts_with(&format!("{} ", f_lower)) || f_lower.starts_with(&format!("{} ", c_lower)) {
            score = 650 + name.len() as i32;
        }

        if score > best_score && score >= 600 {
            best_score = score;
            best_folder = Some(path.clone());
        }
    }

    best_folder
}

pub fn find_garvi_design_image(client_name: &str, file_name: &str, details: Option<&str>) -> Option<String> {
    let fn_trim = file_name.trim();
    if fn_trim.is_empty() {
        return None;
    }

    let mut root_folders = Vec::new();
    // 1. Staging folder from Garvi Assistant
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let p = PathBuf::from(&local_app_data).join("Garvi Assistant").join("invoice_images");
        if p.is_dir() {
            root_folders.push(p);
        }
    }
    // 2. Settings design_path
    if let Ok(conn) = super::open_db() {
        if let Ok(mut stmt) = conn.prepare("SELECT COALESCE(design_path, '') FROM settings LIMIT 1") {
            if let Ok(row) = stmt.query_row([], |r| r.get::<_, String>(0)) {
                let dp = row.trim();
                if !dp.is_empty() {
                    let p = PathBuf::from(dp);
                    if p.is_dir() && !root_folders.contains(&p) {
                        root_folders.push(p);
                    }
                }
            }
        }
    }
    // Fallback path
    let fb = PathBuf::from(r"D:\My Invoices\designs");
    if fb.is_dir() && !root_folders.contains(&fb) {
        root_folders.push(fb);
    }

    let fn_clean = if let Some(dot_idx) = fn_trim.rfind('.') {
        let ext = &fn_trim[dot_idx + 1..].to_lowercase();
        if ["jpg", "jpeg", "png", "webp", "gif", "bmp", "tif", "tiff"].contains(&ext.as_str()) {
            &fn_trim[..dot_idx]
        } else {
            fn_trim
        }
    } else {
        fn_trim
    };

    let fn_lower = fn_clean.to_lowercase();
    let fn_alnum: String = fn_lower.chars().filter(|c| c.is_alphanumeric()).collect();

    let det_lower = details.unwrap_or("").trim().to_lowercase();
    let has_detail = !det_lower.is_empty() && det_lower != "select details" && det_lower != "none";

    // Check if filename has serial prefix: e.g. "171_blue_heart" -> serial "171", core "blue_heart"
    let fn_core = if let Some(sep) = fn_lower.find(|c| c == '_' || c == '-' || c == ' ') {
        let prefix = &fn_lower[..sep];
        if prefix.chars().all(|c| c.is_ascii_digit()) {
            fn_lower[sep + 1..].trim_start_matches(|c| c == '_' || c == '-' || c == ' ')
        } else {
            &fn_lower
        }
    } else {
        &fn_lower
    };
    let fn_core_alnum: String = fn_core.chars().filter(|c| c.is_alphanumeric()).collect();

    for root in root_folders {
        let mut search_dirs = Vec::new();
        if let Some(client_dir) = find_client_subfolder(&root, client_name) {
            search_dirs.push(client_dir);
        }
        search_dirs.push(root.clone());
        if let Ok(entries) = std::fs::read_dir(&root) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_dir() && !search_dirs.contains(&p) {
                    search_dirs.push(p);
                }
            }
        }

        for dir in search_dirs {
            let entries = match std::fs::read_dir(&dir) {
                Ok(e) => e,
                Err(_) => continue,
            };

            let mut candidates = Vec::new();
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_file() {
                    if let Some(ext) = p.extension() {
                        let ext_s = ext.to_string_lossy().to_lowercase();
                        if ["jpg", "jpeg", "png", "webp", "gif", "bmp", "tif", "tiff"].contains(&ext_s.as_str()) {
                            if let Some(stem) = p.file_stem() {
                                candidates.push((stem.to_string_lossy().to_string(), p));
                            }
                        }
                    }
                }
            }

            let conflicts_other_detail = |s_low: &str| -> bool {
                if !has_detail || s_low.contains(&det_lower) {
                    return false;
                }
                const DETAIL_WORDS: &[&str] = &[
                    "chest", "front", "back", "aop", "sleeve", "pocket",
                    "top", "bottom", "resize", "reprint", "rework", "steps", "sticker",
                ];
                DETAIL_WORDS.iter().any(|&w| w != det_lower && s_low.contains(w))
            };

            // Phase A: Match with details suffix if provided (e.g. 176_alpinestars_Back or 123_flower_sleeve)
            if has_detail {
                for (stem, path) in &candidates {
                    let s_low = stem.to_lowercase();
                    if s_low.contains(&det_lower) {
                        let s_without_det = s_low.replace(&det_lower, "").replace(|c| c == '_' || c == '-' || c == ' ', "");
                        if s_without_det == fn_alnum
                            || s_without_det == fn_core_alnum
                            || (!fn_alnum.is_empty() && s_without_det.contains(&fn_alnum))
                            || s_low.contains(&fn_lower)
                        {
                            return Some(path.to_string_lossy().to_string());
                        }
                    }
                }
            }

            // Phase B: Match without details (or exact stem match)
            for (stem, path) in &candidates {
                let s_low = stem.to_lowercase();
                if conflicts_other_detail(&s_low) {
                    continue;
                }
                if s_low == fn_lower {
                    return Some(path.to_string_lossy().to_string());
                }
            }

            // Phase C: Alphanumeric match
            for (stem, path) in &candidates {
                let s_low = stem.to_lowercase();
                if conflicts_other_detail(&s_low) {
                    continue;
                }
                let s_alnum: String = s_low.chars().filter(|c| c.is_alphanumeric()).collect();
                if s_alnum == fn_alnum {
                    return Some(path.to_string_lossy().to_string());
                }
            }

            // Phase D: Serial prefix matching (e.g. file is 171_blue_heart.jpg and user typed blue_heart)
            for (stem, path) in &candidates {
                let s_low = stem.to_lowercase();
                if conflicts_other_detail(&s_low) {
                    continue;
                }
                let s_core = if let Some(sep) = s_low.find(|c| c == '_' || c == '-' || c == ' ') {
                    let prefix = &s_low[..sep];
                    if prefix.chars().all(|c| c.is_ascii_digit()) {
                        s_low[sep + 1..].trim_start_matches(|c| c == '_' || c == '-' || c == ' ')
                    } else {
                        &s_low
                    }
                } else {
                    &s_low
                };
                let s_core_alnum: String = s_core.chars().filter(|c| c.is_alphanumeric()).collect();
                if s_core_alnum == fn_core_alnum || s_core_alnum == fn_alnum {
                    return Some(path.to_string_lossy().to_string());
                }
            }

            // Phase E: Serial prefix match (e.g. user typed "171" or "560") or stem starts with/contains query
            for (stem, path) in &candidates {
                let s_low = stem.to_lowercase();
                if conflicts_other_detail(&s_low) {
                    continue;
                }
                if let Some(sep) = s_low.find(|c| c == '_' || c == '-' || c == ' ') {
                    let prefix = &s_low[..sep];
                    if prefix == fn_lower || prefix == fn_alnum {
                        return Some(path.to_string_lossy().to_string());
                    }
                }
                let s_alnum: String = s_low.chars().filter(|c| c.is_alphanumeric()).collect();
                if s_alnum.starts_with(&fn_alnum) || (fn_alnum.len() >= 3 && s_alnum.contains(&fn_alnum)) {
                    return Some(path.to_string_lossy().to_string());
                }
            }
        }
    }

    None
}

/// Resolve effective artwork filename label by inheriting the previous item's file_name when missing.
pub fn resolve_item_artwork_label(
    last_fn: &mut String,
    file_name: Option<&str>,
    details: Option<&str>,
) -> Option<String> {
    let fn_s = file_name.unwrap_or("").trim();
    let det_s = details.unwrap_or("").trim();
    if !fn_s.is_empty() {
        *last_fn = fn_s.to_string();
        if !det_s.is_empty() && !fn_s.to_lowercase().contains(&det_s.to_lowercase()) {
            Some(format!("{} {}", fn_s, det_s))
        } else {
            Some(fn_s.to_string())
        }
    } else if !det_s.is_empty() {
        if !last_fn.is_empty() {
            Some(format!("{} {}", last_fn, det_s))
        } else {
            Some(det_s.to_string())
        }
    } else {
        None
    }
}

pub fn persist_item_artwork(
    conn: &rusqlite::Connection,
    doc_type: &str,
    client_name: &str,
    doc_no: &str,
    file_name: Option<&str>,
    details: Option<&str>,
    row_idx: usize,
    raw_path: &str,
) -> String {
    let raw_trim = raw_path.trim();
    if raw_trim.is_empty() {
        return String::new();
    }

    // 1. Resolve design_path from settings
    let mut design_root: String = conn.query_row(
        "SELECT COALESCE(design_path, '') FROM settings LIMIT 1",
        [],
        |r| r.get(0),
    ).unwrap_or_default();

    if design_root.trim().is_empty() {
        design_root = "D:/My Invoices/designs".to_string();
    }

    let base_dir = PathBuf::from(&design_root);

    // 2. Safe client and doc number
    let safe_client: String = client_name.chars()
        .map(|c| if c.is_alphanumeric() || c == ' ' || c == '-' || c == '_' { c } else { '_' })
        .collect();
    let safe_client = safe_client.trim();
    let safe_doc: String = doc_no.chars().filter(|c| c.is_alphanumeric() || *c == '-' || *c == '_').collect();

    let is_deliv = doc_type.trim().eq_ignore_ascii_case("delivery");
    let category_folder = if is_deliv { "delivery" } else { "Invoice" };

    // Structure:
    // Delivery: <design_root>/delivery/<client_name>/<doc_no>/<doc_no>_<filename>.webp
    // Invoice:  <design_root>/Invoice/<client_name>/<doc_no>/<filename>.webp
    let target_dir = if safe_client.is_empty() {
        base_dir.join(category_folder).join(&safe_doc)
    } else {
        base_dir.join(category_folder).join(safe_client).join(&safe_doc)
    };

    let _ = std::fs::create_dir_all(&target_dir);

    // 3. Construct target filename (incorporate details with file_name to avoid folder collisions)
    let fn_str = file_name.unwrap_or("").trim();
    let det_str = details.unwrap_or("").trim();
    let combined_label = if !fn_str.is_empty() {
        if !det_str.is_empty() && !fn_str.to_lowercase().contains(&det_str.to_lowercase()) {
            format!("{} {}", fn_str, det_str)
        } else {
            fn_str.to_string()
        }
    } else if !det_str.is_empty() {
        det_str.to_string()
    } else {
        String::new()
    };

    let stem = if is_deliv {
        if !combined_label.is_empty() {
            format!("{}_{}", safe_doc, combined_label)
        } else {
            format!("{}_row_{}", safe_doc, row_idx)
        }
    } else {
        if !combined_label.is_empty() {
            combined_label
        } else {
            format!("row_{}", row_idx)
        }
    };

    let safe_stem: String = stem.chars()
        .map(|c| if c.is_alphanumeric() || c == ' ' || c == '-' || c == '_' { c } else { '_' })
        .collect();
    let target_filename = format!("{}.webp", safe_stem.trim());
    let target_path = target_dir.join(&target_filename);

    // CASE A: Base64 data payload: decode and write to disk
    if raw_trim.starts_with("data:") || raw_trim.contains(";base64,") {
        if let Some(bytes) = super::designs::decode_base64(raw_trim) {
            if std::fs::write(&target_path, &bytes).is_ok() {
                return target_path.to_string_lossy().to_string();
            }
        }
    }

    // CASE B: Existing file on disk
    let p = Path::new(raw_trim);
    if p.exists() {
        if p == target_path {
            return target_path.to_string_lossy().to_string();
        }

        let is_webp = p
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.eq_ignore_ascii_case("webp"))
            .unwrap_or(false);

        // Fast native path when source is already WebP: copy directly without deleting staging immediately
        if is_webp {
            if std::fs::copy(p, &target_path).is_ok() {
                return target_path.to_string_lossy().to_string();
            }
        }

        // Convert non-WebP disk images via a temp copy in target_dir so original staging file is NEVER deleted during save
        let src_ext = p
            .extension()
            .and_then(|e| e.to_str())
            .filter(|e| !e.is_empty())
            .unwrap_or("img");
        let tmp_copy = target_dir.join(format!("{}.tmp_src.{}", safe_stem.trim(), src_ext));
        let conv_input = if std::fs::copy(p, &tmp_copy).is_ok() {
            tmp_copy.to_string_lossy().to_string()
        } else {
            raw_trim.to_string()
        };

        let mut script_candidates = vec![
            PathBuf::from("services/pdf_generator.py"),
            PathBuf::from("../services/pdf_generator.py"),
        ];
        if let Ok(exe) = std::env::current_exe() {
            if let Some(exe_dir) = exe.parent() {
                script_candidates.insert(0, exe_dir.join("services/pdf_generator.py"));
                if let Some(p1) = exe_dir.parent().and_then(|x| x.parent()) {
                    script_candidates.push(p1.join("services/pdf_generator.py"));
                }
            }
        }
        let script_path = script_candidates
            .into_iter()
            .find(|cand| cand.exists())
            .unwrap_or_else(|| PathBuf::from("services/pdf_generator.py"));

        for py_bin in ["python", "py"] {
            let py_cmd = super::hidden_command(py_bin)
                .args([
                    &script_path.to_string_lossy().to_string(),
                    "save_design_webp",
                    &conv_input,
                    &target_path.to_string_lossy().to_string(),
                ])
                .output();
            if let Ok(out) = py_cmd {
                if out.status.success() && target_path.exists() {
                    let _ = std::fs::remove_file(&tmp_copy);
                    return target_path.to_string_lossy().to_string();
                }
            }
        }
        let _ = std::fs::remove_file(&tmp_copy);

        // Fallback: Copy file natively
        if std::fs::copy(raw_trim, &target_path).is_ok() {
            return target_path.to_string_lossy().to_string();
        }

        return raw_trim.to_string();
    }

    if target_path.exists() {
        return target_path.to_string_lossy().to_string();
    }

    String::new()
}

/// Delete staged Garvi Assistant images on a background thread once an invoice/delivery screen is closed.
pub fn cleanup_staging_paths_bg(paths: Vec<String>) {
    if paths.is_empty() {
        return;
    }
    std::thread::spawn(move || {
        let local_app = match std::env::var("LOCALAPPDATA") {
            Ok(v) if !v.trim().is_empty() => v,
            _ => return,
        };
        let garvi_stg = PathBuf::from(&local_app).join("Garvi Assistant").join("invoice_images");
        let abs_stg = match garvi_stg.canonicalize() {
            Ok(p) => p,
            Err(_) => return,
        };
        for raw in paths {
            let p = PathBuf::from(raw.trim());
            if let Ok(abs_src) = p.canonicalize() {
                if abs_src.starts_with(&abs_stg) && abs_src.is_file() {
                    let _ = std::fs::remove_file(&abs_src);
                }
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_persist_item_artwork_preserves_staging_file_and_writes_webp() {
        let base = std::env::temp_dir().join("dvoice_garvi_persist_test");
        let _ = std::fs::remove_dir_all(&base);
        let design_root = base.join("designs");
        let staging_dir = base.join("staging");
        std::fs::create_dir_all(&design_root).unwrap();
        std::fs::create_dir_all(&staging_dir).unwrap();

        let conn = rusqlite::Connection::open_in_memory().unwrap();
        conn.execute(
            "CREATE TABLE settings (design_path TEXT)",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO settings (design_path) VALUES (?1)",
            params![design_root.to_string_lossy().to_string()],
        )
        .unwrap();

        // 1. Base64 WebP payload (CASE A) writes target webp cleanly
        let b64_payload = "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";
        let saved_a = persist_item_artwork(
            &conn,
            "delivery",
            "Test Client",
            "DC101",
            Some("123 flower"),
            None,
            1,
            b64_payload,
        );
        assert!(saved_a.ends_with("DC101_123 flower.webp"), "unexpected target: {}", saved_a);
        assert!(Path::new(&saved_a).exists());

        // 2. Disk .webp staging file (CASE B) copies without deleting source staging file
        let src_webp = staging_dir.join("staging_sample.webp");
        std::fs::write(&src_webp, b"RIFFdemoWEBP").unwrap();
        let saved_b = persist_item_artwork(
            &conn,
            "Invoice",
            "Test Client",
            "INV202",
            Some("456 leaf"),
            None,
            1,
            &src_webp.to_string_lossy(),
        );
        assert!(saved_b.ends_with("456 leaf.webp"), "unexpected invoice target: {}", saved_b);
        assert!(Path::new(&saved_b).exists(), "destination file must exist");
        assert!(src_webp.exists(), "staging file must NOT be deleted on save");

        // 3. Inheriting previous file name when item 2 only specifies details
        let mut last_fn = String::new();
        let eff1 = resolve_item_artwork_label(&mut last_fn, Some("123 Rose"), None);
        let eff2 = resolve_item_artwork_label(&mut last_fn, None, Some("sleeve"));
        assert_eq!(eff1.as_deref(), Some("123 Rose"));
        assert_eq!(eff2.as_deref(), Some("123 Rose sleeve"));

        let saved_sleeve = persist_item_artwork(
            &conn,
            "delivery",
            "Test Client",
            "DC101",
            eff2.as_deref(),
            Some("sleeve"),
            2,
            b64_payload,
        );
        assert!(saved_sleeve.ends_with("DC101_123 Rose sleeve.webp"), "unexpected sleeve path: {}", saved_sleeve);

        let _ = std::fs::remove_dir_all(&base);
    }
}
