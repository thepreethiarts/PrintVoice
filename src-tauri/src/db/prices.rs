use rusqlite::{params, Result};
use serde::{Deserialize, Serialize};
use super::open_db;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PriceGroupRecord {
    pub id: i64,
    pub name: String,
    pub description: Option<String>,
    pub is_default: i64,
    pub client_count: i64,
    pub format_count: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct GroupPriceRecord {
    pub price_group_id: i64,
    pub format_id: i64,
    pub format_name: String,
    pub format_code: Option<String>,
    pub format_details: Option<String>,
    pub rate: f64,
    pub minimum_charge: f64,
    pub default_rate: f64,
    pub default_min_charge: f64,
    pub film_charge: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ClientFormatRate {
    pub format_id: i64,
    pub format_name: String,
    pub rate: f64,
    pub minimum_charge: f64,
    pub film_charge: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct UpdateGroupRateItem {
    pub format_id: i64,
    pub rate: f64,
    pub minimum_charge: Option<f64>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct UpdateCostPriceItem {
    pub format_id: i64,
    pub cost_price: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct UpdateFormatShortcut {
    pub format_id: i64,
    pub code: String,
}

pub fn list_price_groups() -> Result<Vec<PriceGroupRecord>> {
    let conn = open_db()?;
    let sql = "SELECT pg.id, pg.name, pg.description, pg.is_default,
                      (SELECT COUNT(*) FROM clients c WHERE c.price_group_id = pg.id) as client_count,
                      (SELECT COUNT(*) FROM group_prices gp WHERE gp.price_group_id = pg.id AND gp.rate > 0) as format_count
               FROM price_groups pg
               ORDER BY pg.name ASC";
    let mut stmt = conn.prepare(sql)?;
    let rows = stmt.query_map([], |row| {
        Ok(PriceGroupRecord {
            id: row.get(0)?,
            name: row.get(1)?,
            description: row.get(2)?,
            is_default: row.get(3).unwrap_or(0),
            client_count: row.get(4).unwrap_or(0),
            format_count: row.get(5).unwrap_or(0),
        })
    })?;

    let mut list = Vec::new();
    for r in rows {
        if let Ok(pg) = r {
            list.push(pg);
        }
    }
    Ok(list)
}

pub fn save_price_group(id: Option<i64>, name: String, description: Option<String>) -> Result<i64> {
    let conn = open_db()?;
    if let Some(pg_id) = id {
        conn.execute(
            "UPDATE price_groups SET name = ?1, description = ?2 WHERE id = ?3",
            params![name, description, pg_id],
        )?;
        Ok(pg_id)
    } else {
        conn.execute(
            "INSERT INTO price_groups (name, description, is_default) VALUES (?1, ?2, 0)",
            params![name, description],
        )?;
        let new_id = conn.last_insert_rowid();

        // Seed default prices from product_formats
        conn.execute(
            "INSERT OR IGNORE INTO group_prices (price_group_id, format_id, rate, minimum_charge)
             SELECT ?1, id, default_rate, minimum_charge FROM product_formats WHERE is_active = 1",
            params![new_id],
        )?;
        Ok(new_id)
    }
}

pub fn save_price_group_with_rates(id: Option<i64>, name: String, rates: Vec<UpdateGroupRateItem>) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;

    let group_id = if let Some(pg_id) = id {
        tx.execute(
            "UPDATE price_groups SET name = ?1 WHERE id = ?2",
            params![name, pg_id],
        )?;
        pg_id
    } else {
        tx.execute(
            "INSERT INTO price_groups (name, is_default) VALUES (?1, 0)",
            params![name],
        )?;
        tx.last_insert_rowid()
    };

    for r in rates {
        let min_val = r.minimum_charge.unwrap_or(0.0);
        tx.execute(
            "INSERT INTO group_prices (price_group_id, format_id, rate, minimum_charge)
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(price_group_id, format_id) DO UPDATE SET rate = ?3, minimum_charge = ?4",
            params![group_id, r.format_id, r.rate, min_val],
        )?;
    }

    tx.commit()?;
    Ok(group_id)
}

pub fn duplicate_price_group(source_id: i64, new_name: String) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;

    tx.execute(
        "INSERT INTO price_groups (name, is_default) VALUES (?1, 0)",
        params![new_name],
    )?;
    let new_group_id = tx.last_insert_rowid();

    tx.execute(
        "INSERT INTO group_prices (price_group_id, format_id, rate, minimum_charge)
         SELECT ?1, format_id, rate, minimum_charge
         FROM group_prices
         WHERE price_group_id = ?2",
        params![new_group_id, source_id],
    )?;

    tx.commit()?;
    Ok(new_group_id)
}

pub fn delete_price_group(id: i64) -> Result<()> {
    let conn = open_db()?;
    // Unlink clients
    conn.execute("UPDATE clients SET price_group_id = NULL WHERE price_group_id = ?1", params![id])?;
    conn.execute("DELETE FROM group_prices WHERE price_group_id = ?1", params![id])?;
    conn.execute("DELETE FROM price_groups WHERE id = ?1", params![id])?;
    Ok(())
}

pub fn get_group_prices(price_group_id: i64) -> Result<Vec<GroupPriceRecord>> {
    let conn = open_db()?;
    let sql = "SELECT ?1 as price_group_id, pf.id as format_id, pf.name, pf.code, pf.details,
                      COALESCE(gp.rate, pf.default_rate, 0.0) as effective_rate,
                      COALESCE(gp.minimum_charge, pf.minimum_charge, 0.0) as effective_min,
                      pf.default_rate, pf.minimum_charge, pf.film_charge
               FROM product_formats pf
               LEFT JOIN group_prices gp ON gp.format_id = pf.id AND gp.price_group_id = ?1
               WHERE pf.is_active = 1
               ORDER BY pf.id ASC";
    let mut stmt = conn.prepare(sql)?;
    let rows = stmt.query_map(params![price_group_id], |row| {
        Ok(GroupPriceRecord {
            price_group_id: row.get(0)?,
            format_id: row.get(1)?,
            format_name: row.get(2)?,
            format_code: row.get(3)?,
            format_details: row.get(4)?,
            rate: row.get(5)?,
            minimum_charge: row.get(6)?,
            default_rate: row.get(7)?,
            default_min_charge: row.get(8)?,
            film_charge: row.get(9)?,
        })
    })?;

    let mut list = Vec::new();
    for r in rows {
        if let Ok(item) = r {
            list.push(item);
        }
    }
    Ok(list)
}

pub fn save_group_price(price_group_id: i64, format_id: i64, rate: f64, minimum_charge: f64) -> Result<()> {
    let conn = open_db()?;
    conn.execute(
        "INSERT INTO group_prices (price_group_id, format_id, rate, minimum_charge)
         VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(price_group_id, format_id) DO UPDATE SET rate = ?3, minimum_charge = ?4",
        params![price_group_id, format_id, rate, minimum_charge],
    )?;
    Ok(())
}

pub fn save_group_prices_bulk(price_group_id: i64, rates: Vec<UpdateGroupRateItem>) -> Result<()> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;
    for r in rates {
        let min_val = r.minimum_charge.unwrap_or(0.0);
        tx.execute(
            "INSERT INTO group_prices (price_group_id, format_id, rate, minimum_charge)
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(price_group_id, format_id) DO UPDATE SET rate = ?3, minimum_charge = ?4",
            params![price_group_id, r.format_id, r.rate, min_val],
        )?;
    }
    tx.commit()?;
    Ok(())
}

pub fn save_cost_prices_bulk(costs: Vec<UpdateCostPriceItem>) -> Result<()> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;
    for c in costs {
        tx.execute(
            "UPDATE product_formats SET film_charge = ?1 WHERE id = ?2",
            params![c.cost_price, c.format_id],
        )?;
    }
    tx.commit()?;
    Ok(())
}

pub fn save_format_shortcuts(shortcuts: Vec<UpdateFormatShortcut>) -> Result<()> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;
    for s in shortcuts {
        tx.execute(
            "UPDATE product_formats SET code = ?1 WHERE id = ?2",
            params![s.code.trim(), s.format_id],
        )?;
    }
    tx.commit()?;
    Ok(())
}

pub fn create_format_and_seed_groups(name: String, code: Option<String>, details: Option<String>, default_rate: f64, cost_price: f64) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;

    let final_code = code
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| if name.len() >= 4 { name[..4].to_uppercase() } else { name.to_uppercase() });

    tx.execute(
        "INSERT INTO product_formats (name, code, default_rate, minimum_charge, film_charge, has_film_charge, is_active, details)
         VALUES (?1, ?2, ?3, 0.0, ?4, 1, 1, ?5)",
        params![name, final_code, default_rate, cost_price, details],
    )?;
    let fmt_id = tx.last_insert_rowid();

    // Seed into all existing price groups
    tx.execute(
        "INSERT OR IGNORE INTO group_prices (price_group_id, format_id, rate, minimum_charge)
         SELECT id, ?1, ?2, 0.0 FROM price_groups",
        params![fmt_id, default_rate],
    )?;

    tx.commit()?;
    Ok(fmt_id)
}

pub fn get_client_rates(client_id: i64) -> Result<Vec<ClientFormatRate>> {
    let conn = open_db()?;
    let price_group_id: Option<i64> = conn.query_row(
        "SELECT price_group_id FROM clients WHERE id = ?1",
        params![client_id],
        |r| r.get(0),
    ).unwrap_or(None);

    let sql = if let Some(_pg_id) = price_group_id {
        "SELECT pf.id, pf.name,
                COALESCE(gp.rate, pf.default_rate) as effective_rate,
                COALESCE(gp.minimum_charge, pf.minimum_charge) as effective_min,
                pf.film_charge
         FROM product_formats pf
         LEFT JOIN group_prices gp ON gp.format_id = pf.id AND gp.price_group_id = ?1
         WHERE pf.is_active = 1
         ORDER BY pf.sort_order ASC, pf.name ASC"
    } else {
        "SELECT pf.id, pf.name, pf.default_rate, pf.minimum_charge, pf.film_charge
         FROM product_formats pf
         WHERE pf.is_active = 1
         ORDER BY pf.sort_order ASC, pf.name ASC"
    };

    let mut stmt = conn.prepare(sql)?;
    let mut list = Vec::new();

    if let Some(pg_id) = price_group_id {
        let rows = stmt.query_map(params![pg_id], |row| {
            Ok(ClientFormatRate {
                format_id: row.get(0)?,
                format_name: row.get(1)?,
                rate: row.get(2)?,
                minimum_charge: row.get(3)?,
                film_charge: row.get(4)?,
            })
        })?;
        for r in rows {
            if let Ok(c) = r {
                list.push(c);
            }
        }
    } else {
        let rows = stmt.query_map([], |row| {
            Ok(ClientFormatRate {
                format_id: row.get(0)?,
                format_name: row.get(1)?,
                rate: row.get(2)?,
                minimum_charge: row.get(3)?,
                film_charge: row.get(4)?,
            })
        })?;
        for r in rows {
            if let Ok(c) = r {
                list.push(c);
            }
        }
    }
    Ok(list)
}
