export interface SendResolutionEmailParams {
  toEmail: string;
  toName: string;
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

  if (!params.toEmail || !params.toEmail.includes("@")) {
    throw new Error(`Invalid recipient email address: "${params.toEmail}"`);
  }

  const isResolved = params.status === "resolved";
  const statusLabel = isResolved ? "Resolved" : "Closed";

  const dateStr = new Date(params.resolvedAt || Date.now()).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });

  const studentName = escapeHtml(params.toName || "Student");
  const ticketSubject = escapeHtml(params.subject || "Support Inquiry");
  const ticketId = escapeHtml(params.ticketId);
  const categoryFormatted = escapeHtml((params.category || "General").replace(/_/g, " ").toUpperCase());
  const assessmentTitle = escapeHtml(params.quizTitle || "N/A");
  const adminResponseText = escapeHtml(params.adminResponse || "").replace(/\n/g, "<br/>");

  const preheaderText = `Your ticket #${ticketId} regarding "${ticketSubject}" has been marked as resolved.`;

  const htmlContent = `
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Ticket #${ticketId} Resolved</title>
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
      max-width: 580px;
      margin: 0 auto;
    }
    @media screen and (max-width: 600px) {
      .email-card {
        width: 100% !important;
      }
      .mobile-padding {
        padding: 24px 20px !important;
      }
    }
  </style>
</head>
<body style="margin:0; padding:0; background-color:#f1f5f9; color:#334155;">
  <!-- Preheader text hidden in inbox preview -->
  <div style="display:none; font-size:1px; color:#f1f5f9; line-height:1px; max-height:0px; max-width:0px; opacity:0; overflow:hidden; mso-hide:all;">
    ${preheaderText}
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f1f5f9; table-layout:fixed;">
    <tr>
      <td align="center" style="padding: 36px 16px 48px 16px;">
        
        <!-- Main Email Container Card -->
        <table role="presentation" class="email-card" cellpadding="0" cellspacing="0" border="0" style="max-width:580px; width:100%; background-color:#ffffff; border-radius:14px; border:1px solid #e2e8f0; overflow:hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03);">
          
          <!-- Top Accent Brand Line -->
          <tr>
            <td height="4" style="background-color: #2563eb; line-height:4px; font-size:1px;">&nbsp;</td>
          </tr>

          <!-- Header Bar -->
          <tr>
            <td style="padding: 28px 32px 20px 32px; border-bottom: 1px solid #f1f5f9;" class="mobile-padding">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td valign="middle">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="padding-right: 10px; font-size: 20px; line-height: 1;">
                          🏛️
                        </td>
                        <td valign="middle">
                          <div style="font-size: 15px; font-weight: 700; color: #0f172a; letter-spacing: -0.01em;">
                            UET Lahore
                          </div>
                          <div style="font-size: 12px; color: #64748b;">
                            Academic Support & Examination Portal
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display: inline-block; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 4px 10px; font-size: 11px; font-weight: 600; color: #475569; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;">
                      #${ticketId}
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
                  <td style="font-size: 14px; line-height: 1.65; color: #334155; padding-bottom: 22px;">
                    Hello <strong style="color: #0f172a;">${studentName}</strong>,
                    <br/><br/>
                    We are following up to let you know that your support ticket regarding <strong style="color: #0f172a;">"${ticketSubject}"</strong> has been reviewed and marked as resolved by the administration team.
                  </td>
                </tr>

                <!-- Official Resolution Note Callout -->
                ${adminResponseText ? `
                <tr>
                  <td style="padding-bottom: 24px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f8fafc; border-left: 4px solid #10b981; border-top: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
                      <tr>
                        <td style="padding: 16px 18px;">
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
                      <!-- Row: Subject -->
                      <tr>
                        <td style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; color: #64748b; width: 35%;">
                          Subject
                        </td>
                        <td style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; font-weight: 600; color: #0f172a; text-align: right; width: 65%;">
                          ${ticketSubject}
                        </td>
                      </tr>
                      <!-- Row: Category -->
                      <tr>
                        <td style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; color: #64748b;">
                          Category
                        </td>
                        <td style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; font-weight: 600; color: #2563eb; text-align: right;">
                          ${categoryFormatted}
                        </td>
                      </tr>
                      <!-- Row: Assessment (if present) -->
                      ${params.quizTitle ? `
                      <tr>
                        <td style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; color: #64748b;">
                          Assessment
                        </td>
                        <td style="padding: 11px 18px; border-bottom: 1px solid #f1f5f9; font-size: 13px; font-weight: 600; color: #0f172a; text-align: right;">
                          ${assessmentTitle}
                        </td>
                      </tr>
                      ` : ''}
                      <!-- Row: Status -->
                      <tr>
                        <td style="padding: 11px 18px; font-size: 13px; color: #64748b;">
                          Status
                        </td>
                        <td style="padding: 11px 18px; font-size: 13px; font-weight: 700; color: #047857; text-align: right;">
                          ${statusLabel.toUpperCase()}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <!-- Additional Instructions & Support Note -->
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
    to: [
      {
        email: params.toEmail.trim(),
        name: params.toName?.trim() || params.toEmail.trim()
      }
    ],
    subject: `[Resolved] Ticket #${ticketId}: "${ticketSubject}" - Academic Support`,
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
    data: responseData
  };
}
