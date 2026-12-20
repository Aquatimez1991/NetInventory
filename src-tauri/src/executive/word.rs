use super::{ACTION, CAUTION, CORTEX, Document, HEADERS, LIMITS, NOTE, SUMMARY, TITLE};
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
        ("Kicker", "Categoría", 20, true, "006357", 0, 200),
        ("Title", "Title", 50, true, "000000", 0, 300),
        ("Lead", "Resultado principal", 25, true, "1A2529", 0, 130),
        ("Info", "Datos del escaneo", 20, false, "45565C", 180, 70),
        ("Heading1", "heading 1", 30, true, "1A2529", 460, 185),
        ("Head", "Encabezado de columna", 21, true, "FFFFFF", 0, 0),
        (
            "NumberHead",
            "Encabezado numérico",
            21,
            true,
            "FFFFFF",
            0,
            0,
        ),
        ("BodyCell", "Dato", 21, false, "1A2529", 0, 0),
        ("NumberCell", "Cantidad", 22, true, "1A2529", 0, 0),
        ("Note", "Nota", 20, false, "45565C", 170, 0),
        ("Footer", "footer", 18, false, "45565C", 0, 0),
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

fn row(index: usize, values: [&str; 3]) -> String {
    let mut xml = String::from("<w:tr><w:trPr><w:cantSplit/>");
    if index == 0 {
        xml.push_str("<w:tblHeader/>")
    }
    xml.push_str("</w:trPr>");
    let color = match index {
        0 => "006357",
        1 | 3 => "EEF5F3",
        _ => "FFFFFF",
    };
    for (col, (text, width)) in values.into_iter().zip([2500, 1520, 5780]).enumerate() {
        let style = match (index == 0, col == 1) {
            (true, true) => "NumberHead",
            (true, false) => "Head",
            (false, true) => "NumberCell",
            (false, false) => "BodyCell",
        };
        xml.push_str(&format!(r#"<w:tc><w:tcPr><w:tcW w:w="{width}" w:type="dxa"/><w:shd w:val="clear" w:fill="{color}"/></w:tcPr>{}</w:tc>"#,paragraph(style,text)));
    }
    xml.push_str("</w:tr>");
    xml
}

fn body(doc: &Document) -> String {
    let mut xml = format!(
        r#"<w:document xmlns:w="{NS}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>"#
    );
    xml.push_str(&paragraph("Kicker", doc.label));
    xml.push_str(&paragraph("Title", TITLE));
    xml.push_str(&paragraph("Lead", &doc.lead));
    xml.push_str(&paragraph("Normal", &doc.scope));
    xml.push_str(&paragraph(
        "Info",
        &format!(
            "Inicio {} · Duración {} · {}",
            doc.date, doc.duration, doc.state
        ),
    ));
    xml.push_str(&paragraph("Heading1", SUMMARY));
    xml.push_str(r#"<w:tbl><w:tblPr><w:tblW w:w="9800" w:type="dxa"/><w:tblLayout w:type="fixed"/>
    <w:tblCellMar><w:top w:w="175" w:type="dxa"/><w:left w:w="165" w:type="dxa"/><w:bottom w:w="175" w:type="dxa"/><w:right w:w="165" w:type="dxa"/></w:tblCellMar>
    </w:tblPr><w:tblGrid><w:gridCol w:w="2500"/><w:gridCol w:w="1520"/><w:gridCol w:w="5780"/></w:tblGrid>"#);
    xml.push_str(&row(0, HEADERS));
    for (i, (label, n, description)) in doc.rows.iter().enumerate() {
        xml.push_str(&row(i + 1, [label, &n.to_string(), description]));
    }
    xml.push_str("</w:tbl>");
    for (style, text) in [
        ("Note", NOTE),
        ("Heading1", LIMITS),
        ("Normal", CORTEX),
        ("Normal", CAUTION),
        ("Heading1", ACTION),
        ("Normal", doc.action),
    ] {
        xml.push_str(&paragraph(style, text));
    }
    xml.push_str(r#"<w:sectPr><w:footerReference w:type="default" r:id="footer"/>
    <w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1100" w:right="1053" w:bottom="1200" w:left="1053" w:header="630" w:footer="800" w:gutter="0"/>
    </w:sectPr></w:body></w:document>"#);
    xml
}

pub(super) fn render(doc: &Document) -> zip::result::ZipResult<Vec<u8>> {
    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    let footer = format!(
        r#"<w:ftr xmlns:w="{NS}">{}</w:ftr>"#,
        paragraph("Footer", &doc.footer)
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
