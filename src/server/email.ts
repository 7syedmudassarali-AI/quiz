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

export async function sendBrevoResolutionEmail(params: SendResolutionEmailParams) {
  const apiKey = 
    process.env.BREVO_API_KEY?.trim() || 
    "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";
  
  const senderEmail = 
    process.env.BREVO_SENDER_EMAIL?.trim() || 
    "7syedmudassarali@gmail.com";
    
  const senderName = 
    process.env.BREVO_SENDER_NAME?.trim() || 
    "Lockdown Proctor Academic Support";

  if (!params.toEmail || !params.toEmail.includes("@")) {
    throw new Error(`Invalid recipient email address: "${params.toEmail}"`);
  }

  const isResolved = params.status === "resolved";
  const statusLabel = isResolved ? "Resolved" : "Closed";
  const statusColor = isResolved ? "#10b981" : "#64748b";
  const statusBg = isResolved ? "rgba(16, 185, 129, 0.15)" : "rgba(100, 116, 139, 0.15)";
  const statusBorder = isResolved ? "rgba(16, 185, 129, 0.3)" : "rgba(100, 116, 139, 0.3)";

  const dateStr = new Date(params.resolvedAt || Date.now()).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short"
  });

  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Issue Ticket #${params.ticketId} - ${statusLabel}</title>
  <style>
    body { margin: 0; padding: 0; background-color: #0b0f19; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #e2e8f0; }
    .wrapper { width: 100%; max-width: 620px; margin: 30px auto; background-color: #111827; border: 1px solid #1f2937; border-radius: 20px; overflow: hidden; box-shadow: 0 20px 40px rgba(0,0,0,0.6); }
    .top-bar { background: linear-gradient(90deg, #4f46e5 0%, #06b6d4 100%); height: 6px; width: 100%; }
    .header { padding: 32px 32px 24px 32px; border-bottom: 1px solid #1f2937; }
    .badge { display: inline-block; padding: 6px 14px; border-radius: 9999px; font-weight: 800; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; background-color: ${statusBg}; color: ${statusColor}; border: 1px solid ${statusBorder}; }
    .title { font-size: 22px; font-weight: 800; color: #f9fafb; margin: 14px 0 6px 0; }
    .meta { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 12px; color: #9ca3af; }
    .content { padding: 32px; }
    .greeting { font-size: 15px; line-height: 1.6; color: #cbd5e1; margin-bottom: 20px; }
    .card-box { background-color: #0b0f19; border: 1px solid #1f2937; border-radius: 14px; padding: 20px; margin: 22px 0; }
    .box-title { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: #818cf8; margin-bottom: 10px; }
    .box-text { font-size: 14px; line-height: 1.65; color: #f3f4f6; white-space: pre-wrap; word-break: break-word; }
    .details-table { width: 100%; border-collapse: collapse; margin: 18px 0; font-size: 13px; }
    .details-table td { padding: 8px 0; border-bottom: 1px solid #1f2937; color: #9ca3af; }
    .details-table td.val { text-align: right; font-weight: 600; color: #e5e7eb; }
    .footer { background-color: #0b0f19; border-top: 1px solid #1f2937; padding: 24px 32px; font-size: 12px; color: #6b7280; text-align: center; line-height: 1.6; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="top-bar"></div>
    <div class="header">
      <span class="badge">${statusLabel}</span>
      <h1 class="title">Support Ticket ${statusLabel}</h1>
      <div class="meta">Ticket ID: #${params.ticketId} • ${dateStr}</div>
    </div>

    <div class="content">
      <p class="greeting">
        Hello <strong>${params.toName || "Student"}</strong>,<br><br>
        Your submitted grievance regarding <strong>"${params.subject}"</strong> has been reviewed by university administration and is now marked as <strong>${statusLabel.toUpperCase()}</strong>.
      </p>

      ${params.adminResponse ? `
      <div class="card-box" style="border-left: 4px solid #10b981;">
        <div class="box-title">Official Administrator Resolution & Feedback</div>
        <div class="box-text">${params.adminResponse}</div>
      </div>
      ` : ''}

      <table class="details-table">
        <tr>
          <td>Ticket Subject</td>
          <td class="val">${params.subject}</td>
        </tr>
        ${params.category ? `
        <tr>
          <td>Category</td>
          <td class="val">${params.category.replace('_', ' ').toUpperCase()}</td>
        </tr>
        ` : ''}
        ${params.quizTitle ? `
        <tr>
          <td>Associated Assessment</td>
          <td class="val">${params.quizTitle}</td>
        </tr>
        ` : ''}
        ${params.resolvedBy ? `
        <tr>
          <td>Processed By</td>
          <td class="val">${params.resolvedBy}</td>
        </tr>
        ` : ''}
        <tr>
          <td>Status</td>
          <td class="val" style="color: ${statusColor};">${statusLabel}</td>
        </tr>
      </table>

      <p style="font-size: 13px; line-height: 1.6; color: #9ca3af; margin-top: 24px;">
        If you have questions or require further assistance regarding this resolution, please feel free to reach out to faculty administration or reply to this ticket.
      </p>
    </div>

    <div class="footer">
      <strong>Lockdown Proctoring & Examination Security System</strong><br>
      Automated Ticket Resolution Service Powered by Brevo<br>
      © ${new Date().getFullYear()} University Assessment Portal. All rights reserved.
    </div>
  </div>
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
    subject: `[${statusLabel}] Your Issue Ticket: "${params.subject}" has been ${statusLabel}`,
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
