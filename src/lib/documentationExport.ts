import jsPDF from "jspdf";
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  ShadingType,
  convertInchesToTwip,
} from "docx";
import { DOCUMENTATION_SECTIONS, PORTAL_METADATA } from "./documentationData";

/**
 * Exports the complete portal system documentation to a multi-page PDF document.
 */
export const exportDocumentationPDF = () => {
  try {
    const doc = new jsPDF({
      orientation: "p",
      unit: "mm",
      format: "a4",
    });

    const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
    const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
    const margin = 15;
    const contentWidth = pageWidth - margin * 2; // 180mm
    let y = margin;

    const checkPageBreak = (neededHeight: number) => {
      if (y + neededHeight > pageHeight - margin - 12) {
        doc.addPage();
        y = margin;
        renderRunningHeader();
      }
    };

    const renderRunningHeader = () => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139); // slate-500
      doc.text(
        "UET PORTAL ASSESSMENT SYSTEM — MASTER DOCUMENTATION MANUAL",
        margin,
        y + 2
      );
      doc.setDrawColor(226, 232, 240); // slate-200
      doc.setLineWidth(0.3);
      doc.line(margin, y + 4, pageWidth - margin, y + 4);
      y += 10;
    };

    // --- COVER / HEADER BANNER (Page 1) ---
    doc.setFillColor(15, 23, 42); // slate-900 (Navy)
    doc.roundedRect(margin, y, contentWidth, 38, 3, 3, "F");

    // Gold decorative accent line
    doc.setFillColor(245, 158, 11); // amber-500
    doc.rect(margin + 6, y + 6, 4, 26, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("UET PORTAL ASSESSMENT SYSTEM", margin + 14, y + 14);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(226, 232, 240);
    doc.text(
      "End-to-End Operational Manual & Institutional Governance Guide",
      margin + 14,
      y + 21
    );

    doc.setFontSize(7.5);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `University of Engineering & Technology (UET)  |  Version: ${PORTAL_METADATA.version}  |  Super Admin: ${PORTAL_METADATA.ownerEmail}`,
      margin + 14,
      y + 29
    );

    y += 45;

    // --- METADATA STRIP ---
    doc.setFillColor(248, 250, 252); // slate-50
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, y, contentWidth, 12, 2, 2, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `SCOPE: Master System Architecture, Super Admin, Faculty, Student, and Proctoring Engine Workflows`,
      margin + 4,
      y + 7.5
    );

    y += 18;

    // --- TABLE OF CONTENTS BRIEF ---
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text("Table of Contents", margin, y);
    y += 6;

    DOCUMENTATION_SECTIONS.forEach((section, index) => {
      checkPageBreak(7);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      const tocText = `${section.title}`;
      doc.text(tocText, margin + 4, y);
      doc.setTextColor(148, 163, 184);
      doc.text(`[${section.category}]`, pageWidth - margin - 25, y);
      y += 5.5;
    });

    y += 8;

    // --- CONTENT SECTIONS ---
    for (const section of DOCUMENTATION_SECTIONS) {
      checkPageBreak(25);

      // Section Header Box
      doc.setFillColor(241, 245, 249); // slate-100
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.3);
      doc.roundedRect(margin, y, contentWidth, 10, 1.5, 1.5, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(section.title, margin + 4, y + 6.8);

      // Category badge
      doc.setFontSize(7);
      doc.setTextColor(99, 102, 241); // indigo-600
      doc.text(section.category.toUpperCase(), pageWidth - margin - 30, y + 6.8);

      y += 14;

      // Summary
      doc.setFont("helvetica", "italic");
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      const summaryLines = doc.splitTextToSize(section.summary, contentWidth - 4);
      checkPageBreak(summaryLines.length * 4.5 + 4);
      doc.text(summaryLines, margin + 2, y);
      y += summaryLines.length * 4.5 + 4;

      // Paragraphs
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);

      for (const para of section.content) {
        const lines = doc.splitTextToSize(para, contentWidth - 4);
        checkPageBreak(lines.length * 4.2 + 3);
        doc.text(lines, margin + 2, y);
        y += lines.length * 4.2 + 3;
      }

      // Key Points (if any)
      if (section.keyPoints && section.keyPoints.length > 0) {
        y += 2;
        
        // Calculate dynamic height for keypoints with text wrapping
        const kpTextBlocks: string[][] = section.keyPoints.map((kp) => 
          doc.splitTextToSize(`• ${kp}`, contentWidth - 12)
        );
        const totalKpLines = kpTextBlocks.reduce((acc, block) => acc + block.length, 0);
        const boxHeight = totalKpLines * 4.2 + 10;
        
        checkPageBreak(boxHeight + 6);

        doc.setFillColor(254, 243, 199); // amber-100
        doc.setDrawColor(245, 158, 11); // amber-500
        doc.setLineWidth(0.3);
        doc.roundedRect(margin + 2, y, contentWidth - 4, boxHeight, 1.5, 1.5, "FD");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.5);
        doc.setTextColor(180, 83, 9); // amber-700
        doc.text("CRITICAL GOVERNANCE & POLICY TAKEAWAYS:", margin + 5, y + 4.8);

        let kpY = y + 9.5;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        doc.setTextColor(30, 41, 59);

        kpTextBlocks.forEach((block) => {
          doc.text(block, margin + 6, kpY);
          kpY += block.length * 4.2;
        });

        y += boxHeight + 6;
      }

      // Table (if any)
      if (section.table) {
        y += 2;
        const table = section.table;
        const colCount = table.headers.length;
        const colWidth = (contentWidth - 4) / colCount;

        checkPageBreak(table.rows.length * 12 + 15);

        // Table Header
        doc.setFillColor(30, 41, 59); // slate-800
        doc.rect(margin + 2, y, contentWidth - 4, 7, "F");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.5);
        doc.setTextColor(255, 255, 255);

        table.headers.forEach((header, i) => {
          doc.text(header, margin + 4 + i * colWidth, y + 4.8);
        });

        y += 7;

        // Table Rows
        table.rows.forEach((row, rowIndex) => {
          // Calculate needed height for this row
          const cellLinesList = row.map((cell) =>
            doc.splitTextToSize(cell, colWidth - 3)
          );
          const maxLines = Math.max(...cellLinesList.map((l) => l.length));
          const rowHeight = Math.max(7, maxLines * 3.8 + 3);

          checkPageBreak(rowHeight);

          doc.setFillColor(rowIndex % 2 === 0 ? 255 : 248, rowIndex % 2 === 0 ? 255 : 250, rowIndex % 2 === 0 ? 255 : 252);
          doc.rect(margin + 2, y, contentWidth - 4, rowHeight, "F");
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.2);
          doc.line(margin + 2, y + rowHeight, margin + contentWidth - 2, y + rowHeight);

          doc.setFont("helvetica", rowIndex === 0 ? "bold" : "normal");
          doc.setFontSize(7);
          doc.setTextColor(30, 41, 59);

          row.forEach((_, colIndex) => {
            doc.text(
              cellLinesList[colIndex],
              margin + 4 + colIndex * colWidth,
              y + 4
            );
          });

          y += rowHeight;
        });

        y += 6;
      }

      y += 4;
    }

    // --- RENDER FOOTERS WITH PAGE NUMBERS ---
    const totalPages = (doc.internal as unknown as { getNumberOfPages: () => number }).getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184); // slate-400

      // Running footer line
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10);

      doc.text(
        `UET Assessment System  |  Confidential Institutional Document`,
        margin,
        pageHeight - 6.5
      );
      doc.text(
        `Page ${i} of ${totalPages}`,
        pageWidth - margin - 18,
        pageHeight - 6.5
      );
    }

    // Save and download PDF
    const filename = `UET_Portal_System_Documentation_Manual.pdf`;
    doc.save(filename);
    return true;
  } catch (error) {
    console.error("Error generating documentation PDF:", error);
    alert("Failed to export documentation PDF. Please try again.");
    return false;
  }
};

/**
 * Exports the complete portal system documentation to a true, native Microsoft Word OpenXML (.docx) binary document.
 * Generates valid ISO/IEC 29500 OpenXML package via docx library with headers, styles, and structured tables.
 */
export const exportDocumentationWord = async (): Promise<boolean> => {
  try {
    const children: (Paragraph | Table)[] = [];

    // Title / Cover
    children.push(
      new Paragraph({
        heading: HeadingLevel.TITLE,
        alignment: AlignmentType.CENTER,
        spacing: { before: 200, after: 120 },
        children: [
          new TextRun({
            text: PORTAL_METADATA.systemName.toUpperCase(),
            bold: true,
            size: 40, // 20pt
            color: "0F172A",
            font: "Calibri",
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
        children: [
          new TextRun({
            text: "Complete Start-to-End System Manual & Operations Guide",
            italics: true,
            size: 26, // 13pt
            color: "475569",
            font: "Calibri",
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 300 },
        children: [
          new TextRun({
            text: `Institution: ${PORTAL_METADATA.institution}  |  Version: ${PORTAL_METADATA.version}  |  Super Admin: ${PORTAL_METADATA.ownerEmail}  |  Published: ${PORTAL_METADATA.lastUpdated}`,
            size: 18, // 9pt
            color: "64748B",
            font: "Calibri",
          }),
        ],
      }),
      new Paragraph({
        spacing: { before: 100, after: 260 },
        shading: {
          fill: "F1F5F9",
          type: ShadingType.CLEAR,
        },
        children: [
          new TextRun({
            text: "Executive Document Notice: ",
            bold: true,
            size: 20, // 10pt
            color: "1E293B",
            font: "Calibri",
          }),
          new TextRun({
            text: "This authoritative institutional manual documents all operational, administrative, academic, anti-cheating proctoring, and database security mechanisms operating within the UET Assessment Platform from initiation to archival.",
            italics: true,
            size: 20,
            color: "334155",
            font: "Calibri",
          }),
        ],
      }),
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 240, after: 120 },
        children: [
          new TextRun({
            text: "Table of Contents",
            bold: true,
            size: 30, // 15pt
            color: "0F172A",
            font: "Calibri",
          }),
        ],
      })
    );

    // Table of contents table
    const tocRows: TableRow[] = [
      new TableRow({
        tableHeader: true,
        children: [
          new TableCell({
            width: { size: 75, type: WidthType.PERCENTAGE },
            shading: { fill: "0F172A", type: ShadingType.CLEAR },
            margins: { top: 120, bottom: 120, left: 140, right: 140 },
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: "Module Title", bold: true, color: "FFFFFF", size: 20, font: "Calibri" }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            shading: { fill: "0F172A", type: ShadingType.CLEAR },
            margins: { top: 120, bottom: 120, left: 140, right: 140 },
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: "Category", bold: true, color: "FFFFFF", size: 20, font: "Calibri" }),
                ],
              }),
            ],
          }),
        ],
      }),
      ...DOCUMENTATION_SECTIONS.map(
        (s, idx) =>
          new TableRow({
            children: [
              new TableCell({
                width: { size: 75, type: WidthType.PERCENTAGE },
                shading: { fill: idx % 2 === 0 ? "F8FAFC" : "FFFFFF", type: ShadingType.CLEAR },
                margins: { top: 100, bottom: 100, left: 140, right: 140 },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({ text: s.title, bold: true, size: 20, color: "0F172A", font: "Calibri" }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 25, type: WidthType.PERCENTAGE },
                shading: { fill: idx % 2 === 0 ? "F8FAFC" : "FFFFFF", type: ShadingType.CLEAR },
                margins: { top: 100, bottom: 100, left: 140, right: 140 },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({ text: s.category, size: 19, color: "475569", font: "Calibri" }),
                    ],
                  }),
                ],
              }),
            ],
          })
      ),
    ];

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: tocRows,
      })
    );

    // Render each documentation section
    for (const section of DOCUMENTATION_SECTIONS) {
      // Section Heading
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 360, after: 80 },
          children: [
            new TextRun({
              text: section.title,
              bold: true,
              size: 28, // 14pt
              color: "0F172A",
              font: "Calibri",
            }),
          ],
        }),
        new Paragraph({
          spacing: { after: 160 },
          children: [
            new TextRun({
              text: section.summary,
              italics: true,
              size: 21,
              color: "475569",
              font: "Calibri",
            }),
          ],
        })
      );

      // Section paragraphs
      for (const para of section.content) {
        children.push(
          new Paragraph({
            spacing: { after: 120 },
            children: [
              new TextRun({
                text: para,
                size: 21, // 10.5pt
                color: "1E293B",
                font: "Calibri",
              }),
            ],
          })
        );
      }

      // Key Points Callout
      if (section.keyPoints && section.keyPoints.length > 0) {
        children.push(
          new Paragraph({
            spacing: { before: 120, after: 60 },
            shading: {
              fill: "FEF3C7", // amber-100
              type: ShadingType.CLEAR,
            },
            children: [
              new TextRun({
                text: "CRITICAL GOVERNANCE & POLICY TAKEAWAYS:",
                bold: true,
                size: 19,
                color: "B45309", // amber-700
                font: "Calibri",
              }),
            ],
          })
        );

        for (const kp of section.keyPoints) {
          children.push(
            new Paragraph({
              bullet: { level: 0 },
              spacing: { after: 60 },
              children: [
                new TextRun({
                  text: kp,
                  size: 20,
                  color: "1E293B",
                  font: "Calibri",
                }),
              ],
            })
          );
        }
      }

      // Section Table (if exists)
      if (section.table) {
        const colWidthPct = Math.floor(100 / section.table.headers.length);
        const sectionTableRows: TableRow[] = [
          new TableRow({
            tableHeader: true,
            children: section.table.headers.map(
              (h) =>
                new TableCell({
                  width: { size: colWidthPct, type: WidthType.PERCENTAGE },
                  shading: { fill: "0F172A", type: ShadingType.CLEAR },
                  margins: { top: 120, bottom: 120, left: 140, right: 140 },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: h,
                          bold: true,
                          color: "FFFFFF",
                          size: 19,
                          font: "Calibri",
                        }),
                      ],
                    }),
                  ],
                })
            ),
          }),
          ...section.table.rows.map(
            (row, rIdx) =>
              new TableRow({
                children: row.map(
                  (cell) =>
                    new TableCell({
                      width: { size: colWidthPct, type: WidthType.PERCENTAGE },
                      shading: { fill: rIdx % 2 === 0 ? "F8FAFC" : "FFFFFF", type: ShadingType.CLEAR },
                      margins: { top: 100, bottom: 100, left: 140, right: 140 },
                      children: [
                        new Paragraph({
                          children: [
                            new TextRun({
                              text: cell,
                              size: 19,
                              color: "1E293B",
                              font: "Calibri",
                            }),
                          ],
                        }),
                      ],
                    })
                ),
              })
          ),
        ];

        children.push(
          new Paragraph({ spacing: { before: 140, after: 60 } }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: sectionTableRows,
          })
        );
      }
    }

    // Concluding notice
    children.push(
      new Paragraph({
        spacing: { before: 300, after: 100 },
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: "University of Engineering & Technology (UET) Assessment System • Confidential Master Operations Guide • End of Document",
            size: 17,
            color: "94A3B8",
            italics: true,
            font: "Calibri",
          }),
        ],
      })
    );

    const doc = new Document({
      title: `${PORTAL_METADATA.systemName} - System Documentation Manual`,
      description: "Official 20-Module System Documentation & Governance Manual",
      sections: [
        {
          properties: {
            page: {
              margin: {
                top: convertInchesToTwip(1),
                bottom: convertInchesToTwip(1),
                left: convertInchesToTwip(1),
                right: convertInchesToTwip(1),
              },
            },
          },
          children,
        },
      ],
    });

    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const downloadLink = document.createElement("a");
    downloadLink.href = url;
    downloadLink.download = "UET_Portal_System_Documentation_Manual.docx";
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
    URL.revokeObjectURL(url);
    return true;
  } catch (error) {
    console.error("Error generating native Word documentation (.docx):", error);
    // Fallback to legacy .doc format
    return exportDocumentationLegacyDoc();
  }
};

/**
 * Fallback: Exports as Legacy Microsoft Word (.doc) using standard HTML MSO format.
 * Saved explicitly with .doc extension (which Word opens without zip corruption errors).
 */
export const exportDocumentationLegacyDoc = (): boolean => {
  try {
    let htmlContent = `
<html xmlns:o='urn:schemas-microsoft-com:office:office'
      xmlns:w='urn:schemas-microsoft-com:office:word'
      xmlns='http://www.w3.org/TR/REC-html40'>
<head>
<meta charset='utf-8'>
<title>${PORTAL_METADATA.systemName} - System Documentation Manual</title>
<!--[if gte mso 9]>
<xml>
 <w:WordDocument>
  <w:View>Print</w:View>
  <w:Zoom>100</w:Zoom>
  <w:DoNotOptimizeForBrowser/>
 </w:WordDocument>
</xml>
<![endif]-->
<style>
  @page {
    size: 8.5in 11.0in;
    margin: 1.0in 1.0in 1.0in 1.0in;
  }
  body {
    font-family: 'Calibri', 'Segoe UI', Arial, sans-serif;
    font-size: 11pt;
    line-height: 1.5;
    color: #1e293b;
    background-color: #ffffff;
  }
  .cover-header {
    background-color: #0f172a;
    color: #ffffff;
    padding: 24pt 20pt;
    border-radius: 6pt;
    margin-bottom: 20pt;
    border-left: 8pt solid #f59e0b;
  }
  .cover-title {
    font-size: 24pt;
    font-weight: bold;
    color: #ffffff;
    margin: 0 0 6pt 0;
  }
  .cover-subtitle {
    font-size: 14pt;
    color: #cbd5e1;
    margin: 0 0 10pt 0;
  }
  .cover-meta {
    font-size: 9.5pt;
    color: #94a3b8;
    border-top: 1px solid #334155;
    padding-top: 8pt;
  }
  h2.section-header {
    font-size: 15pt;
    font-weight: bold;
    color: #0f172a;
    border-bottom: 2pt solid #e2e8f0;
    padding-bottom: 4pt;
    margin-top: 24pt;
    margin-bottom: 8pt;
  }
  .section-summary {
    font-style: italic;
    color: #475569;
    margin-bottom: 10pt;
    font-size: 10.5pt;
  }
  p {
    margin-top: 0;
    margin-bottom: 8pt;
    text-align: justify;
  }
  .key-points-box {
    background-color: #fffbeb;
    border: 1px solid #fcd34d;
    border-left: 4pt solid #f59e0b;
    padding: 10pt 14pt;
    margin: 12pt 0;
    border-radius: 4pt;
  }
  .key-points-title {
    font-weight: bold;
    color: #92400e;
    font-size: 9.5pt;
    text-transform: uppercase;
    margin-bottom: 6pt;
  }
  ul.points-list {
    margin: 0;
    padding-left: 18pt;
  }
  li.points-item {
    margin-bottom: 4pt;
    color: #1e293b;
    font-size: 10pt;
  }
  table.doc-table {
    width: 100%;
    border-collapse: collapse;
    margin: 14pt 0;
    font-size: 9.5pt;
  }
  table.doc-table th {
    background-color: #0f172a;
    color: #ffffff;
    font-weight: bold;
    padding: 8pt 10pt;
    text-align: left;
    border: 1px solid #0f172a;
  }
  table.doc-table td {
    padding: 7pt 10pt;
    border: 1px solid #cbd5e1;
    vertical-align: top;
  }
  table.doc-table tr:nth-child(even) td {
    background-color: #f8fafc;
  }
</style>
</head>
<body>
  <div class="cover-header">
    <div class="cover-title">UET PORTAL ASSESSMENT SYSTEM</div>
    <div class="cover-subtitle">Complete End-to-End System Manual & Operations Guide</div>
    <div class="cover-meta">
      <strong>Institution:</strong> ${PORTAL_METADATA.institution} &nbsp;|&nbsp; 
      <strong>Version:</strong> ${PORTAL_METADATA.version} &nbsp;|&nbsp; 
      <strong>Super Admin:</strong> ${PORTAL_METADATA.ownerEmail} &nbsp;|&nbsp; 
      <strong>Published:</strong> ${PORTAL_METADATA.lastUpdated}
    </div>
  </div>

  <h2 class="section-header">Table of Contents</h2>
  <table class="doc-table">
    <thead>
      <tr><th style="width: 75%;">Module Title</th><th style="width: 25%;">Category</th></tr>
    </thead>
    <tbody>
      ${DOCUMENTATION_SECTIONS.map((s) => `<tr><td><strong>${s.title}</strong></td><td>${s.category}</td></tr>`).join("")}
    </tbody>
  </table>

  ${DOCUMENTATION_SECTIONS.map((s) => `
    <h2 class="section-header">${s.title}</h2>
    <div class="section-summary">${s.summary}</div>
    ${s.content.map((p) => `<p>${p}</p>`).join("")}
    ${s.keyPoints && s.keyPoints.length > 0 ? `
      <div class="key-points-box">
        <div class="key-points-title">Key Takeaways</div>
        <ul class="points-list">
          ${s.keyPoints.map((kp) => `<li class="points-item">${kp}</li>`).join("")}
        </ul>
      </div>
    ` : ""}
    ${s.table ? `
      <table class="doc-table">
        <thead>
          <tr>${s.table.headers.map((h) => `<th>${h}</th>`).join("")}</tr>
        </thead>
        <tbody>
          ${s.table.rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}
        </tbody>
      </table>
    ` : ""}
  `).join("")}
</body>
</html>
`;

    const blob = new Blob(["\ufeff" + htmlContent], {
      type: "application/msword;charset=utf-8",
    });

    const url = URL.createObjectURL(blob);
    const downloadLink = document.createElement("a");
    downloadLink.href = url;
    // NOTE: .doc extension allows Word to open HTML format without throwing corruption error
    downloadLink.download = "UET_Portal_System_Documentation_Manual.doc";
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
    URL.revokeObjectURL(url);
    return true;
  } catch (error) {
    console.error("Error generating legacy Word doc:", error);
    alert("Failed to export Word document. Please try again.");
    return false;
  }
};
