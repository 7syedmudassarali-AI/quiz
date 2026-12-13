export interface SendResolutionEmailParams {
  toEmail: string;
  toName?: string;
  professorEmail?: string;
  professorName?: string;
  submittedByEmail?: string;
  submittedByName?: string;
  ticketId: string;
  subject: string;
  category?: string;
  quizTitle?: string;
  adminResponse?: string;
  status: "resolved" | "closed" | string;
  resolvedBy?: string;
  resolvedAt?: number;
}

function escapeHtml(str: string | undefined | null): string {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export const PORTAL_LOGO_URL = "https://lh3.googleusercontent.com/a/ACg8ocLYBgnKRXcgGVhrwhymVlJD15MOSsLKAG_3fYaT7HxysYIq2Jw=s432-c-no";

export async function sendBrevoResolutionEmail(params: SendResolutionEmailParams) {
  const apiKey = 
    process.env.BREVO_API_KEY?.trim() || 
    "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";
  
  const senderEmail = 
    process.env.BREVO_SENDER_EMAIL?.trim() || 
    "7syedmudassarali@gmail.com";
    
  const senderName = 
    process.env.BREVO_SENDER_NAME?.trim() || 
    "UET Lahore Academic Support";

  const studentEmail = params.toEmail?.trim() || "";
  const profEmail = (params.professorEmail || params.submittedByEmail)?.trim() || "";

  const recipients: Array<{ email: string; name: string }> = [];

  if (studentEmail && studentEmail.includes("@")) {
    recipients.push({
      email: studentEmail,
      name: params.toName?.trim() || studentEmail
    });
  }

  if (profEmail && profEmail.includes("@")) {
    const isDuplicate = recipients.some(r => r.email.toLowerCase() === profEmail.toLowerCase());
    if (!isDuplicate) {
      recipients.push({
        email: profEmail,
        name: (params.professorName || params.submittedByName)?.trim() || profEmail
      });
    }
  }

  if (recipients.length === 0) {
    throw new Error(`Invalid recipient email addresses provided (Student: "${studentEmail}", Professor: "${profEmail}")`);
  }

  const isResolved = params.status === "resolved";
  const statusLabel = isResolved ? "Resolved" : "Closed";

  const dateStr = new Date(params.resolvedAt || Date.now()).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });

  const studentName = escapeHtml(params.toName || studentEmail || "Student");
  const studentEmailSafe = escapeHtml(studentEmail || "student@uet.edu.pk");
  const profEmailSafe = escapeHtml(profEmail || "professor@uet.edu.pk");
  const ticketSubject = escapeHtml(params.subject || "Support Inquiry");
  const ticketId = escapeHtml(params.ticketId);
  const categoryFormatted = escapeHtml((params.category || "General").replace(/_/g, " ").toUpperCase());
  const assessmentTitle = escapeHtml(params.quizTitle || "N/A");
  const adminResponseText = escapeHtml(params.adminResponse || "").replace(/\n/g, "<br/>");
  const resolvedBySafe = "Resolved by Admin";

  const preheaderText = `Ticket #${ticketId} regarding "${ticketSubject}" (submitted by ${profEmailSafe}) has been marked as resolved.`;

  const htmlContent = `
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Ticket #${ticketId} Resolved - Submitted by ${profEmailSafe}</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, h1, h2, h3, p, span, a { font-family: Arial, sans-serif !important; }
  </style>
  <![endif]-->
  <style type="text/css">
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      min-width: 100% !important;
      background-color: #f1f5f9 !important;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
      color: #334155;
    }
    table {
      border-spacing: 0;
      border-collapse: collapse;
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }
    td {
      padding: 0;
    }
    .email-card {
      width: 100%;
      max-width: 580px;
      margin: 0 auto;
    }
    @media screen and (max-width: 600px) {
      .outer-padding {
        padding: 20px 12px 32px 12px !important;
      }
      .email-card {
        width: 100% !important;
        max-width: 100% !important;
        margin: 0 auto !important;
      }
      .mobile-padding {
        padding: 22px 18px !important;
      }
      .header-cell {
        display: block !important;
        width: 100% !important;
        text-align: center !important;
      }
      .header-badge-cell {
        padding-top: 10px !important;
      }
      .ticket-label,
      .ticket-value {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
        box-sizing: border-box !important;
        word-break: break-word !important;
        overflow-wrap: anywhere !important;
      }
      .ticket-label {
        padding: 10px 14px 2px 14px !important;
        border-bottom: none !important;
        font-size: 11px !important;
        text-transform: uppercase !important;
        letter-spacing: 0.04em !important;
      }
      .ticket-value {
        padding: 0 14px 10px 14px !important;
      }
    }
  </style>
</head>
<body style="margin:0; padding:0; width:100%; background-color:#f1f5f9; color:#334155;">
  <!-- Preheader text hidden in inbox preview -->
  <div style="display:none; font-size:1px; color:#f1f5f9; line-height:1px; max-height:0px; max-width:0px; opacity:0; overflow:hidden; mso-hide:all;">
    ${preheaderText}
  </div>

  <table role="presentation" width="100%" align="center" cellpadding="0" cellspacing="0" border="0" style="width:100%; margin:0 auto; background-color:#f1f5f9;">
    <tr>
      <td align="center" class="outer-padding" style="padding: 32px 16px 48px 16px; text-align: center;">
        
        <!-- Brand Profile Logo Above Card -->
        <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin: 0 auto 22px auto;">
          <tr>
            <td align="center" style="text-align: center;">
              <img
                src="${PORTAL_LOGO_URL}"
                alt="Quiz Portal"
                width="72"
                height="72"
                style="display: block; margin: 0 auto; width: 72px; height: 72px; border-radius: 50%; object-fit: cover; border: 3px solid #ffffff; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08);"
              />
            </td>
          </tr>
        </table>

        <!-- Main Email Container Card -->
        <table role="presentation" align="center" class="email-card" cellpadding="0" cellspacing="0" border="0" style="max-width:580px; width:100%; margin:0 auto; text-align:left; background-color:#ffffff; border-radius:14px; border:1px solid #e2e8f0; overflow:hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03);">
          
          <!-- Top Accent Brand Line -->
          <tr>
            <td height="4" style="background-color: #059669; line-height:4px; font-size:1px;">&nbsp;</td>
          </tr>

          <!-- Header Bar -->
          <tr>
            <td style="padding: 24px 30px 20px 30px; border-bottom: 1px solid #f1f5f9;" class="mobile-padding">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td class="header-cell" valign="middle">
                    <div style="font-size: 15px; font-weight: 700; color: #0f172a; letter-spacing: -0.01em;">
                      UET Lahore
                    </div>
                    <div style="font-size: 12px; color: #64748b;">
                      Academic Support & Examination Portal
                    </div>
                  </td>
                  <td class="header-cell header-badge-cell" align="right" valign="middle">
                    <span style="display: inline-block; max-width: 100%; box-sizing: border-box; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 4px 10px; font-size: 11px; font-weight: 600; color: #4338ca; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; word-break: break-word; overflow-wrap: anywhere;">
                      Submitted by: ${profEmailSafe}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body Content Area -->
          <tr>
            <td style="padding: 32px 32px 24px 32px;" class="mobile-padding">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                
                <!-- Status Badge -->
                <tr>
                  <td style="padding-bottom: 14px;">
                    <span style="display: inline-block; background-color: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 9999px; padding: 4px 12px; font-size: 12px; font-weight: 700; color: #047857;">
                      ✓ Ticket Resolved
                    </span>
                  </td>
                </tr>

                <!-- Heading -->
                <tr>
                  <td style="padding-bottom: 20px;">
                    <h1 style="margin: 0; font-size: 22px; font-weight: 700; color: #0f172a; line-height: 1.35; letter-spacing: -0.02em;">
                      Your support ticket has been resolved
                    </h1>
                    <div style="font-size: 13px; color: #64748b; margin-top: 4px;">
                      Processed on ${dateStr}
                    </div>
                  </td>
                </tr>

                <!-- Salutation & Summary -->
                <tr>
                  <td style="font-size: 14px; line-height: 1.65; color: #334155; padding-bottom: 22px; word-break: break-word; overflow-wrap: anywhere;">
                    Hello <strong style="color: #0f172a;">${studentName}</strong>,
                    <br/><br/>
                    We are following up to let you know that the academic support ticket regarding <strong style="color: #0f172a;">"${ticketSubject}"</strong> (submitted by Professor <strong style="color: #4338ca;">${profEmailSafe}</strong>) has been reviewed and marked as <strong style="color: #047857;">${statusLabel.toUpperCase()}</strong> by the administration team.
                  </td>
                </tr>

                <!-- Official Resolution Note Callout -->
                ${adminResponseText ? `
                <tr>
                  <td style="padding-bottom: 24px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f8fafc; border-left: 4px solid #10b981; border-top: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
                      <tr>
                        <td style="padding: 16px 18px; word-break: break-word; overflow-wrap: anywhere;">
                          <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #065f46; margin-bottom: 6px;">
                            Resolution & Feedback Note
                          </div>
                          <div style="font-size: 14px; line-height: 1.6; color: #1e293b;">
                            ${adminResponseText}
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                ` : ''}

                <!-- Ticket Details Summary Table -->
                <tr>
                  <td style="padding-bottom: 26px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
                      <tr>
                        <td colspan="2" style="background-color: #f8fafc; padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 11px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.05em;">
                          Ticket Information
                        </td>
                      </tr>
                      <!-- Row: Submitted By -->
                      <tr>
                        <td class="ticket-label" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; color: #64748b; width: 38%;">
                          Submitted By
                        </td>
                        <td class="ticket-value" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; font-weight: 700; color: #4338ca; text-align: right; width: 62%; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; word-break: break-word; overflow-wrap: anywhere;">
                          ${profEmailSafe}
                        </td>
                      </tr>
                      <!-- Row: Candidate Email -->
                      <tr>
                        <td class="ticket-label" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; color: #64748b;">
                          Candidate Email
                        </td>
                        <td class="ticket-value" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; font-weight: 600; color: #0f172a; text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; word-break: break-word; overflow-wrap: anywhere;">
                          ${studentEmailSafe}
                        </td>
                      </tr>
                      <!-- Row: Subject -->
                      <tr>
                        <td class="ticket-label" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; color: #64748b;">
                          Subject
                        </td>
                        <td class="ticket-value" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; font-weight: 600; color: #0f172a; text-align: right; word-break: break-word; overflow-wrap: anywhere;">
                          ${ticketSubject}
                        </td>
                      </tr>
                      <!-- Row: Category -->
                      <tr>
                        <td class="ticket-label" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; color: #64748b;">
                          Category
                        </td>
                        <td class="ticket-value" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; font-weight: 600; color: #2563eb; text-align: right; word-break: break-word; overflow-wrap: anywhere;">
                          ${categoryFormatted}
                        </td>
                      </tr>
                      <!-- Row: Assessment (if present) -->
                      ${params.quizTitle ? `
                      <tr>
                        <td class="ticket-label" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; color: #64748b;">
                          Assessment
                        </td>
                        <td class="ticket-value" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; font-weight: 600; color: #0f172a; text-align: right; word-break: break-word; overflow-wrap: anywhere;">
                          ${assessmentTitle}
                        </td>
                      </tr>
                      ` : ''}
                      <!-- Row: Resolved By -->
                      <tr>
                        <td class="ticket-label" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; color: #64748b;">
                          Resolved By
                        </td>
                        <td class="ticket-value" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; font-weight: 600; color: #0f172a; text-align: right; word-break: break-word; overflow-wrap: anywhere;">
                          ${resolvedBySafe}
                        </td>
                      </tr>
                      <!-- Row: Status -->
                      <tr>
                        <td class="ticket-label" style="padding: 11px 18px; font-size: 13px; color: #64748b;">
                          Status
                        </td>
                        <td class="ticket-value" style="padding: 11px 18px; font-size: 13px; font-weight: 700; color: #047857; text-align: right; word-break: break-word; overflow-wrap: anywhere;">
                          ${statusLabel.toUpperCase()}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <!-- Additional Instructions & Support Note -->
                <tr>
                  <td style="font-size: 13px; line-height: 1.6; color: #64748b; padding-bottom: 20px; word-break: break-word; overflow-wrap: anywhere;">
                    <strong style="display: block; color: #475569; margin-bottom: 4px;">This is an automated email, please do not reply to this email.</strong>
                    This is an automated administrative notification delivered to both the candidate (<strong>${studentEmailSafe}</strong>) and submitting professor (<strong>${profEmailSafe}</strong>). If you have further questions or require follow-up, please submit a new ticket or reach out through the UET portal.
                  </td>
                </tr>

                <!-- Sign-off -->
                <tr>
                  <td style="font-size: 13px; line-height: 1.5; color: #334155;">
                    Best regards,<br/>
                    <strong style="color: #0f172a; font-size: 14px;">Academic Support & Integrity Team</strong>
                  </td>
                </tr>

              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 22px 32px;" class="mobile-padding">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" style="font-size: 12px; line-height: 1.5; color: #64748b; text-align: center;">
                    <div style="font-weight: 600; color: #475569; margin-bottom: 4px;">
                      University of Engineering and Technology (UET) Lahore
                    </div>
                    <div style="color: #94a3b8; font-size: 11px;">
                      Academic Integrity & Online Examination Portal
                    </div>
                    <div style="color: #cbd5e1; font-size: 11px; margin-top: 8px;">
                      © ${new Date().getFullYear()} UET Lahore. All rights reserved.
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>
        <!-- End Main Card -->

      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  const payload = {
    sender: {
      name: senderName,
      email: senderEmail
    },
    to: recipients,
    subject: `[Resolved] Ticket #${ticketId}: "${ticketSubject}" - Submitted by ${profEmailSafe}`,
    htmlContent: htmlContent
  };

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "accept": "application/json",
      "api-key": apiKey,
      "content-type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error("Brevo API Email Dispatch Error:", response.status, errorText);
    throw new Error(`Brevo HTTP ${response.status}: ${errorText}`);
  }

  const responseData = await response.json();
  return {
    success: true,
    messageId: responseData.messageId || "sent",
    recipientsSent: recipients.map(r => r.email),
    data: responseData
  };
}

export interface StudentTestDetail {
  quizTitle: string;
  dateStr: string;
  scoreText: string;
  violationsCount: number;
  status: string;
}

export interface SendMonthlyReportEmailParams {
  toEmail: string;
  toName: string;
  monthName: string;
  testsAttempted: number;
  averageScorePct: number;
  totalScore?: number;
  totalMaxScore?: number;
  totalViolations: number;
  finalStatus: string;
  sections?: string[];
  testDetails?: StudentTestDetail[];
  adminRemarks?: string;
  generatedAt?: number;
}

export async function sendBrevoMonthlyReportEmail(params: SendMonthlyReportEmailParams) {
  const apiKey = 
    process.env.BREVO_API_KEY?.trim() || 
    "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";
  
  const senderEmail = 
    process.env.BREVO_SENDER_EMAIL?.trim() || 
    "7syedmudassarali@gmail.com";
    
  const senderName = 
    process.env.BREVO_SENDER_NAME?.trim() || 
    "UET Lahore Academic Support";

  if (!params.toEmail || !params.toEmail.includes("@")) {
    throw new Error(`Invalid recipient email address: "${params.toEmail}"`);
  }

  const studentName = escapeHtml(params.toName || "Student");
  const monthName = escapeHtml(params.monthName || "Current Month");
  const testsAttempted = params.testsAttempted || 0;
  const avgScore = params.averageScorePct !== undefined && params.averageScorePct !== null ? `${params.averageScorePct}%` : "N/A";
  const breaches = params.totalViolations || 0;
  const finalStatus = escapeHtml(params.finalStatus || "Good Standing");
  const sectionsList = params.sections && params.sections.length > 0 ? escapeHtml(params.sections.join(", ")) : "General";
  const adminRemarksText = escapeHtml(params.adminRemarks || "").replace(/\n/g, "<br/>");
  
  const isSecurityClean = breaches === 0;
  const statusBadgeBg = !isSecurityClean ? "#fef2f2" : (params.averageScorePct >= 50 ? "#ecfdf5" : "#fffbeb");
  const statusBadgeBorder = !isSecurityClean ? "#fecaca" : (params.averageScorePct >= 50 ? "#a7f3d0" : "#fde68a");
  const statusBadgeColor = !isSecurityClean ? "#b91c1c" : (params.averageScorePct >= 50 ? "#047857" : "#b45309");

  const preheaderText = `Official Monthly Examination & Integrity Report for ${monthName} - ${studentName}`;

  const testsTableHtml = params.testDetails && params.testDetails.length > 0 ? `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; margin-top: 18px;">
      <tr>
        <td colspan="4" style="background-color: #f8fafc; padding: 12px 16px; border-bottom: 1px solid #e2e8f0; font-size: 11px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.05em;">
          Individual Assessment Details (${monthName})
        </td>
      </tr>
      <tr style="background-color: #f1f5f9; border-bottom: 1px solid #e2e8f0;">
        <th align="left" style="padding: 9px 14px; font-size: 11px; font-weight: 600; color: #64748b;">Assessment</th>
        <th align="center" style="padding: 9px 10px; font-size: 11px; font-weight: 600; color: #64748b;">Date</th>
        <th align="center" style="padding: 9px 10px; font-size: 11px; font-weight: 600; color: #64748b;">Score</th>
        <th align="right" style="padding: 9px 14px; font-size: 11px; font-weight: 600; color: #64748b;">Integrity Status</th>
      </tr>
      ${params.testDetails.map((t, idx) => `
        <tr style="border-bottom: ${idx === params.testDetails!.length - 1 ? 'none' : '1px solid #f1f5f9'};">
          <td style="padding: 10px 14px; font-size: 12px; font-weight: 600; color: #0f172a;" valign="middle">
            ${escapeHtml(t.quizTitle)}
          </td>
          <td align="center" style="padding: 10px 10px; font-size: 12px; color: #64748b; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;" valign="middle">
            ${escapeHtml(t.dateStr)}
          </td>
          <td align="center" style="padding: 10px 10px; font-size: 12px; font-weight: 700; color: #2563eb;" valign="middle">
            ${escapeHtml(t.scoreText)}
          </td>
          <td align="right" style="padding: 10px 14px;" valign="middle">
            ${t.violationsCount > 0 ? `
              <span style="display: inline-block; background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 4px; padding: 2px 6px; font-size: 11px; font-weight: 700; color: #b91c1c;">
                ${t.violationsCount} Flag${t.violationsCount > 1 ? 's' : ''}
              </span>
            ` : `
              <span style="display: inline-block; background-color: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 4px; padding: 2px 6px; font-size: 11px; font-weight: 700; color: #047857;">
                Clean
              </span>
            `}
          </td>
        </tr>
      `).join("")}
    </table>
  ` : `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 10px; margin-top: 16px;">
      <tr>
        <td style="padding: 18px; text-align: center; font-size: 13px; color: #64748b;">
          No tests or examinations recorded for this student during ${monthName}.
        </td>
      </tr>
    </table>
  `;

  const htmlContent = `
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Monthly Performance Report - ${monthName}</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, h1, h2, h3, p, span, a { font-family: Arial, sans-serif !important; }
  </style>
  <![endif]-->
  <style type="text/css">
    body {
      margin: 0 !important;
      padding: 0 !important;
      background-color: #f1f5f9 !important;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
      color: #334155;
    }
    table {
      border-spacing: 0;
      border-collapse: collapse;
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }
    td {
      padding: 0;
    }
    .email-card {
      width: 100%;
      max-width: 600px;
      margin: 0 auto;
    }
    @media screen and (max-width: 600px) {
      .email-card {
        width: 100% !important;
      }
      .mobile-padding {
        padding: 22px 18px !important;
      }
      .metric-row {
        display: block !important;
        width: 100% !important;
      }
      .metric-cell {
        display: block !important;
        width: 100% !important;
        margin-bottom: 10px !important;
        box-sizing: border-box !important;
        clear: both !important;
      }
      .metric-spacer, .metric-row-spacer {
        display: none !important;
        height: 0 !important;
        width: 0 !important;
        padding: 0 !important;
        font-size: 0 !important;
        line-height: 0 !important;
      }
    }
  </style>
</head>
<body style="margin:0; padding:0; background-color:#f1f5f9; color:#334155;">
  <!-- Preheader text -->
  <div style="display:none; font-size:1px; color:#f1f5f9; line-height:1px; max-height:0px; max-width:0px; opacity:0; overflow:hidden; mso-hide:all;">
    ${preheaderText}
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f1f5f9; table-layout:fixed;">
    <tr>
      <td align="center" style="padding: 32px 16px 48px 16px;">
        
        <!-- Brand Profile Logo Above Card -->
        <div style="text-align: center; margin-bottom: 22px;">
          <img
            src="${PORTAL_LOGO_URL}"
            alt="Quiz Portal"
            width="72"
            height="72"
            style="display: block; margin: 0 auto; width: 72px; height: 72px; border-radius: 50%; object-fit: cover; border: 3px solid #ffffff; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08);"
          />
        </div>

        <!-- Main Container Card -->
        <table role="presentation" class="email-card" cellpadding="0" cellspacing="0" border="0" style="max-width:600px; width:100%; background-color:#ffffff; border-radius:14px; border:1px solid #e2e8f0; overflow:hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03);">
          
          <!-- Top Accent Brand Line -->
          <tr>
            <td height="4" style="background-color: #2563eb; line-height:4px; font-size:1px;">&nbsp;</td>
          </tr>

          <!-- Header Bar -->
          <tr>
            <td style="padding: 24px 30px 20px 30px; border-bottom: 1px solid #f1f5f9;" class="mobile-padding">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td valign="middle">
                    <div style="font-size: 16px; font-weight: 700; color: #0f172a; letter-spacing: -0.01em;">
                      UET Lahore
                    </div>
                    <div style="font-size: 12px; color: #64748b;">
                      Academic Support & Examination Portal
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Content Area -->
          <tr>
            <td style="padding: 28px 30px 24px 30px;" class="mobile-padding">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                
                <!-- Status Badge -->
                <tr>
                  <td style="padding-bottom: 12px;">
                    <span style="display: inline-block; background-color: ${statusBadgeBg}; border: 1px solid ${statusBadgeBorder}; border-radius: 9999px; padding: 4px 14px; font-size: 12px; font-weight: 700; color: ${statusBadgeColor};">
                      ${finalStatus}
                    </span>
                  </td>
                </tr>

                <!-- Heading -->
                <tr>
                  <td style="padding-bottom: 18px;">
                    <h1 style="margin: 0; font-size: 21px; font-weight: 700; color: #0f172a; line-height: 1.35; letter-spacing: -0.02em;">
                      Monthly Academic & Proctoring Report
                    </h1>
                  </td>
                </tr>

                <!-- Salutation -->
                <tr>
                  <td style="font-size: 14px; line-height: 1.65; color: #334155; padding-bottom: 20px;">
                    Dear <strong style="color: #0f172a;">${studentName}</strong>,
                    <br/><br/>
                    Here is your official evaluation summary for <strong>${monthName}</strong> covering all assessments taken, overall score average, and proctoring integrity records.
                  </td>
                </tr>

                <!-- 4-Block Metrics Grid -->
                <tr>
                  <td style="padding-bottom: 22px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr class="metric-row">
                        <!-- Metric 1: Tests Given -->
                        <td width="48%" class="metric-cell" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px;" valign="top">
                          <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.05em; margin-bottom: 4px;">
                            Tests Attempted
                          </div>
                          <div style="font-size: 22px; font-weight: 800; color: #0f172a;">
                            ${testsAttempted} <span style="font-size: 13px; font-weight: 500; color: #64748b;">test${testsAttempted !== 1 ? 's' : ''}</span>
                          </div>
                        </td>
                        <td width="4%" class="metric-spacer">&nbsp;</td>
                        <!-- Metric 2: Average Score -->
                        <td width="48%" class="metric-cell" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px;" valign="top">
                          <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.05em; margin-bottom: 4px;">
                            Average Score
                          </div>
                          <div style="font-size: 22px; font-weight: 800; color: #2563eb;">
                            ${avgScore}
                          </div>
                        </td>
                      </tr>
                      <tr class="metric-row-spacer"><td height="10" colspan="3"></td></tr>
                      <tr class="metric-row">
                        <!-- Metric 3: Security Breaches -->
                        <td width="48%" class="metric-cell" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px;" valign="top">
                          <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.05em; margin-bottom: 4px;">
                            Security Breaches
                          </div>
                          <div style="font-size: 22px; font-weight: 800; color: ${breaches > 0 ? '#b91c1c' : '#047857'};">
                            ${breaches} <span style="font-size: 12px; font-weight: 600; color: ${breaches > 0 ? '#b91c1c' : '#047857'};">(${breaches === 0 ? 'Clean' : 'Flagged'})</span>
                          </div>
                        </td>
                        <td width="4%" class="metric-spacer">&nbsp;</td>
                        <!-- Metric 4: Final Standing -->
                        <td width="48%" class="metric-cell" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px;" valign="top">
                          <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.05em; margin-bottom: 4px;">
                            Final Status
                          </div>
                          <div style="font-size: 15px; font-weight: 800; color: ${statusBadgeColor}; margin-top: 4px;">
                            ${finalStatus}
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <!-- Detailed Tests Table -->
                <tr>
                  <td style="padding-bottom: 22px;">
                    ${testsTableHtml}
                  </td>
                </tr>

                <!-- Optional Faculty Remarks Callout -->
                ${adminRemarksText ? `
                <tr>
                  <td style="padding-bottom: 22px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f8fafc; border-left: 4px solid #2563eb; border-top: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; border-radius: 8px;">
                      <tr>
                        <td style="padding: 14px 16px;">
                          <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #1e40af; margin-bottom: 4px;">
                            Faculty & Administration Remarks
                          </div>
                          <div style="font-size: 13px; line-height: 1.6; color: #1e293b;">
                            ${adminRemarksText}
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                ` : ''}

                <!-- Notice / Disclaimer -->
                <tr>
                  <td style="font-size: 13px; line-height: 1.6; color: #64748b; padding-bottom: 20px;">
                    This is an automated administrative notification, please do not reply directly to this email. If you have further questions or require follow-up, please submit a new ticket or reach out to your instructor directly through the UET portal.
                  </td>
                </tr>

                <!-- Sign-off -->
                <tr>
                  <td style="font-size: 13px; line-height: 1.5; color: #334155;">
                    Best regards,<br/>
                    <strong style="color: #0f172a; font-size: 14px;">Academic Support & Integrity Team</strong>
                  </td>
                </tr>

              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px 30px;" class="mobile-padding">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" style="font-size: 12px; line-height: 1.5; color: #64748b; text-align: center;">
                    <div style="font-weight: 600; color: #475569; margin-bottom: 4px;">
                      University of Engineering and Technology (UET) Lahore
                    </div>
                    <div style="color: #94a3b8; font-size: 11px;">
                      Academic Integrity & Online Examination Portal
                    </div>
                    <div style="color: #cbd5e1; font-size: 11px; margin-top: 8px;">
                      © ${new Date().getFullYear()} UET Lahore. All rights reserved.
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>
        <!-- End Main Card -->

      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  const payload = {
    sender: {
      name: senderName,
      email: senderEmail
    },
    to: [
      {
        email: params.toEmail.trim(),
        name: params.toName?.trim() || params.toEmail.trim()
      }
    ],
    subject: `[Monthly Report] ${monthName} Performance & Integrity Evaluation - UET Lahore`,
    htmlContent: htmlContent
  };

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "accept": "application/json",
      "api-key": apiKey,
      "content-type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error("Brevo Monthly Report Dispatch Error:", response.status, errorText);
    throw new Error(`Brevo HTTP ${response.status}: ${errorText}`);
  }

  const responseData = await response.json();
  return {
    success: true,
    messageId: responseData.messageId || "sent",
    data: responseData
  };
}

export interface SendComplaintSubmissionEmailParams {
  studentEmail: string;
  studentName?: string;
  professorEmail: string;
  professorName?: string;
  subject: string;
  category?: string;
  quizTitle?: string;
  description: string;
  complaintId?: string;
}

export async function sendBrevoComplaintSubmittedEmail(params: SendComplaintSubmissionEmailParams) {
  const apiKey = 
    process.env.BREVO_API_KEY?.trim() || 
    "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";
  
  const senderEmail = 
    process.env.BREVO_SENDER_EMAIL?.trim() || 
    "7syedmudassarali@gmail.com";
    
  const senderName = 
    process.env.BREVO_SENDER_NAME?.trim() || 
    "UET Lahore Academic Support";

  const studentEmail = params.studentEmail?.trim();
  const profEmail = params.professorEmail?.trim();

  if (!studentEmail && !profEmail) {
    throw new Error("At least one valid recipient email is required");
  }

  // Collect unique recipients
  const recipientsMap = new Map<string, string>();
  if (studentEmail && studentEmail.includes("@")) {
    recipientsMap.set(studentEmail.toLowerCase(), params.studentName || studentEmail);
  }
  if (profEmail && profEmail.includes("@")) {
    recipientsMap.set(profEmail.toLowerCase(), params.professorName || profEmail);
  }

  const recipients = Array.from(recipientsMap.entries()).map(([email, name]) => ({
    email,
    name
  }));

  if (recipients.length === 0) {
    throw new Error("No valid email addresses found to receive notification");
  }

  const studentEmailSafe = escapeHtml(studentEmail || "N/A");
  const profEmailSafe = escapeHtml(profEmail || "N/A");
  const subjectSafe = escapeHtml(params.subject || "Academic Complaint / Grievance");
  const categorySafe = escapeHtml((params.category || "General").replace(/_/g, " ").toUpperCase());
  const quizTitleSafe = escapeHtml(params.quizTitle || "N/A");
  const descriptionSafe = escapeHtml(params.description || "").replace(/\n/g, "<br/>");

  const dateStr = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });

  const htmlContent = `
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Academic Grievance Filed - Submitted by ${profEmailSafe}</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, h1, h2, h3, p, span, a { font-family: Arial, sans-serif !important; }
  </style>
  <![endif]-->
  <style type="text/css">
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      min-width: 100% !important;
      background-color: #f1f5f9 !important;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
      color: #334155;
    }
    table {
      border-spacing: 0;
      border-collapse: collapse;
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }
    td {
      padding: 0;
    }
    .email-card {
      width: 100%;
      max-width: 580px;
      margin: 0 auto;
    }
    @media screen and (max-width: 600px) {
      .outer-padding {
        padding: 20px 12px 32px 12px !important;
      }
      .email-card {
        width: 100% !important;
        max-width: 100% !important;
        margin: 0 auto !important;
      }
      .mobile-padding {
        padding: 22px 18px !important;
      }
      .header-cell {
        display: block !important;
        width: 100% !important;
        text-align: center !important;
      }
      .header-badge-cell {
        padding-top: 10px !important;
      }
      .ticket-label,
      .ticket-value {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
        box-sizing: border-box !important;
        word-break: break-word !important;
        overflow-wrap: anywhere !important;
      }
      .ticket-label {
        padding: 10px 14px 2px 14px !important;
        border-bottom: none !important;
        font-size: 11px !important;
        text-transform: uppercase !important;
        letter-spacing: 0.04em !important;
      }
      .ticket-value {
        padding: 0 14px 10px 14px !important;
      }
    }
  </style>
</head>
<body style="margin:0; padding:0; width:100%; background-color:#f1f5f9; color:#334155;">
  <!-- Preheader text hidden in inbox preview -->
  <div style="display:none; font-size:1px; color:#f1f5f9; line-height:1px; max-height:0px; max-width:0px; opacity:0; overflow:hidden; mso-hide:all;">
    New grievance ticket filed by Professor ${profEmailSafe} regarding ${studentEmailSafe}: "${subjectSafe}".
  </div>

  <table role="presentation" width="100%" align="center" cellpadding="0" cellspacing="0" border="0" style="width:100%; margin:0 auto; background-color:#f1f5f9;">
    <tr>
      <td align="center" class="outer-padding" style="padding: 32px 16px 48px 16px; text-align: center;">
        
        <!-- Brand Profile Logo Above Card -->
        <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin: 0 auto 22px auto;">
          <tr>
            <td align="center" style="text-align: center;">
              <img
                src="${PORTAL_LOGO_URL}"
                alt="Quiz Portal"
                width="72"
                height="72"
                style="display: block; margin: 0 auto; width: 72px; height: 72px; border-radius: 50%; object-fit: cover; border: 3px solid #ffffff; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08);"
              />
            </td>
          </tr>
        </table>

        <!-- Main Email Container Card -->
        <table role="presentation" align="center" class="email-card" cellpadding="0" cellspacing="0" border="0" style="max-width:580px; width:100%; margin:0 auto; text-align:left; background-color:#ffffff; border-radius:14px; border:1px solid #e2e8f0; overflow:hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03);">
          
          <!-- Top Accent Brand Line -->
          <tr>
            <td height="4" style="background-color: #4f46e5; line-height:4px; font-size:1px;">&nbsp;</td>
          </tr>

          <!-- Header Bar -->
          <tr>
            <td style="padding: 24px 30px 20px 30px; border-bottom: 1px solid #f1f5f9;" class="mobile-padding">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td class="header-cell" valign="middle">
                    <div style="font-size: 15px; font-weight: 700; color: #0f172a; letter-spacing: -0.01em;">
                      UET Lahore
                    </div>
                    <div style="font-size: 12px; color: #64748b;">
                      Academic Support & Examination Portal
                    </div>
                  </td>
                  <td class="header-cell header-badge-cell" align="right" valign="middle">
                    <span style="display: inline-block; max-width: 100%; box-sizing: border-box; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 4px 10px; font-size: 11px; font-weight: 600; color: #4338ca; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; word-break: break-word; overflow-wrap: anywhere;">
                      Submitted by: ${profEmailSafe}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body Content Area -->
          <tr>
            <td style="padding: 32px 32px 24px 32px;" class="mobile-padding">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                
                <!-- Status Badge -->
                <tr>
                  <td style="padding-bottom: 14px;">
                    <span style="display: inline-block; background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 9999px; padding: 4px 12px; font-size: 12px; font-weight: 700; color: #1d4ed8;">
                      ● Grievance Ticket Filed
                    </span>
                  </td>
                </tr>

                <!-- Heading -->
                <tr>
                  <td style="padding-bottom: 20px;">
                    <h1 style="margin: 0; font-size: 22px; font-weight: 700; color: #0f172a; line-height: 1.35; letter-spacing: -0.02em;">
                      Academic grievance ticket recorded
                    </h1>
                    <div style="font-size: 13px; color: #64748b; margin-top: 4px;">
                      Recorded on ${dateStr}
                    </div>
                  </td>
                </tr>

                <!-- Salutation & Summary -->
                <tr>
                  <td style="font-size: 14px; line-height: 1.65; color: #334155; padding-bottom: 22px; word-break: break-word; overflow-wrap: anywhere;">
                    Hello <strong style="color: #0f172a;">${escapeHtml(params.studentName || studentEmailSafe)}</strong>,
                    <br/><br/>
                    This is an automated notification to inform you that Professor <strong style="color: #1e40af;">${profEmailSafe}</strong> has submitted an official academic grievance ticket regarding <strong style="color: #0f172a;">"${subjectSafe}"</strong>.
                  </td>
                </tr>

                <!-- Official Statement / Grievance Description Callout -->
                <tr>
                  <td style="padding-bottom: 24px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f8fafc; border-left: 4px solid #4f46e5; border-top: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
                      <tr>
                        <td style="padding: 16px 18px; word-break: break-word; overflow-wrap: anywhere;">
                          <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #3730a3; margin-bottom: 6px;">
                            Professor Statement & Grievance Description
                          </div>
                          <div style="font-size: 14px; line-height: 1.6; color: #1e293b;">
                            ${descriptionSafe}
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <!-- Ticket Details Summary Table -->
                <tr>
                  <td style="padding-bottom: 26px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
                      <tr>
                        <td colspan="2" style="background-color: #f8fafc; padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 11px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.05em;">
                          Ticket Information
                        </td>
                      </tr>
                      <!-- Row: Submitted By -->
                      <tr>
                        <td class="ticket-label" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; color: #64748b; width: 38%;">
                          Submitted By
                        </td>
                        <td class="ticket-value" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; font-weight: 700; color: #4338ca; text-align: right; width: 62%; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; word-break: break-word; overflow-wrap: anywhere;">
                          ${profEmailSafe}
                        </td>
                      </tr>
                      <!-- Row: Candidate Email -->
                      <tr>
                        <td class="ticket-label" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; color: #64748b;">
                          Candidate Email
                        </td>
                        <td class="ticket-value" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; font-weight: 600; color: #0f172a; text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; word-break: break-word; overflow-wrap: anywhere;">
                          ${studentEmailSafe}
                        </td>
                      </tr>
                      <!-- Row: Subject -->
                      <tr>
                        <td class="ticket-label" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; color: #64748b;">
                          Subject
                        </td>
                        <td class="ticket-value" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; font-weight: 600; color: #0f172a; text-align: right; word-break: break-word; overflow-wrap: anywhere;">
                          ${subjectSafe}
                        </td>
                      </tr>
                      <!-- Row: Category -->
                      <tr>
                        <td class="ticket-label" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; color: #64748b;">
                          Category
                        </td>
                        <td class="ticket-value" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; font-weight: 600; color: #2563eb; text-align: right; word-break: break-word; overflow-wrap: anywhere;">
                          ${categorySafe}
                        </td>
                      </tr>
                      <!-- Row: Assessment (if present) -->
                      ${params.quizTitle ? `
                      <tr>
                        <td class="ticket-label" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; color: #64748b;">
                          Assessment
                        </td>
                        <td class="ticket-value" style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; font-weight: 600; color: #0f172a; text-align: right; word-break: break-word; overflow-wrap: anywhere;">
                          ${quizTitleSafe}
                        </td>
                      </tr>
                      ` : ''}
                      <!-- Row: Status -->
                      <tr>
                        <td class="ticket-label" style="padding: 11px 18px; font-size: 13px; color: #64748b;">
                          Status
                        </td>
                        <td class="ticket-value" style="padding: 11px 18px; font-size: 13px; font-weight: 700; color: #d97706; text-align: right; word-break: break-word; overflow-wrap: anywhere;">
                          OPEN / UNDER REVIEW
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <!-- Additional Instructions & Support Note -->
                <tr>
                  <td style="font-size: 13px; line-height: 1.6; color: #64748b; padding-bottom: 20px; word-break: break-word; overflow-wrap: anywhere;">
                    <strong style="display: block; color: #475569; margin-bottom: 4px;">This is an automated email, please do not reply to this email.</strong>
                    This is an automated notification from the examination portal. Administrative officers and department coordinators will review the grievance and provide an update through the portal upon resolution.
                  </td>
                </tr>

                <!-- Sign-off -->
                <tr>
                  <td style="font-size: 13px; line-height: 1.5; color: #334155;">
                    Best regards,<br/>
                    <strong style="color: #0f172a; font-size: 14px;">Academic Support & Integrity Team</strong>
                  </td>
                </tr>

              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 22px 32px;" class="mobile-padding">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" style="font-size: 12px; line-height: 1.5; color: #64748b; text-align: center;">
                    <div style="font-weight: 600; color: #475569; margin-bottom: 4px;">
                      University of Engineering and Technology (UET) Lahore
                    </div>
                    <div style="color: #94a3b8; font-size: 11px;">
                      Academic Integrity & Online Examination Portal
                    </div>
                    <div style="color: #cbd5e1; font-size: 11px; margin-top: 8px;">
                      © ${new Date().getFullYear()} UET Lahore. All rights reserved.
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>
        <!-- End Main Card -->

      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  const payload = {
    sender: {
      name: senderName,
      email: senderEmail
    },
    to: recipients,
    subject: `[Grievance Ticket] Submitted by ${profEmailSafe}: "${subjectSafe}"`,
    htmlContent: htmlContent
  };

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "accept": "application/json",
      "api-key": apiKey,
      "content-type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error("Brevo Complaint Submission Email Error:", response.status, errorText);
    throw new Error(`Brevo HTTP ${response.status}: ${errorText}`);
  }

  const responseData = await response.json();
  return {
    success: true,
    messageId: responseData.messageId || "sent",
    recipientsSent: recipients.map(r => r.email),
    data: responseData
  };
}

export interface SendApplicationDecisionEmailParams {
  toEmail: string;
  toName?: string;
  appliedRole: "section_leader" | "learner" | string;
  decision: "approved" | "rejected";
  preferredDay?: string;
  preferredTime?: string;
  institutionName?: string;
  reviewerNote?: string;
  reviewedBy?: string;
  reviewedAt?: number;
  applicationId?: string;
  meetingUrl?: string;
  sectionName?: string;
}

export async function sendBrevoApplicationDecisionEmail(params: SendApplicationDecisionEmailParams) {
  const apiKey =
    process.env.BREVO_API_KEY?.trim() ||
    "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";

  const senderEmail =
    process.env.BREVO_SENDER_EMAIL?.trim() ||
    "7syedmudassarali@gmail.com";

  const senderName =
    process.env.BREVO_SENDER_NAME?.trim() ||
    "UET Lahore Academic Support";

  const toEmail = params.toEmail?.trim() || "";
  if (!toEmail || !toEmail.includes("@")) {
    throw new Error(`Invalid applicant email address provided ("${toEmail}")`);
  }

  const applicantName = escapeHtml(params.toName?.trim() || toEmail);
  const roleLabel = params.appliedRole === "section_leader" ? "Section Leader" : "Learner";
  const isApproved = params.decision === "approved";
  const decisionLabel = isApproved ? "Accepted" : "Rejected";
  const badgeBg = isApproved ? "#ecfdf5" : "#fef2f2";
  const badgeBorder = isApproved ? "#a7f3d0" : "#fecaca";
  const badgeColor = isApproved ? "#047857" : "#b91c1c";
  const accentColor = isApproved ? "#059669" : "#dc2626";

  const dateStr = new Date(params.reviewedAt || Date.now()).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });

  const institutionSafe = escapeHtml(params.institutionName || "Not specified");
  const scheduleSafe =
    params.preferredDay && params.preferredTime
      ? escapeHtml(`${params.preferredDay} • ${params.preferredTime}`)
      : escapeHtml(params.preferredDay || params.preferredTime || "Not specified");
  const noteSafe = escapeHtml(params.reviewerNote || "").replace(/\n/g, "<br/>");
  const appIdSafe = escapeHtml(params.applicationId || "N/A");
  const reviewedBySafe = escapeHtml(params.reviewedBy || "Academic Administration");
  const meetingUrlSafe = params.meetingUrl ? escapeHtml(params.meetingUrl) : "";
  const sectionNameSafe = params.sectionName ? escapeHtml(params.sectionName) : "";

  const headline = isApproved
    ? `Congratulations! Your ${roleLabel} Application Has Been Accepted`
    : `Update on Your ${roleLabel} Application`;

  const introCopy = isApproved
    ? `We are pleased to inform you that your application to join the UET Lahore Academic Portal as a <strong>${escapeHtml(roleLabel)}</strong> has been reviewed and <strong>accepted</strong>.`
    : `Thank you for submitting your application to join as a <strong>${escapeHtml(roleLabel)}</strong>. After careful review, we regret to inform you that your application was <strong>not accepted</strong> at this time.`;

  const htmlContent = `
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>${escapeHtml(roleLabel)} Application ${decisionLabel}</title>
</head>
<body style="margin:0; padding:0; background-color:#f1f5f9; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color:#334155;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f1f5f9; padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px; background-color:#ffffff; border-radius:16px; overflow:hidden; border:1px solid #e2e8f0;">
          <tr>
            <td style="background-color:#0f172a; padding:24px 28px; border-bottom:4px solid ${accentColor};">
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="48" valign="middle">
                    <img src="${PORTAL_LOGO_URL}" alt="UET Logo" width="40" height="40" style="border-radius:999px; display:block;" />
                  </td>
                  <td style="padding-left:14px;" valign="middle">
                    <p style="margin:0; font-size:11px; font-weight:700; letter-spacing:1.4px; text-transform:uppercase; color:#94a3b8;">
                      UET Lahore Assessment Portal
                    </p>
                    <h1 style="margin:4px 0 0 0; font-size:18px; font-weight:800; color:#ffffff;">
                      Application Status Notification
                    </h1>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:28px;">
              <div style="margin-bottom:18px;">
                <span style="display:inline-block; padding:6px 12px; border-radius:999px; background-color:${badgeBg}; border:1px solid ${badgeBorder}; color:${badgeColor}; font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:1px;">
                  ${decisionLabel} · ${escapeHtml(roleLabel)}
                </span>
              </div>

              <h2 style="margin:0 0 12px 0; font-size:20px; font-weight:800; color:#0f172a; line-height:1.3;">
                ${headline}
              </h2>

              <p style="margin:0 0 14px 0; font-size:14px; line-height:1.6; color:#334155;">
                Dear ${applicantName},
              </p>

              <p style="margin:0 0 22px 0; font-size:14px; line-height:1.65; color:#475569;">
                ${introCopy}
              </p>

              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; margin-bottom:20px;">
                <tr>
                  <td style="padding:16px 18px;">
                    <p style="margin:0 0 10px 0; font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:1px; color:#64748b;">
                      Application Summary
                    </p>
                    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:13px; color:#334155;">
                      <tr>
                        <td style="padding:5px 0; color:#64748b; width:150px;">Applied Role:</td>
                        <td style="padding:5px 0; font-weight:700; color:#0f172a;">${escapeHtml(roleLabel)}</td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0; color:#64748b;">University / College:</td>
                        <td style="padding:5px 0; font-weight:600; color:#0f172a;">${institutionSafe}</td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0; color:#64748b;">Preferred Schedule:</td>
                        <td style="padding:5px 0; font-weight:600; color:#0f172a;">${scheduleSafe}</td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0; color:#64748b;">Decision Date:</td>
                        <td style="padding:5px 0; font-weight:600; color:#0f172a;">${escapeHtml(dateStr)}</td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0; color:#64748b;">Reviewed By:</td>
                        <td style="padding:5px 0; font-weight:600; color:#0f172a;">${reviewedBySafe}</td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0; color:#64748b;">Application ID:</td>
                        <td style="padding:5px 0; font-family:monospace; color:#475569;">${appIdSafe}</td>
                      </tr>
                      ${
                        isApproved && sectionNameSafe
                          ? `
                      <tr>
                        <td style="padding:5px 0; color:#64748b;">Assigned Section:</td>
                        <td style="padding:5px 0; font-weight:700; color:#0f172a;">${sectionNameSafe}</td>
                      </tr>
                      `
                          : ""
                      }
                      ${
                        isApproved && meetingUrlSafe
                          ? `
                      <tr>
                        <td style="padding:5px 0; color:#64748b;">Online Meeting Link:</td>
                        <td style="padding:5px 0;"><a href="${meetingUrlSafe}" style="color:#059669; font-weight:700; text-decoration:underline; word-break:break-all;">${meetingUrlSafe}</a></td>
                      </tr>
                      `
                          : ""
                      }
                    </table>
                  </td>
                </tr>
              </table>

              ${
                noteSafe
                  ? `
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f8fafc; border-left:4px solid ${accentColor}; border-radius:8px; margin-bottom:20px;">
                <tr>
                  <td style="padding:14px 16px;">
                    <p style="margin:0 0 6px 0; font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:1px; color:#64748b;">
                      Reviewer Note
                    </p>
                    <p style="margin:0; font-size:13px; line-height:1.6; color:#1e293b;">
                      ${noteSafe}
                    </p>
                  </td>
                </tr>
              </table>
              `
                  : ""
              }

              <p style="margin:0; font-size:13px; line-height:1.6; color:#64748b;">
                You can check your updated application status anytime by signing in to the UET Portal and opening the Apply section.
              </p>
            </td>
          </tr>

          <tr>
            <td style="background-color:#f8fafc; padding:18px 28px; border-top:1px solid #e2e8f0; text-align:center;">
              <p style="margin:0; font-size:11px; color:#94a3b8;">
                UET Lahore Quiz &amp; Assessment Platform · Automated Notification via Brevo
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  const payload = {
    sender: {
      name: senderName,
      email: senderEmail
    },
    to: [
      {
        email: toEmail,
        name: params.toName?.trim() || toEmail
      }
    ],
    subject: `[UET Portal] Your ${roleLabel} Application Has Been ${decisionLabel}`,
    htmlContent
  };

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      accept: "application/json",
      "api-key": apiKey,
      "content-type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error("Brevo Application Decision Email Error:", response.status, errorText);
    throw new Error(`Brevo HTTP ${response.status}: ${errorText}`);
  }

  const responseData = await response.json();
  return {
    success: true,
    messageId: responseData.messageId || "sent",
    recipientsSent: [toEmail],
    data: responseData
  };
}



