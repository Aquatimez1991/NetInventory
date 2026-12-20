use super::{
    CAUTION, DETAIL_GUIDE, DETAIL_HEAD, DETAIL_NOTE, DETAIL_TITLE, Document, FOOTNOTE, TITLE,
};
use pdf_writer::{Content, Finish, Name, Pdf, Rect, Ref, Str};

type Color = [u8; 3];
const INK: Color = [20, 42, 60];
const TEAL: Color = [0, 105, 95];
const MUTED: Color = [65, 85, 103];
const WHITE: Color = [255; 3];
const PALE: Color = [236, 244, 245];
const TRACK: Color = [226, 233, 238];
const REGULAR: Name = Name(b"R");
const BOLD: Name = Name(b"B");
const LEFT: f32 = 42.;
const WIDTH: f32 = 511.;
const COLS: [f32; 4] = [122., 116., 146., 127.];

struct Page(Content);
impl Page {
    fn new() -> Self {
        Self(Content::new())
    }
    fn color(&mut self, [r, g, b]: Color) {
        self.0
            .set_fill_rgb(r as f32 / 255., g as f32 / 255., b as f32 / 255.);
    }
    fn block(&mut self, x: f32, y: f32, width: f32, height: f32, color: Color) {
        self.color(color);
        if width > 0. {
            self.0
                .rect(x, 842. - y - height, width, height)
                .fill_nonzero();
        }
    }
    fn text(&mut self, at: (f32, f32), size: f32, font: Name, color: Color, s: &str) {
        let bytes: Vec<_> = s.chars().map(|ch| ch as u8).collect();
        self.color(color);
        self.0
            .begin_text()
            .set_font(font, size)
            .next_line(at.0, 842. - at.1)
            .show(Str(&bytes))
            .end_text();
    }
    fn dashboard(doc: &Document) -> Self {
        let mut p = Self::new();
        p.text((LEFT, 50.), 9.5, BOLD, TEAL, doc.label);
        p.text((LEFT, 87.), 26., BOLD, [0; 3], TITLE);
        p.text((LEFT, 111.), 10., REGULAR, MUTED, &doc.metadata);
        p.text((LEFT, 127.), 10., REGULAR, MUTED, &doc.timing);
        p.text((LEFT, 161.), 12.5, BOLD, INK, &doc.lead);
        p.block(LEFT, 180., WIDTH, 68., PALE);
        for (i, (name, value)) in doc.kpis.iter().enumerate() {
            let x = LEFT + i as f32 * (WIDTH / 3.);
            if i > 0 {
                p.block(x, 190., 1., 48., [193, 211, 216]);
            }
            p.text((x + 12., 201.), 9.5, REGULAR, MUTED, name);
            p.text((x + 12., 231.), 20., BOLD, TEAL, value);
        }
        for (i, chart) in doc.charts.iter().enumerate() {
            let top = 282. + i as f32 * 178.;
            p.text((LEFT, top), 15., BOLD, INK, chart.title);
            p.text((LEFT, top + 18.), 9.5, REGULAR, MUTED, &chart.base);
            p.text((436., top + 18.), 9., BOLD, MUTED, "IP");
            p.text((488., top + 18.), 9., BOLD, MUTED, "Porcentaje");
            for (j, bar) in chart.bars.iter().enumerate() {
                let y = top + 44. + j as f32 * 26.;
                p.text((LEFT, y), 10.5, REGULAR, INK, bar.label);
                p.block(204., y - 8., 209., 9., TRACK);
                p.block(204., y - 8., 209. * bar.ratio(), 9., bar.color);
                p.text((436., y), 10.5, BOLD, INK, &bar.count.to_string());
                p.text((488., y), 10.5, REGULAR, INK, &bar.percent());
            }
        }
        p.text((LEFT, 615.), 10.5, BOLD, INK, &doc.finding);
        p.text((LEFT, 644.), 10., REGULAR, MUTED, FOOTNOTE);
        p.text((LEFT, 661.), 10., REGULAR, MUTED, CAUTION);
        p.block(LEFT, 690., WIDTH, 67., PALE);
        p.block(LEFT, 690., 3., 67., TEAL);
        p.text((LEFT + 14., 713.), 11., BOLD, TEAL, "Acción recomendada");
        p.text((LEFT + 14., 737.), 10.5, REGULAR, INK, doc.action);
        p
    }
    fn heading(doc: &Document) -> Self {
        let mut p = Self::new();
        p.text(
            (LEFT, 48.),
            9.,
            BOLD,
            TEAL,
            if doc.label.starts_with("EJEMPLO") {
                "EJEMPLO SINTÉTICO   /   ANEXO TÉCNICO"
            } else {
                "USO INTERNO   /   ANEXO TÉCNICO"
            },
        );
        p.text((LEFT, 79.), 22., BOLD, [0; 3], DETAIL_TITLE);
        p.text((LEFT, 101.), 9.5, REGULAR, MUTED, &doc.metadata);
        p.text((LEFT, 123.), 9.5, REGULAR, MUTED, DETAIL_NOTE);
        p.text((LEFT, 139.), 9.5, REGULAR, MUTED, DETAIL_GUIDE);
        p.block(LEFT, 154., WIDTH, 27., INK);
        let mut x = LEFT;
        for (heading, width) in DETAIL_HEAD.iter().zip(COLS) {
            p.text((x + 6., 171.), 9.5, BOLD, WHITE, heading);
            x += width;
        }
        p
    }
    fn footer(&mut self, doc: &Document, index: usize, total: usize) {
        self.block(LEFT, 785., WIDTH, 0.8, TRACK);
        self.text((LEFT, 804.), 9., REGULAR, MUTED, &doc.footer);
        self.text(
            (470., 804.),
            9.,
            REGULAR,
            MUTED,
            &format!("Página {index} de {total}"),
        );
    }
}

// The bundled base font uses WinAnsi. Keep other code points identifiable
// and reversible instead of substituting '?' or silently skipping names.
fn printable(input: &str) -> String {
    let mut out = String::new();
    for c in input.chars() {
        if matches!(c,' '..='~'|'\u{a0}'..='\u{ff}') {
            out.push(c);
        } else {
            out.push_str(&format!("[U+{:04X}]", c as u32));
        }
    }
    out
}
// Conservative Helvetica advances for the 9 pt technical cells.
fn advance(c: char) -> f32 {
    let factor = match c {
        'i' | 'l' | 'j' | ' ' | '.' | ',' | ':' | ';' | '!' | 'I' | 't' | 'f' | '·' | '\'' => 0.34,
        'm' | 'w' | 'M' | 'W' | '@' | '%' | '&' | 'Æ' | 'æ' => 1.05,
        'a'..='z' | '0'..='9' | '-' | '/' | '(' | ')' => 0.59,
        _ => 1.02,
    };
    factor * 9.
}
fn wrap(text: &str, width: f32) -> Vec<String> {
    let mut lines = vec![];
    let mut line = String::new();
    let mut used = 0.;
    for word in printable(text).split_whitespace() {
        let length: f32 = word.chars().map(advance).sum();
        if !line.is_empty() && used + advance(' ') + length > width {
            lines.push(std::mem::take(&mut line));
            used = 0.;
        }
        if !line.is_empty() {
            line.push(' ');
            used += advance(' ');
        }
        for c in word.chars() {
            if used + advance(c) > width {
                lines.push(std::mem::take(&mut line));
                used = 0.;
            }
            line.push(c);
            used += advance(c);
        }
    }
    if !line.is_empty() {
        lines.push(line);
    }
    lines
}
fn pages(doc: &Document) -> Vec<Page> {
    let mut pages = vec![Page::dashboard(doc)];
    if doc.details.is_empty() {
        return pages;
    }
    let mut page = Page::heading(doc);
    let mut y = 181.;
    const MAX_LINES: usize = 47;
    for (index, row) in doc.details.iter().enumerate() {
        let lines: Vec<Vec<String>> = row
            .cells
            .iter()
            .zip(COLS)
            .map(|(cell, w)| cell.iter().flat_map(|s| wrap(s, w - 13.)).collect())
            .collect();
        let max = lines.iter().map(Vec::len).max().unwrap_or(0);
        for start in (0..max).step_by(MAX_LINES) {
            let len = (max - start).min(MAX_LINES);
            let height = 14. + len as f32 * 12.;
            if y + height > 771. {
                pages.push(page);
                page = Page::heading(doc);
                y = 181.;
            }
            if index.is_multiple_of(2) {
                page.block(LEFT, y, WIDTH, height, PALE);
            }
            let mut x = LEFT;
            for (col, (cell, width)) in lines.iter().zip(COLS).enumerate() {
                if start > 0 && col == 0 {
                    page.text((x + 6., y + 15.), 9., BOLD, INK, &cell[0]);
                }
                for (n, line) in cell.iter().skip(start).take(len).enumerate() {
                    page.text(
                        (x + 6., y + 15. + n as f32 * 12.),
                        9.,
                        if n == 0 && (col == 0 || (col == 2 && start == 0)) {
                            BOLD
                        } else {
                            REGULAR
                        },
                        if col == 2 && n == 0 && start == 0 {
                            match row.av {
                                super::Av::Registered => TEAL,
                                super::Av::Unchecked => MUTED,
                                _ => [147, 69, 19],
                            }
                        } else {
                            INK
                        },
                        line,
                    );
                }
                x += width;
            }
            y += height;
            page.block(LEFT, y - 0.6, WIDTH, 0.6, TRACK);
        }
    }
    pages.push(page);
    pages
}

pub(super) fn render(doc: &Document) -> Result<Vec<u8>, &'static str> {
    let mut pdf = Pdf::new();
    let [root, tree, regular, bold] = [1, 2, 3, 4].map(Ref::new);
    pdf.catalog(root).pages(tree);
    for (key, name) in [
        (regular, Name(b"Helvetica")),
        (bold, Name(b"Helvetica-Bold")),
    ] {
        pdf.type1_font(key)
            .base_font(name)
            .encoding_predefined(Name(b"WinAnsiEncoding"));
    }
    let pages = pages(doc);
    let total = pages.len();
    let ids: Vec<_> = (0..total).map(|i| Ref::new(5 + 2 * i as i32)).collect();
    pdf.pages(tree)
        .kids(ids.iter().copied())
        .count(total as i32);
    for (i, (mut p, id)) in pages.into_iter().zip(ids).enumerate() {
        let body = Ref::new(6 + 2 * i as i32);
        let mut page = pdf.page(id);
        page.media_box(Rect::new(0., 0., 595., 842.))
            .parent(tree)
            .contents(body);
        page.resources()
            .fonts()
            .pair(REGULAR, regular)
            .pair(BOLD, bold);
        page.finish();
        p.footer(doc, i + 1, total);
        pdf.stream(body, &p.0.finish());
    }
    Ok(pdf.finish())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn long_unbroken_names_and_unicode_fit_without_silent_loss() {
        let name = format!("{}東京", "W".repeat(120));
        let out = wrap(&name, 96.);
        assert!(
            out.iter()
                .all(|s| s.chars().map(advance).sum::<f32>() <= 96.)
        );
        assert_eq!(out.concat(), printable(&name));
        assert!(printable(&name).ends_with("[U+6771][U+4EAC]"));
    }
}
