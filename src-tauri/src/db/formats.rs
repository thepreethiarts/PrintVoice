use rusqlite::{params, Result};
use serde::{Deserialize, Serialize};
use super::open_db;

#[derive(Debug, Serialize, Deserialize)]
pub struct ProductFormatRecord {
    pub id: i64,
    pub name: String,
    pub code: Option<String>,
    pub default_rate: f64,
    pub minimum_charge: f64,
    pub film_charge: f64,
    pub has_film_charge: i64,
    pub sort_order: i64,
    pub is_active: i64,
    pub details: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct FormatInput {
    pub id: Option<i64>,
    pub name: String,
    pub code: Option<String>,
    pub default_rate: f64,
    pub minimum_charge: f64,
    pub film_charge: f64,
    pub has_film_charge: i64,
    pub is_active: i64,
    pub details: Option<String>,
}

pub fn list_formats() -> Result<Vec<ProductFormatRecord>> {
    let conn = open_db()?;
    let sql = "SELECT id, name, code, default_rate, minimum_charge, film_charge, has_film_charge, sort_order, is_active, details FROM product_formats WHERE is_active = 1 ORDER BY sort_order ASC, name ASC";
    let mut stmt = conn.prepare(sql)?;
    let rows = stmt.query_map([], |row| {
        Ok(ProductFormatRecord {
            id: row.get(0)?,
            name: row.get(1)?,
            code: row.get(2)?,
            default_rate: row.get(3)?,
            minimum_charge: row.get(4)?,
            film_charge: row.get(5)?,
            has_film_charge: row.get(6)?,
            sort_order: row.get(7)?,
            is_active: row.get(8)?,
            details: row.get(9)?,
        })
    })?;

    let mut results = Vec::new();
    for r in rows {
        if let Ok(f) = r {
            results.push(f);
        }
    }
    Ok(results)
}

pub fn save_format(input: FormatInput) -> Result<i64> {
    let conn = open_db()?;
    if let Some(id) = input.id {
        conn.execute(
            "UPDATE product_formats SET name = ?1, code = ?2, default_rate = ?3, minimum_charge = ?4, film_charge = ?5, has_film_charge = ?6, is_active = ?7, details = ?8 WHERE id = ?9",
            params![input.name, input.code, input.default_rate, input.minimum_charge, input.film_charge, input.has_film_charge, input.is_active, input.details, id]
        )?;
        Ok(id)
    } else {
        conn.execute(
            "INSERT INTO product_formats (name, code, default_rate, minimum_charge, film_charge, has_film_charge, is_active, details) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![input.name, input.code, input.default_rate, input.minimum_charge, input.film_charge, input.has_film_charge, input.is_active, input.details]
        )?;
        Ok(conn.last_insert_rowid())
    }
}
