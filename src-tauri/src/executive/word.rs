use super::{
    CAUTION, Chart, DETAIL_GUIDE, DETAIL_HEAD, DETAIL_NOTE, DETAIL_TITLE, Document, FOOTNOTE, TITLE,
};
use std::io::{Cursor, Write};
use zip::{ZipWriter, write::SimpleFileOptions};

const TYPES: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
</Types>"#;
const ROOT_RELS: &str = r#"<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="document" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"#;
const RELS: &str = r#"<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="styles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
<Relationship Id="footer" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
</Relationships>"#;
const NS: &str = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

fn paragraph(style: &str, text: &str) -> String {
    let escaped = text
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;");
    format!(
        r#"<w:p><w:pPr><w:pStyle w:val="{style}"/></w:pPr><w:r><w:t xml:space="preserve">{escaped}</w:t></w:r></w:p>"#
    )
}

fn styles() -> String {
    let mut out = format!(
        r#"<w:styles xmlns:w="{NS}">
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/>
<w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/></w:pPr>
<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:color w:val="1A2529"/><w:sz w:val="22"/><w:lang w:val="es-PE"/></w:rPr></w:style>"#
    );
    for (id, name, size, bold, color, before, after) in [
        ("Kicker", "Categoría", 19, true, "00695F", 0, 130),
        ("Title", "Title", 50, true, "000000", 0, 110),
        ("Lead", "Hallazgo", 24, true, "142A3C", 200, 175),
        ("Info", "Datos del escaneo", 19, false, "415567", 0, 30),
        ("Heading1", "heading 1", 29, true, "142A3C", 260, 60),
        ("Metric", "Indicador", 18, false, "415567", 0, 20),
        ("Value", "Valor destacado", 37, true, "00695F", 0, 0),
        ("Text", "Etiqueta", 20, false, "142A3C", 0, 0),
        ("Number", "Cantidad", 20, true, "142A3C", 0, 0),
        ("NumberPct", "Porcentaje", 20, false, "142A3C", 0, 0),
        ("NumberLabel", "Unidad", 18, true, "415567", 0, 0),
        ("Bar", "Barra", 8, false, "FFFFFF", 0, 0),
        ("Note", "Alcance", 19, false, "415567", 30, 30),
        ("Finding", "Conclusión", 21, true, "142A3C", 190, 80),
        ("Next", "Recomendación", 22, true, "00695F", 0, 40),
        ("Head", "Encabezado de columna", 19, true, "FFFFFF", 0, 0),
        ("Cell", "Detalle", 18, false, "142A3C", 0, 0),
        ("Address", "Dirección", 18, true, "142A3C", 0, 0),
        ("Review", "Pendiente de revisión", 18, true, "934513", 0, 0),
        ("Unknown", "Sin consulta", 18, true, "415567", 0, 0),
        ("Av", "Registro de antivirus", 18, true, "00695F", 0, 0),
        ("Footer", "footer", 18, false, "415567", 0, 0),
    ] {
        let weight = if bold { "<w:b/>" } else { "" };
        let keep = if matches!(id, "Title" | "Heading1" | "Kicker") {
            "<w:keepNext/>"
        } else {
            ""
        };
        let outline = if id == "Heading1" {
            r#"<w:outlineLvl w:val="0"/>"#
        } else {
            ""
        };
        let align = if id.starts_with("Number") {
            r#"<w:jc w:val="right"/>"#
        } else {
            ""
        };
        out.push_str(&format!(r#"<w:style w:type="paragraph" w:styleId="{id}"><w:name w:val="{name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>
        <w:pPr>{keep}<w:spacing w:before="{before}" w:after="{after}"/>{align}{outline}</w:pPr>
        <w:rPr>{weight}<w:color w:val="{color}"/><w:sz w:val="{size}"/></w:rPr></w:style>"#));
    }
    out.push_str("</w:styles>");
    out
}

const WIDTH: usize = 10200;
const GREEN: &str = "00695F";
const PALE: &str = "ECF4F5";
const WHITE: &str = "FFFFFF";

fn table(columns: &[usize], margin: usize) -> String {
    let mut s = format!(
        r#"<w:tbl><w:tblPr><w:tblW w:w="{WIDTH}" w:type="dxa"/><w:tblLayout w:type="fixed"/>
    <w:tblCellMar><w:top w:w="{margin}" w:type="dxa"/><w:left w:w="95" w:type="dxa"/><w:bottom w:w="{margin}" w:type="dxa"/><w:right w:w="95" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>"#
    );
    for width in columns {
        s.push_str(&format!(r#"<w:gridCol w:w="{width}"/>"#));
    }
    s.push_str("</w:tblGrid>");
    s
}
fn cell(width: usize, bg: &str, contents: &str) -> String {
    format!(
        r#"<w:tc><w:tcPr><w:tcW w:w="{width}" w:type="dxa"/><w:shd w:val="clear" w:fill="{bg}"/><w:vAlign w:val="center"/></w:tcPr>{contents}</w:tc>"#
    )
}
fn bar_cell(n: usize, fill: &str) -> String {
    if n == 0 {
        return String::new();
    }
    let w = n * 105;
    format!(
        r#"<w:tc><w:tcPr><w:tcW w:w="{w}" w:type="dxa"/><w:gridSpan w:val="{n}"/>
    <w:tcBorders><w:top w:val="single" w:sz="40" w:color="FFFFFF"/><w:bottom w:val="single" w:sz="40" w:color="FFFFFF"/></w:tcBorders>
    <w:shd w:val="clear" w:fill="{fill}"/><w:tcMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tcMar></w:tcPr>{}</w:tc>"#,
        paragraph("Bar", "")
    )
}
fn chart(c: &Chart) -> String {
    let mut s = paragraph("Heading1", c.title);
    s.push_str(&paragraph("Info", &c.base));
    let mut widths = vec![3290];
    widths.extend([105; 40]);
    widths.extend([920, 1790]);
    s.push_str(&table(&widths, 52));
    s.push_str(r#"<w:tr><w:trPr><w:tblHeader/></w:trPr>"#);
    s.push_str(&cell(3290, WHITE, &paragraph("Metric", "Resultado")));
    s.push_str(
        r#"<w:tc><w:tcPr><w:tcW w:w="4200" w:type="dxa"/><w:gridSpan w:val="40"/></w:tcPr>"#,
    );
    s.push_str(&paragraph("Metric", "Distribución"));
    s.push_str("</w:tc>");
    s.push_str(&cell(920, WHITE, &paragraph("NumberLabel", "IP")));
    s.push_str(&cell(1790, WHITE, &paragraph("NumberLabel", "Porcentaje")));
    s.push_str("</w:tr>");
    for bar in &c.bars {
        let n = (bar.ratio() * 40.).round() as usize;
        let [r, g, b] = bar.color;
        s.push_str("<w:tr><w:trPr><w:cantSplit/></w:trPr>");
        s.push_str(&cell(3290, WHITE, &paragraph("Text", bar.label)));
        s.push_str(&bar_cell(n, &format!("{r:02X}{g:02X}{b:02X}")));
        s.push_str(&bar_cell(40 - n, "E2E9EE"));
        s.push_str(&cell(
            920,
            WHITE,
            &paragraph("Number", &bar.count.to_string()),
        ));
        s.push_str(&cell(1790, WHITE, &paragraph("NumberPct", &bar.percent())));
        s.push_str("</w:tr>");
    }
    s.push_str("</w:tbl>");
    s
}
fn appendix(doc: &Document) -> String {
    let label = if doc.label.starts_with("EJEMPLO") {
        "EJEMPLO SINTÉTICO   /   ANEXO TÉCNICO"
    } else {
        "USO INTERNO   /   ANEXO TÉCNICO"
    };
    let mut out = paragraph("Kicker", label).replace("</w:pPr>", "<w:pageBreakBefore/></w:pPr>");
    out.push_str(&paragraph("Heading1", DETAIL_TITLE));
    out.push_str(&paragraph("Info", &doc.metadata));
    out.push_str(&paragraph("Note", DETAIL_NOTE));
    out.push_str(&paragraph("Note", DETAIL_GUIDE));
    let widths = [2460, 2340, 2860, 2540];
    out.push_str(&table(&widths, 120));
    out.push_str("<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>");
    for (width, title) in widths.into_iter().zip(DETAIL_HEAD) {
        out.push_str(&cell(width, "142A3C", &paragraph("Head", title)));
    }
    out.push_str("</w:tr>");
    for (index, row) in doc.details.iter().enumerate() {
        let bg = if index.is_multiple_of(2) { PALE } else { WHITE };
        out.push_str("<w:tr>");
        if row
            .cells
            .iter()
            .all(|c| c.len() <= 10 && c.iter().map(String::len).sum::<usize>() < 400)
        {
            out.push_str("<w:trPr><w:cantSplit/></w:trPr>");
        }
        for (col, (values, width)) in row.cells.iter().zip(widths).enumerate() {
            let mut content = String::new();
            for (i, value) in values.iter().enumerate() {
                let style = match (i, col) {
                    (0, 0) => "Address",
                    (0, 2) => match row.av {
                        super::Av::Registered => "Av",
                        super::Av::Unchecked => "Unknown",
                        _ => "Review",
                    },
                    _ => "Cell",
                };
                content.push_str(&paragraph(style, value));
            }
            out.push_str(&cell(width, bg, &content));
        }
        out.push_str("</w:tr>");
    }
    out.push_str("</w:tbl>");
    out
}
fn body(doc: &Document) -> String {
    let mut xml = format!(
        r#"<w:document xmlns:w="{NS}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>"#
    );
    for (style, text) in [
        ("Kicker", doc.label),
        ("Title", TITLE),
        ("Info", &doc.metadata),
        ("Info", &doc.timing),
        ("Lead", &doc.lead),
    ] {
        xml.push_str(&paragraph(style, text));
    }
    xml.push_str(&table(&[3400; 3], 138));
    xml.push_str("<w:tr>");
    for (label, number) in &doc.kpis {
        xml.push_str(&cell(
            3400,
            PALE,
            &(paragraph("Metric", label) + &paragraph("Value", number)),
        ));
    }
    xml.push_str("</w:tr></w:tbl>");
    for c in &doc.charts {
        xml.push_str(&chart(c));
    }
    xml.push_str(&paragraph("Finding", &doc.finding));
    xml.push_str(&paragraph("Note", FOOTNOTE));
    xml.push_str(&paragraph("Note", CAUTION));
    xml.push_str(&paragraph("Bar", ""));
    xml.push_str(&table(&[90, 10110], 140));
    xml.push_str("<w:tr>");
    xml.push_str(&cell(90, GREEN, &paragraph("Bar", "")));
    xml.push_str(&cell(
        10110,
        PALE,
        &(paragraph("Next", "Acción recomendada") + &paragraph("Text", doc.action)),
    ));
    xml.push_str("</w:tr></w:tbl>");
    if !doc.details.is_empty() {
        xml.push_str(&appendix(doc));
    }
    xml.push_str(r#"<w:sectPr><w:footerReference w:type="default" r:id="footer"/>
    <w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="850" w:right="853" w:bottom="1050" w:left="853" w:header="480" w:footer="610" w:gutter="0"/>
    </w:sectPr></w:body></w:document>"#);
    xml
}

pub(super) fn render(doc: &Document) -> zip::result::ZipResult<Vec<u8>> {
    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    let footer = format!(
        r#"<w:ftr xmlns:w="{NS}">{}</w:ftr>"#,
        paragraph("Footer", &format!("{}        ·        Página ",doc.footer)).replace("</w:p>",r#"<w:fldSimple w:instr="PAGE"/><w:r><w:t xml:space="preserve"> de </w:t></w:r><w:fldSimple w:instr="NUMPAGES"/></w:p>"#)
    );
    for (name, xml) in [
        ("[Content_Types].xml", TYPES),
        ("_rels/.rels", ROOT_RELS),
        ("word/_rels/document.xml.rels", RELS),
        ("word/document.xml", body(doc).as_str()),
        ("word/styles.xml", styles().as_str()),
        ("word/footer1.xml", footer.as_str()),
    ] {
        zip.start_file(
            name,
            SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored),
        )?;
        zip.write_all(xml.as_bytes())?;
    }
    Ok(zip.finish()?.into_inner())
}
