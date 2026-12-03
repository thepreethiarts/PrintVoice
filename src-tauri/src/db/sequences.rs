use rusqlite::{params, Connection, Result};
use serde::{Deserialize, Serialize};
use super::open_db;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DocumentSequence {
    pub doc_key: String,
    pub label: String,
    pub prefix: String,
    pub next_number: i64,
    pub padding: i64,
    pub suffix: String,
}

pub fn format_doc_number(prefix: &str, num: i64, padding: i64, suffix: &str) -> String {
    let pad = padding.max(1).min(10) as usize;
    format!("{}{:0width$}{}", prefix, num.max(1), suffix, width = pad)
}

pub fn extract_trailing_number(doc_no: &str) -> Option<i64> {
    let digits: String = doc_no
        .chars()
        .rev()
        .skip_while(|c| !c.is_ascii_digit())
        .take_while(|c| c.is_ascii_digit())
        .collect::<String>()
        .chars()
        .rev()
        .collect();
    if digits.is_empty() {
        None
    } else {
        digits.parse::<i64>().ok()
    }
}

pub fn list_document_sequences() -> Result<Vec<DocumentSequence>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT doc_key, label, prefix, next_number, padding, suffix
         FROM document_sequences
         ORDER BY rowid ASC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(DocumentSequence {
            doc_key: r.get(0)?,
            label: r.get(1)?,
            prefix: r.get(2)?,
            next_number: r.get(3)?,
            padding: r.get(4)?,
            suffix: r.get(5)?,
        })
    })?;
    let mut out = Vec::new();
    for r in rows.flatten() {
        out.push(r);
    }
    Ok(out)
}

pub fn save_document_sequence(seq: DocumentSequence) -> Result<()> {
    let conn = open_db()?;
    conn.execute(
        "INSERT INTO document_sequences (doc_key, label, prefix, next_number, padding, suffix, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, CURRENT_TIMESTAMP)
         ON CONFLICT(doc_key) DO UPDATE SET
           label = excluded.label,
           prefix = excluded.prefix,
           next_number = excluded.next_number,
           padding = excluded.padding,
           suffix = excluded.suffix,
           updated_at = CURRENT_TIMESTAMP",
        params![
            seq.doc_key,
            seq.label,
            seq.prefix,
            seq.next_number.max(1),
            seq.padding.max(1),
            seq.suffix
        ],
    )?;
    Ok(())
}

pub fn save_document_sequences_bulk(seqs: Vec<DocumentSequence>) -> Result<()> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;
    for seq in seqs {
        tx.execute(
            "INSERT INTO document_sequences (doc_key, label, prefix, next_number, padding, suffix, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, CURRENT_TIMESTAMP)
             ON CONFLICT(doc_key) DO UPDATE SET
               prefix = excluded.prefix,
               next_number = excluded.next_number,
               padding = excluded.padding,
               suffix = excluded.suffix,
               updated_at = CURRENT_TIMESTAMP",
            params![
                seq.doc_key,
                seq.label,
                seq.prefix,
                seq.next_number.max(1),
                seq.padding.max(1),
                seq.suffix
            ],
        )?;
    }
    tx.commit()?;
    Ok(())
}

pub fn get_next_formatted_number_with_conn(conn: &Connection, doc_key: &str) -> Result<String> {
    let row = conn.query_row(
        "SELECT prefix, next_number, padding, suffix FROM document_sequences WHERE doc_key = ?1",
        params![doc_key],
        |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, i64>(1)?,
                r.get::<_, i64>(2)?,
                r.get::<_, String>(3)?,
            ))
        },
    );
    match row {
        Ok((prefix, next_num, padding, suffix)) => {
            Ok(format_doc_number(&prefix, next_num, padding, &suffix))
        }
        Err(_) => Ok(format!("{}-0001", doc_key)),
    }
}

pub fn get_next_formatted_number(doc_key: &str) -> Result<String> {
    let conn = open_db()?;
    get_next_formatted_number_with_conn(&conn, doc_key)
}

pub fn advance_sequence_if_used(conn: &Connection, doc_key: &str, used_no: &str) {
    if let Some(num) = extract_trailing_number(used_no) {
        let _ = conn.execute(
            "UPDATE document_sequences SET next_number = ?1, updated_at = CURRENT_TIMESTAMP
             WHERE doc_key = ?2 AND next_number <= ?1",
            params![num + 1, doc_key],
        );
    }
}
