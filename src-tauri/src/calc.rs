use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct ItemCalculationResult {
    pub size_w: f64,
    pub size_h: f64,
    pub area_sq_inch: f64,
    pub color: i64,
    pub rate: f64,
    pub raw_amount: f64,
    pub film_charge: f64,
    pub min_applied: bool,
    pub total_amount: f64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct InvoiceItem {
    pub description: Option<String>,
    pub amount: Option<f64>,
    pub color: Option<i64>,
    pub film_charge: Option<f64>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct InvoiceTotalsResult {
    pub subtotal: f64,
    pub total_colors: i64,
    pub total_film_charges: f64,
    pub adjustment: f64,
    pub taxable_amount: f64,
    pub is_gst: bool,
    pub cgst_rate: f64,
    pub sgst_rate: f64,
    pub igst_rate: f64,
    pub cgst_amount: f64,
    pub sgst_amount: f64,
    pub igst_amount: f64,
    pub total_tax: f64,
    pub total_before_round: f64,
    pub round_off: f64,
    pub grand_total: f64,
    pub amount_in_words: String,
}

pub fn round_2(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}

pub fn calculate_item_amount(
    size_w: f64,
    size_h: f64,
    color: i64,
    rate: f64,
    min_amount: f64,
    film_charge: f64,
) -> ItemCalculationResult {
    let w = if size_w < 0.0 { 0.0 } else { size_w };
    let h = if size_h < 0.0 { 0.0 } else { size_h };
    let c = if color < 1 { 1 } else { color };
    let r = if rate < 0.0 { 0.0 } else { rate };
    let fc = if film_charge < 0.0 { 0.0 } else { film_charge };
    let min_charge = if min_amount < 0.0 { 0.0 } else { min_amount };

    let area_sq_inch = w * h;
    let raw_amount = area_sq_inch * (c as f64) * r;

    let base_amount = if raw_amount > 0.0 && raw_amount < min_charge {
        min_charge
    } else {
        raw_amount
    };

    let total_amount = round_2(base_amount + fc);

    ItemCalculationResult {
        size_w: w,
        size_h: h,
        area_sq_inch: round_2(area_sq_inch),
        color: c,
        rate: r,
        raw_amount: round_2(raw_amount),
        film_charge: round_2(fc),
        min_applied: raw_amount > 0.0 && raw_amount < min_charge,
        total_amount,
    }
}

pub fn calculate_invoice_totals(
    items: &[InvoiceItem],
    adjustment: f64,
    is_gst: bool,
    cgst_rate: f64,
    sgst_rate: f64,
    igst_rate: f64,
    auto_round: bool,
) -> InvoiceTotalsResult {
    let mut subtotal: f64 = 0.0;
    let mut total_colors: i64 = 0;
    let mut total_film_charges: f64 = 0.0;

    for it in items {
        if let Some(amt) = it.amount {
            subtotal += amt;
        }
        total_colors += it.color.unwrap_or(1).max(1);
        if let Some(fc) = it.film_charge {
            total_film_charges += fc;
        }
    }

    subtotal = round_2(subtotal);
    total_film_charges = round_2(total_film_charges);

    let adj = round_2(adjustment);
    let taxable_amount = round_2((subtotal - adj).max(0.0));

    let mut cgst_amount = 0.0;
    let mut sgst_amount = 0.0;
    let mut igst_amount = 0.0;

    if is_gst {
        if igst_rate > 0.0 {
            igst_amount = round_2(taxable_amount * (igst_rate / 100.0));
        } else {
            cgst_amount = round_2(taxable_amount * (cgst_rate / 100.0));
            sgst_amount = round_2(taxable_amount * (sgst_rate / 100.0));
        }
    }

    let total_tax = round_2(cgst_amount + sgst_amount + igst_amount);
    let total_before_round = round_2(taxable_amount + total_tax);

    let (grand_total, round_off) = if auto_round {
        let rounded = total_before_round.round();
        let ro = round_2(rounded - total_before_round);
        (rounded, ro)
    } else {
        (total_before_round, 0.0)
    };

    let words = number_to_rupees_words(grand_total);

    InvoiceTotalsResult {
        subtotal,
        total_colors,
        total_film_charges,
        adjustment: adj,
        taxable_amount,
        is_gst,
        cgst_rate: if is_gst { cgst_rate } else { 0.0 },
        sgst_rate: if is_gst { sgst_rate } else { 0.0 },
        igst_rate: if is_gst { igst_rate } else { 0.0 },
        cgst_amount,
        sgst_amount,
        igst_amount,
        total_tax,
        total_before_round,
        round_off,
        grand_total,
        amount_in_words: words,
    }
}

pub fn format_inr(val: f64, decimals: usize, symbol: bool) -> String {
    let sign = if val < 0.0 { "-" } else { "" };
    let abs_val = val.abs();

    let formatted = if decimals > 0 {
        format!("{:.*}", decimals, abs_val)
    } else {
        format!("{:.0}", abs_val.round())
    };

    let (int_part, dec_part) = if let Some((i, d)) = formatted.split_once('.') {
        (i, Some(d))
    } else {
        (formatted.as_str(), None)
    };

    let grouped = if int_part.len() <= 3 {
        int_part.to_string()
    } else {
        let (rest, last3) = int_part.split_at(int_part.len() - 3);
        let mut pairs = Vec::new();
        let mut r = rest;
        while r.len() > 2 {
            let (next_r, p) = r.split_at(r.len() - 2);
            pairs.push(p);
            r = next_r;
        }
        if !r.is_empty() {
            pairs.push(r);
        }
        pairs.reverse();
        format!("{},{}", pairs.join(","), last3)
    };

    let mut res = format!("{}{}", sign, grouped);
    if let Some(d) = dec_part {
        res.push('.');
        res.push_str(d);
    }

    if symbol {
        format!("₹ {}", res)
    } else {
        res
    }
}

pub fn number_to_rupees_words(amount: f64) -> String {
    let amt_int = amount.round() as i64;
    if amt_int <= 0 {
        return "Zero Rupees only".to_string();
    }

    let units = [
        "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
        "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
        "Seventeen", "Eighteen", "Nineteen"
    ];
    let tens = [
        "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"
    ];

    fn convert_upto_thousand(num: u64, units: &[&str], tens: &[&str]) -> String {
        let mut parts = Vec::new();
        let hundreds = num / 100;
        let rem = num % 100;
        if hundreds > 0 {
            parts.push(format!("{} Hundred", units[hundreds as usize]));
        }
        if rem > 0 {
            if rem < 20 {
                parts.push(units[rem as usize].to_string());
            } else {
                let t = rem / 10;
                let u = rem % 10;
                if u > 0 {
                    parts.push(format!("{} {}", tens[t as usize], units[u as usize]));
                } else {
                    parts.push(tens[t as usize].to_string());
                }
            }
        }
        parts.join(" ")
    }

    let n = amt_int as u64;
    let crore = n / 10_000_000;
    let rem1 = n % 10_000_000;
    let lakh = rem1 / 100_000;
    let rem2 = rem1 % 100_000;
    let thousand = rem2 / 1_000;
    let rem3 = rem2 % 1_000;

    let mut parts = Vec::new();
    if crore > 0 {
        parts.push(format!("{} Crore", convert_upto_thousand(crore, &units, &tens)));
    }
    if lakh > 0 {
        parts.push(format!("{} Lakh", convert_upto_thousand(lakh, &units, &tens)));
    }
    if thousand > 0 {
        parts.push(format!("{} Thousand", convert_upto_thousand(thousand, &units, &tens)));
    }
    if rem3 > 0 {
        parts.push(convert_upto_thousand(rem3, &units, &tens));
    }

    format!("{} Rupees only", parts.join(" ").trim())
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ScreenPrintCalculationInput {
    pub quantity: i64,
    pub colors_count: i64,
    pub screens_count: i64,
    pub piece_rate: f64,
    pub color_rate: f64,
    pub screen_rate: f64,
    pub setup_charge: f64,
    pub special_ink_charge: f64,
    pub artwork_charge: f64,
    pub curing_packing_charge: f64,
    pub print_width: f64,
    pub print_height: f64,
    pub area_rate: f64,
    pub pricing_mode: String, // "Combined", "PerPiece", "PerColor", "Area"
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ScreenPrintCalculationResult {
    pub piece_amount: f64,
    pub color_amount: f64,
    pub screen_amount: f64,
    pub area_amount: f64,
    pub extra_charges: f64,
    pub line_total: f64,
    pub effective_per_piece: f64,
}

pub fn calculate_screen_print_item(inp: &ScreenPrintCalculationInput) -> ScreenPrintCalculationResult {
    let qty = inp.quantity.max(0) as f64;
    let cols = inp.colors_count.max(0) as f64;
    let scrs = inp.screens_count.max(0) as f64;

    let piece_amt = round_2(qty * inp.piece_rate.max(0.0));
    let color_amt = round_2(qty * cols * inp.color_rate.max(0.0));
    let screen_amt = round_2(scrs * inp.screen_rate.max(0.0));
    let area_amt = if inp.print_width > 0.0 && inp.print_height > 0.0 && inp.area_rate > 0.0 {
        round_2(inp.print_width * inp.print_height * inp.area_rate * cols.max(1.0) * qty.max(1.0))
    } else {
        0.0
    };
    let extra = round_2(
        inp.setup_charge.max(0.0)
            + inp.special_ink_charge.max(0.0)
            + inp.artwork_charge.max(0.0)
            + inp.curing_packing_charge.max(0.0),
    );

    let mode = inp.pricing_mode.to_lowercase();
    let line_total = if mode == "perpiece" {
        round_2(piece_amt + extra)
    } else if mode == "percolor" {
        round_2(color_amt + screen_amt + extra)
    } else if mode == "area" {
        round_2(area_amt + screen_amt + extra)
    } else {
        round_2(piece_amt + color_amt + screen_amt + area_amt + extra)
    };

    let effective_per_piece = if qty > 0.0 {
        round_2(line_total / qty)
    } else {
        0.0
    };

    ScreenPrintCalculationResult {
        piece_amount: piece_amt,
        color_amount: color_amt,
        screen_amount: screen_amt,
        area_amount: area_amt,
        extra_charges: extra,
        line_total,
        effective_per_piece,
    }
}
