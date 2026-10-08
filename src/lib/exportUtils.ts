import jsPDF from "jspdf";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  TextRun,
  convertInchesToTwip,
} from "docx";
import { format } from "date-fns";
import { Quiz, Submission, UserProfile } from "../types";

export const downloadQuizReportPDF = (
  quiz: Quiz,
  submissions: Submission[],
  allUsers: UserProfile[] = []
) => {
  try {
    const doc = new jsPDF({
      orientation: "p",
      unit: "mm",
      format: "a4",
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;
    const contentWidth = pageWidth - margin * 2; // 182mm
    let y = margin;

    const sanitizedTitle = quiz.title.replace(/[^a-zA-Z0-9_\-]/g, "_");
    const quizTotal = quiz.questions.reduce(
      (acc, q) => acc + (q.type === "mcq" ? 1 : q.marks ?? 2),
      0
    );

    // Calculate Summary Stats
    const totalSubmissions = submissions.length;
    const scores = submissions.map((s) =>
      s.gradedScore !== undefined && s.gradedScore !== null
        ? s.gradedScore
        : s.score !== undefined && s.score !== null
        ? s.score
        : 0
    );
    const sumScores = scores.reduce((a, b) => a + b, 0);
    const avgScore = totalSubmissions > 0 ? sumScores / totalSubmissions : 0;
    const avgPct = quizTotal > 0 ? Math.round((avgScore / quizTotal) * 100) : 0;
    const cleanSubmissions = submissions.filter(
      (s) => !s.violations || s.violations.length === 0
    ).length;
    const flaggedSubmissions = totalSubmissions - cleanSubmissions;

    // 1. Header Banner
    doc.setFillColor(15, 23, 42); // slate-900
    doc.roundedRect(margin, y, contentWidth, 32, 3, 3, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    const titleLines = doc.splitTextToSize(quiz.title, contentWidth - 12);
    doc.text(titleLines[0], margin + 6, y + 8.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184); // slate-400
    doc.text("ACADEMIC EVALUATION REPORT & SUBMISSION AUDIT", margin + 6, y + 14.5);

    // Meta Bar inside Header
    doc.setFillColor(30, 41, 59); // slate-800
    doc.roundedRect(margin + 6, y + 18.5, contentWidth - 12, 8, 2, 2, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(129, 140, 248); // indigo-400
    const reportDateStr = format(Date.now(), "yyyy-MM-dd HH:mm");
    const metaStr = `SUBMISSIONS: ${totalSubmissions}   |   CLASS AVG: ${avgScore.toFixed(1)} / ${quizTotal} (${avgPct}%)   |   GENERATED: ${reportDateStr}`;
    doc.text(metaStr, margin + 10, y + 23.8);

    y += 37;

    // 2. Metric KPI Cards (3 Cards)
    const cardGap = 4;
    const cardWidth = (contentWidth - cardGap * 2) / 3; // 58mm
    const cardHeight = 16;

    // Card 1: Total Evaluated
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.roundedRect(margin, y, cardWidth, cardHeight, 2, 2, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text("TOTAL SUBMISSIONS", margin + 4, y + 5);
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(`${totalSubmissions} Candidate(s)`, margin + 4, y + 11.5);

    // Card 2: Average Score
    const card2X = margin + cardWidth + cardGap;
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(187, 247, 208);
    doc.roundedRect(card2X, y, cardWidth, cardHeight, 2, 2, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.setTextColor(22, 101, 52);
    doc.text("CLASS AVERAGE SCORE", card2X + 4, y + 5);
    doc.setFontSize(10);
    doc.setTextColor(6, 95, 70);
    doc.text(`${avgScore.toFixed(1)} / ${quizTotal} (${avgPct}%)`, card2X + 4, y + 11.5);

    // Card 3: Security & Integrity
    const card3X = card2X + cardWidth + cardGap;
    doc.setFillColor(250, 245, 255);
    doc.setDrawColor(233, 213, 255);
    doc.roundedRect(card3X, y, cardWidth, cardHeight, 2, 2, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.setTextColor(107, 33, 168);
    doc.text("INTEGRITY AUDIT", card3X + 4, y + 5);
    doc.setFontSize(10);
    doc.setTextColor(88, 28, 135);
    doc.text(`${cleanSubmissions} Clean • ${flaggedSubmissions} Flagged`, card3X + 4, y + 11.5);

    y += 22;

    // 3. Submissions Table Section
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text("STUDENT PERFORMANCE RECORDS", margin, y);
    y += 4;

    // Function to draw Table Headers
    const drawTableHeader = (currentY: number) => {
      doc.setFillColor(30, 41, 59); // slate-800
      doc.roundedRect(margin, currentY, contentWidth, 7.5, 1.5, 1.5, "F");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(255, 255, 255);

      // Col 1: #
      doc.text("#", margin + 4, currentY + 5, { align: "center" });
      // Col 2: Student Name & Email
      doc.text("STUDENT IDENTIFIER", margin + 10, currentY + 5);
      // Col 3: Score
      doc.text("SCORE", margin + 80, currentY + 5, { align: "center" });
      // Col 4: Percent / Grade
      doc.text("GRADE", margin + 105, currentY + 5, { align: "center" });
      // Col 5: Security / Integrity
      doc.text("INTEGRITY", margin + 130, currentY + 5, { align: "center" });
      // Col 6: Timestamp
      doc.text("SUBMITTED AT", margin + 162, currentY + 5, { align: "center" });
    };

    drawTableHeader(y);
    y += 8.5;

    // Submissions Rows Loop
    submissions.forEach((s, idx) => {
      const rowHeight = s.gradedFeedback ? 13 : 9;

      // Page Break Check
      if (y + rowHeight > pageHeight - 16) {
        doc.addPage();
        y = margin;
        drawTableHeader(y);
        y += 8.5;
      }

      const studentProf = allUsers.find(
        (u) =>
          u.uid === s.studentId ||
          u.email.trim().toLowerCase() === (s.studentEmail || "").trim().toLowerCase()
      );
      const studentName = studentProf?.displayName || s.studentEmail?.split("@")[0] || "Student";
      const studentEmail = s.studentEmail || "N/A";

      const finalScore =
        s.gradedScore !== undefined && s.gradedScore !== null
          ? s.gradedScore
          : s.score !== undefined && s.score !== null
          ? s.score
          : 0;
      const totalMarks = s.total || (s.totalMCQs && s.totalMCQs > 0 ? s.totalMCQs : quizTotal);
      const pct = totalMarks > 0 ? Math.round((finalScore / totalMarks) * 100) : 0;
      const violationsCount = s.violations?.length || 0;
      const submittedStr = s.submittedAt ? format(s.submittedAt, "yyyy-MM-dd HH:mm") : "N/A";

      // Row Background
      const isEven = idx % 2 === 0;
      if (violationsCount > 0) {
        doc.setFillColor(254, 242, 242); // red-50
      } else if (isEven) {
        doc.setFillColor(248, 250, 252); // slate-50
      } else {
        doc.setFillColor(255, 255, 255);
      }

      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.roundedRect(margin, y, contentWidth, rowHeight, 1, 1, "FD");

      // Col 1: Index
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`${idx + 1}`, margin + 4, y + 5.5, { align: "center" });

      // Col 2: Name & Email
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      const nameText = studentName.length > 24 ? studentName.substring(0, 22) + ".." : studentName;
      doc.text(nameText, margin + 10, y + 4.5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      const emailText = studentEmail.length > 32 ? studentEmail.substring(0, 30) + ".." : studentEmail;
      doc.text(emailText, margin + 10, y + 7.8);

      // Col 3: Score
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`${finalScore} / ${totalMarks}`, margin + 80, y + 5.5, { align: "center" });

      // Col 4: Grade / Percent
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      if (pct >= 70) doc.setTextColor(16, 185, 129); // emerald
      else if (pct >= 50) doc.setTextColor(217, 119, 6); // amber
      else doc.setTextColor(225, 29, 72); // rose
      doc.text(`${pct}%`, margin + 105, y + 5.5, { align: "center" });

      // Col 5: Security / Integrity Badge
      if (violationsCount === 0) {
        doc.setFillColor(220, 252, 231); // green-100
        doc.roundedRect(margin + 130 - 11, y + 2, 22, 4.5, 1, 1, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(6);
        doc.setTextColor(22, 101, 52);
        doc.text("CLEAN", margin + 130, y + 5.2, { align: "center" });
      } else {
        doc.setFillColor(254, 226, 226); // red-100
        doc.roundedRect(margin + 130 - 12.5, y + 2, 25, 4.5, 1, 1, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(6);
        doc.setTextColor(153, 27, 27);
        doc.text(`${violationsCount} BREACH(ES)`, margin + 130, y + 5.2, { align: "center" });
      }

      // Col 6: Submitted At
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(71, 85, 105);
      doc.text(submittedStr, margin + 162, y + 5.5, { align: "center" });

      // Feedback Subrow if present
      if (s.gradedFeedback) {
        doc.setFont("helvetica", "italic");
        doc.setFontSize(6.5);
        doc.setTextColor(71, 85, 105);
        const fbStr = `Prof Feedback: "${s.gradedFeedback}"`;
        const fbTruncated = fbStr.length > 95 ? fbStr.substring(0, 92) + "..." : fbStr;
        doc.text(fbTruncated, margin + 10, y + 11);
      }

      y += rowHeight + 1.5;
    });

    // Footers
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `${quiz.title} • Official Academic Report`,
        margin,
        pageHeight - 6
      );
      doc.text(
        `Page ${i} of ${pageCount}`,
        pageWidth - margin - 20,
        pageHeight - 6
      );
    }

    doc.save(`Report_${sanitizedTitle}_${format(Date.now(), "yyyyMMdd")}.pdf`);
  } catch (err) {
    console.error("Failed to download PDF report:", err);
    alert("Failed to generate PDF report document.");
  }
};

export const downloadQuizAnswerKey = (quiz: Quiz) => {
  try {
    const doc = new jsPDF({
      orientation: "p",
      unit: "mm",
      format: "a4"
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 16;
    const contentWidth = pageWidth - margin * 2;
    let y = margin;

    const checkPageBreak = (neededHeight: number) => {
      if (y + neededHeight > pageHeight - margin) {
        doc.addPage();
        y = margin;
      }
    };

    const totalMarks = quiz.questions.reduce((acc, q) => acc + (q.type === 'mcq' ? 1 : (q.marks ?? 2)), 0);
    const sanitizedTitle = quiz.title.replace(/[^a-zA-Z0-9_\-]/g, "_");

    // Header Banner
    doc.setFillColor(15, 23, 42); // slate-900
    doc.roundedRect(margin, y, contentWidth, 34, 4, 4, "F");

    // Banner Text
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    
    const titleLines = doc.splitTextToSize(quiz.title, contentWidth - 12);
    doc.text(titleLines[0], margin + 6, y + 9);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(148, 163, 184); // slate-400
    doc.text("OFFICIAL QUIZ ANSWER KEY • TRUE OPTIONS MARKED", margin + 6, y + 16);

    // Meta badges inside header
    doc.setFillColor(30, 41, 59); // slate-800
    doc.roundedRect(margin + 6, y + 21, contentWidth - 12, 8, 2, 2, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(129, 140, 248); // indigo-400
    const metaStr = `QUESTIONS: ${quiz.questions.length}   |   TOTAL: ${totalMarks} MARKS   |   DURATION: ${quiz.durationMinutes} MINS`;
    doc.text(metaStr, margin + 10, y + 26.5);

    y += 40;

    // Optional Quiz Description
    if (quiz.description) {
      doc.setFont("helvetica", "italic");
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      const descLines = doc.splitTextToSize(`Description: ${quiz.description}`, contentWidth);
      checkPageBreak(descLines.length * 4.5 + 4);
      doc.text(descLines, margin, y);
      y += descLines.length * 4.5 + 6;
    }

    // Questions loop
    quiz.questions.forEach((q, idx) => {
      const marks = q.type === 'mcq' ? 1 : (q.marks ?? 2);
      const qTypeLabel = q.type === 'mcq' ? 'Selective (MCQ)' : q.type === 'code' ? 'Algorithmic / Code' : 'Analytical Text';

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      const qTextLines = doc.splitTextToSize(`${idx + 1}. ${q.text}`, contentWidth - 10);

      let estimatedBoxHeight = 12 + qTextLines.length * 4.5;

      if (q.type === 'mcq' && q.options) {
        q.options.forEach(opt => {
          const optLines = doc.splitTextToSize(`[ ] ${opt}`, contentWidth - 30);
          estimatedBoxHeight += optLines.length * 4.5 + 4;
        });
      } else if (q.correctAnswer) {
        const ansLines = doc.splitTextToSize(q.correctAnswer, contentWidth - 20);
        estimatedBoxHeight += ansLines.length * 4.5 + 10;
      } else {
        estimatedBoxHeight += 10;
      }

      checkPageBreak(Math.min(estimatedBoxHeight + 6, 70));

      const boxStartY = y;

      // Question Header line inside box
      doc.setFillColor(241, 245, 249); // slate-100
      doc.roundedRect(margin, y, contentWidth, 7, 2, 2, "F");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(51, 65, 85); // slate-700
      doc.text(`QUESTION ${idx + 1} • ${qTypeLabel.toUpperCase()}`, margin + 4, y + 4.8);

      doc.setTextColor(180, 83, 9); // amber-700
      doc.text(`${marks} ${marks === 1 ? 'MARK' : 'MARKS'}`, pageWidth - margin - 22, y + 4.8);

      y += 10;

      // Question Text
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42); // slate-900
      doc.text(qTextLines, margin + 4, y);
      y += qTextLines.length * 4.5 + 3;

      // MCQ Options
      if (q.type === 'mcq' && q.options && q.options.length > 0) {
        q.options.forEach((opt, optIdx) => {
          const letter = String.fromCharCode(65 + optIdx);
          const isCorrect = q.correctOption === optIdx || 
            (q.correctAnswer && q.correctAnswer.trim().toLowerCase() === opt.trim().toLowerCase());

          const optText = `${letter}. ${opt}`;
          const optLines = doc.splitTextToSize(optText, contentWidth - 35);
          const lineH = Math.max(7, optLines.length * 4.5 + 3);

          checkPageBreak(lineH + 3);

          if (isCorrect) {
            // Highlighted Green Box for correct option
            doc.setFillColor(240, 253, 244); // emerald-50
            doc.setDrawColor(16, 185, 129); // emerald-500
            doc.setLineWidth(0.3);
            doc.roundedRect(margin + 4, y, contentWidth - 8, lineH, 2, 2, "FD");

            doc.setFont("helvetica", "bold");
            doc.setFontSize(8.5);
            doc.setTextColor(6, 95, 70); // emerald-800
            doc.text(optLines, margin + 8, y + 4.5);

            doc.setFillColor(16, 185, 129);
            doc.roundedRect(pageWidth - margin - 32, y + (lineH - 5) / 2, 26, 5, 1, 1, "F");
            doc.setFont("helvetica", "bold");
            doc.setFontSize(6);
            doc.setTextColor(255, 255, 255);
            doc.text("✓ TRUE OPTION", pageWidth - margin - 30, y + (lineH - 5) / 2 + 3.5);
          } else {
            // Standard Option Box
            doc.setFillColor(248, 250, 252); // slate-50
            doc.setDrawColor(226, 232, 240); // slate-200
            doc.setLineWidth(0.2);
            doc.roundedRect(margin + 4, y, contentWidth - 8, lineH, 2, 2, "FD");

            doc.setFont("helvetica", "normal");
            doc.setFontSize(8.5);
            doc.setTextColor(51, 65, 85);
            doc.text(optLines, margin + 8, y + 4.5);
          }

          y += lineH + 2;
        });
      } else if (q.correctAnswer) {
        // Correct Answer Box for code or text questions
        const ansLines = doc.splitTextToSize(q.correctAnswer, contentWidth - 16);
        const ansBoxH = Math.max(12, ansLines.length * 4 + 7);

        checkPageBreak(ansBoxH + 3);

        doc.setFillColor(240, 253, 244);
        doc.setDrawColor(16, 185, 129);
        doc.setLineWidth(0.3);
        doc.roundedRect(margin + 4, y, contentWidth - 8, ansBoxH, 2, 2, "FD");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        doc.setTextColor(4, 120, 87);
        doc.text("✓ SOLUTION / EXPECTED ANSWER:", margin + 8, y + 4.5);

        doc.setFont("courier", "normal");
        doc.setFontSize(8);
        doc.setTextColor(6, 95, 70);
        doc.text(ansLines, margin + 8, y + 9);

        y += ansBoxH + 2;
      } else {
        doc.setFont("helvetica", "italic");
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text("No predefined answer key recorded.", margin + 6, y);
        y += 6;
      }

      // Outer Card Box outline around the question
      const boxTotalH = y - boxStartY;
      doc.setDrawColor(203, 213, 225); // slate-300
      doc.setLineWidth(0.25);
      doc.roundedRect(margin, boxStartY, contentWidth, boxTotalH, 2.5, 2.5, "S");

      y += 6;
    });

    // Footer on all pages
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `${quiz.title} • Page ${i} of ${pageCount}`,
        margin,
        pageHeight - 6
      );
      doc.text(
        "Official Answer Key PDF",
        pageWidth - margin - 35,
        pageHeight - 6
      );
    }

    doc.save(`Answer_Key_${sanitizedTitle}.pdf`);
  } catch (err) {
    console.error("Failed to download PDF answer key:", err);
    alert("Failed to generate PDF answer key document.");
  }
};

export const downloadQuizWordDocx = async (quiz: Quiz) => {
  try {
    const sanitizedTitle = (quiz.title || "Quiz").replace(/[^a-zA-Z0-9_\-]/g, "_");
    const totalMarks = quiz.questions.reduce(
      (acc, q) => acc + (q.type === "mcq" ? 1 : q.marks ?? 2),
      0
    );

    const headerBottomBorder = {
      style: BorderStyle.SINGLE,
      size: 12,
      color: "1E293B",
    };

    const bodyChildren: Paragraph[] = [
      // Centered "Quiz Team" header
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 80 },
        children: [
          new TextRun({
            text: "Quiz Team",
            bold: true,
            size: 36, // 18pt
            color: "0F172A",
            font: "Calibri",
          }),
        ],
      }),
      // Centered Quiz Title directly below "Quiz Team"
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 80 },
        children: [
          new TextRun({
            text: quiz.title || "Untitled Quiz",
            bold: true,
            size: 28, // 14pt
            color: "1E293B",
            font: "Calibri",
          }),
        ],
      }),
      // Subtitle with quiz metadata & bottom divider border
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
        border: {
          bottom: headerBottomBorder,
        },
        children: [
          new TextRun({
            text: `Duration: ${quiz.durationMinutes} Minutes   •   Total Marks: ${totalMarks}   •   Questions: ${quiz.questions.length}`,
            size: 19, // 9.5pt
            color: "475569",
            font: "Calibri",
          }),
        ],
      }),
      // Candidate particulars bar
      new Paragraph({
        spacing: { before: 200, after: 200 },
        children: [
          new TextRun({
            text: "Student Name: ___________________________     Registration No: _____________________     Section: __________",
            bold: true,
            size: 20, // 10pt
            color: "1E293B",
            font: "Calibri",
          }),
        ],
      }),
    ];

    if (quiz.description && quiz.description.trim()) {
      bodyChildren.push(
        new Paragraph({
          spacing: { before: 60, after: 200 },
          children: [
            new TextRun({
              text: "Instructions: ",
              bold: true,
              italics: true,
              size: 20,
              color: "334155",
              font: "Calibri",
            }),
            new TextRun({
              text: quiz.description.trim(),
              italics: true,
              size: 20,
              color: "334155",
              font: "Calibri",
            }),
          ],
        })
      );
    }

    // Unsolved Questions & MCQs with options
    quiz.questions.forEach((q, idx) => {
      const marks = q.type === "mcq" ? 1 : q.marks ?? 2;
      const marksLabel = `(${marks} ${marks === 1 ? "Mark" : "Marks"})`;

      // Question text paragraph
      bodyChildren.push(
        new Paragraph({
          spacing: { before: 220, after: 100 },
          children: [
            new TextRun({
              text: `Q${idx + 1}. `,
              bold: true,
              size: 23, // 11.5pt
              color: "0F172A",
              font: "Calibri",
            }),
            new TextRun({
              text: `${q.text} `,
              bold: true,
              size: 22, // 11pt
              color: "0F172A",
              font: "Calibri",
            }),
            new TextRun({
              text: marksLabel,
              bold: true,
              size: 19,
              color: "475569",
              font: "Calibri",
            }),
          ],
        })
      );

      // Unsolved MCQ Options
      if (q.type === "mcq" && q.options && q.options.length > 0) {
        q.options.forEach((opt, optIdx) => {
          const optionLetter = String.fromCharCode(65 + optIdx);
          bodyChildren.push(
            new Paragraph({
              indent: { left: convertInchesToTwip(0.35) },
              spacing: { before: 50, after: 50 },
              children: [
                new TextRun({
                  text: `◯   ${optionLetter})  `,
                  bold: true,
                  size: 21, // 10.5pt
                  color: "1E293B",
                  font: "Calibri",
                }),
                new TextRun({
                  text: opt,
                  size: 21, // 10.5pt
                  color: "1E293B",
                  font: "Calibri",
                }),
              ],
            })
          );
        });
      } else {
        // Unsolved space for descriptive / code questions
        for (let lineIdx = 0; lineIdx < 3; lineIdx++) {
          bodyChildren.push(
            new Paragraph({
              indent: { left: convertInchesToTwip(0.35) },
              spacing: { before: 80, after: 80 },
              children: [
                new TextRun({
                  text: "__________________________________________________________________________________________",
                  color: "94A3B8",
                  size: 20,
                  font: "Calibri",
                }),
              ],
            })
          );
        }
      }
    });

    const doc = new Document({
      sections: [
        {
          properties: {
            page: {
              margin: {
                top: convertInchesToTwip(0.6),
                right: convertInchesToTwip(0.65),
                bottom: convertInchesToTwip(0.6),
                left: convertInchesToTwip(0.65),
              },
            },
          },
          children: bodyChildren,
        },
      ],
    });

    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Quiz_${sanitizedTitle}.docx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error("Failed to download Word (.docx) quiz:", err);
    alert("Failed to generate Word (.docx) quiz document.");
  }
};
