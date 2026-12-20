use super::{ACTION, CAUTION, CORTEX, Document, HEADERS, LIMITS, NOTE, SUMMARY, TITLE};
use pdf_writer::{Content, Finish, Name, Pdf, Rect, Ref, Str};

const INK: [u8; 3] = [26, 37, 41];
const GREEN: [u8; 3] = [0, 99, 87];
const MUTED: [u8; 3] = [69, 86, 92];
const PAPER: [u8; 3] = [255, 255, 255];
const SHADE: [u8; 3] = [238, 245, 243];
const REGULAR: Name = Name(b"R");
const BOLD: Name = Name(b"B");

struct Page(Content);
impl Page {
    fn color(&mut self, [r, g, b]: [u8; 3]) {
        self.0
            .set_fill_rgb(r as f32 / 255., g as f32 / 255., b as f32 / 255.);
    }
    fn block(&mut self, y: f32, h: f32, color: [u8; 3]) {
        self.color(color);
        self.0.rect(52., 842. - y - h, 491., h).fill_nonzero();
    }
    fn text(
        &mut self,
        at: (f32, f32),
        size: f32,
        font: Name,
        color: [u8; 3],
        s: &str,
    ) -> Result<(), &'static str> {
        // Only our Spanish labels and numbers enter this template. For this
        // alphabet Unicode and WinAnsi share the same single-byte values.
        let mut bytes = Vec::with_capacity(s.len());
        for ch in s.chars() {
            if !matches!(ch,' '..='~'|'\u{a0}'..='\u{ff}') {
                return Err("El informe contiene un carácter no compatible.");
            }
            bytes.push(ch as u8);
        }
        self.color(color);
        self.0
            .begin_text()
            .set_font(font, size)
            .next_line(at.0, 842. - at.1)
            .show(Str(&bytes))
            .end_text();
        Ok(())
    }
}

pub(super) fn render(doc: &Document) -> Result<Vec<u8>, &'static str> {
    let mut pdf = Pdf::new();
    let [root, tree, id, regular, bold, body] = [1, 2, 3, 4, 5, 6].map(Ref::new);
    pdf.catalog(root).pages(tree);
    pdf.pages(tree).kids([id]).count(1);
    let mut page = pdf.page(id);
    page.media_box(Rect::new(0., 0., 595., 842.))
        .parent(tree)
        .contents(body);
    page.resources()
        .fonts()
        .pair(REGULAR, regular)
        .pair(BOLD, bold);
    page.finish();
    for (key, name) in [
        (regular, Name(b"Helvetica")),
        (bold, Name(b"Helvetica-Bold")),
    ] {
        pdf.type1_font(key)
            .base_font(name)
            .encoding_predefined(Name(b"WinAnsiEncoding"));
    }
    let mut p = Page(Content::new());
    p.text((52., 61.), 10., BOLD, GREEN, doc.label)?;
    p.text((52., 102.), 26., BOLD, [0; 3], TITLE)?;
    p.text((52., 145.), 13., BOLD, INK, &doc.lead)?;
    p.text((52., 168.), 11., REGULAR, MUTED, &doc.scope)?;
    for (x, label, value) in [
        (52., "Inicio", doc.date.as_str()),
        (286., "Duración", doc.duration.as_str()),
        (437., "Estado", doc.state),
    ] {
        p.text((x, 207.), 9.5, BOLD, GREEN, label)?;
        p.text((x, 225.), 11., REGULAR, INK, value)?;
    }
    p.text((52., 276.), 15., BOLD, INK, SUMMARY)?;
    p.block(291., 32., GREEN);
    for (x, label) in [64., 204., 276.].into_iter().zip(HEADERS) {
        p.text((x, 312.), 10.5, BOLD, PAPER, label)?;
    }
    for (i, (name, count, detail)) in doc.rows.iter().enumerate() {
        let y = 323. + i as f32 * 35.;
        if i % 2 == 0 {
            p.block(y, 35., SHADE)
        }
        p.text((64., y + 22.), 10.5, REGULAR, INK, name)?;
        let number = count.to_string();
        p.text(
            (248. - 6.12 * number.len() as f32, y + 22.),
            11.,
            BOLD,
            INK,
            &number,
        )?;
        p.text((276., y + 22.), 10.5, REGULAR, INK, detail)?;
    }
    p.block(463., 0.8, [183, 202, 199]);
    p.text((52., 487.), 10., REGULAR, MUTED, NOTE)?;
    p.text((52., 542.), 15., BOLD, INK, LIMITS)?;
    p.text((52., 568.), 11., REGULAR, INK, CORTEX)?;
    p.text((52., 588.), 11., REGULAR, INK, CAUTION)?;
    p.text((52., 643.), 15., BOLD, INK, ACTION)?;
    p.text((52., 669.), 11., REGULAR, INK, doc.action)?;
    p.block(767., 0.8, [183, 202, 199]);
    p.text((52., 789.), 9., REGULAR, MUTED, &doc.footer)?;
    pdf.stream(body, &p.0.finish());
    Ok(pdf.finish())
}
