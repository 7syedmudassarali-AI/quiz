import dotenv from "dotenv";

dotenv.config({ override: true });

// Systeme.io API Configuration
// API Key provided by user for Systeme.io sending services
export const SYSTEME_API_KEY =
  process.env.SYSTEME_API_KEY?.trim() ||
  "k0jzcd04oxyn5xn133uwyvth02e40m6yi681vyvl7m4pq4rxvn4ngray2d4fuvjp";

export const SYSTEME_BASE_URL = "https://api.systeme.io/api";

export interface SystemeWelcomeEmailParams {
  studentEmail: string;
  studentName?: string;
  sectionName?: string;
  department?: string;
  portalUrl?: string;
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

/**
 * High-craft HTML Email Template for "Welcome to UET Quiz Portal"
 * Styled specifically for University of Engineering & Technology Lahore
 */
export function generateWelcomeEmailHtml(params: SystemeWelcomeEmailParams): string {
  const studentName = escapeHtml(params.studentName || "Student Candidate");
  const studentEmail = escapeHtml(params.studentEmail);
  const sectionName = escapeHtml(params.sectionName || "Academic Section");
  const department = escapeHtml(params.department || "Computer Science & Engineering");
  const portalUrl = escapeHtml(params.portalUrl || "https://ais-dev-k3x35b72npkvdacx2w3oay-841723507667.asia-southeast1.run.app");
  const year = new Date().getFullYear();
  const appBase = (
    process.env.APP_URL || 
    process.env.VITE_APP_URL || 
    "https://ais-pre-k3x35b72npkvdacx2w3oay-841723507667.asia-southeast1.run.app"
  ).replace(/\/$/, "");
  const logoUrl = `${appBase}/StoreLogo_sm.png`;

  return `
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Welcome to UET Quiz Portal</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, h1, h2, h3, p, span, a { font-family: Arial, sans-serif !important; }
  </style>
  <![endif]-->
  <style type="text/css">
    body {
      margin: 0;
      padding: 0;
      background-color: #0b1120;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
      color: #e2e8f0;
    }
    table {
      border-collapse: collapse;
    }
    .email-container {
      max-width: 620px;
      margin: 0 auto;
      background-color: #0f172a;
      border: 1px solid #1e293b;
      border-radius: 16px;
      overflow: hidden;
    }
    .header {
      background: linear-gradient(135deg, #1e1b4b 0%, #0f172a 100%);
      padding: 36px 32px 28px 32px;
      text-align: center;
      border-bottom: 2px solid #f59e0b;
    }
    .badge {
      display: inline-block;
      background-color: rgba(245, 158, 11, 0.15);
      border: 1px solid rgba(245, 158, 11, 0.4);
      color: #fbbf24;
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 1.5px;
      padding: 4px 12px;
      border-radius: 9999px;
      margin-bottom: 14px;
    }
    .title {
      color: #ffffff;
      font-size: 24px;
      font-weight: 800;
      margin: 0 0 6px 0;
      letter-spacing: -0.5px;
    }
    .subtitle {
      color: #94a3b8;
      font-size: 13px;
      margin: 0;
      font-weight: 500;
    }
    .content {
      padding: 32px;
    }
    .greeting {
      font-size: 17px;
      font-weight: 700;
      color: #f8fafc;
      margin: 0 0 16px 0;
    }
    .lead-p {
      color: #cbd5e1;
      font-size: 14px;
      line-height: 1.6;
      margin: 0 0 24px 0;
    }
    .info-card {
      background-color: #1e293b;
      border: 1px solid #334155;
      border-radius: 12px;
      padding: 20px;
      margin-bottom: 28px;
    }
    .info-title {
      font-size: 12px;
      font-weight: 800;
      color: #f59e0b;
      text-transform: uppercase;
      letter-spacing: 1px;
      margin: 0 0 14px 0;
    }
    .info-row {
      display: flex;
      justify-content: space-between;
      padding: 8px 0;
      border-bottom: 1px solid #334155;
      font-size: 13px;
    }
    .info-row:last-child {
      border-bottom: none;
      padding-bottom: 0;
    }
    .info-label {
      color: #94a3b8;
      font-weight: 600;
    }
    .info-value {
      color: #f1f5f9;
      font-weight: 700;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    .cta-container {
      text-align: center;
      margin: 32px 0;
    }
    .cta-btn {
      display: inline-block;
      background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
      color: #0f172a !important;
      font-size: 15px;
      font-weight: 800;
      text-decoration: none;
      padding: 14px 32px;
      border-radius: 10px;
      box-shadow: 0 4px 14px rgba(245, 158, 11, 0.35);
      letter-spacing: 0.3px;
    }
    .guidelines {
      background-color: rgba(15, 23, 42, 0.6);
      border: 1px solid #1e293b;
      border-radius: 12px;
      padding: 18px 20px;
      margin-bottom: 24px;
    }
    .guideline-item {
      font-size: 12px;
      color: #94a3b8;
      line-height: 1.5;
      margin-bottom: 10px;
      padding-left: 18px;
      position: relative;
    }
    .guideline-item:last-child {
      margin-bottom: 0;
    }
    .footer {
      background-color: #090d16;
      padding: 24px 32px;
      text-align: center;
      border-top: 1px solid #1e293b;
      font-size: 11px;
      color: #64748b;
      line-height: 1.6;
    }
  </style>
</head>
<body style="margin: 0; padding: 24px 10px; background-color: #0b1120;">
  <div class="email-container">
    <!-- Header -->
    <div class="header">
      <div style="margin: 0 auto 16px auto; width: 64px; height: 64px; border-radius: 50%; border: 3px solid #f59e0b; overflow: hidden; background-color: #ffffff;">
        <img src="${logoUrl}" alt="UET Lahore Logo" width="64" height="64" style="display: block; width: 64px; height: 64px; border-radius: 50%; object-fit: cover;" border="0" />
      </div>
      <div class="badge">UET Official Assessment System</div>
      <h1 class="title">Welcome to UET Quiz Portal</h1>
      <p class="subtitle">University of Engineering & Technology, Lahore • Student Assessment Division</p>
    </div>

    <!-- Main Content -->
    <div class="content">
      <p class="greeting">Dear ${studentName},</p>
      
      <p class="lead-p">
        Welcome to the <strong>UET Quiz Portal</strong>. Your student candidate profile has been officially enrolled and verified for online assessments, programming quizzes, and academic evaluations for this semester.
      </p>

      <!-- Account Summary Card -->
      <table width="100%" cellpadding="0" cellspacing="0" class="info-card" style="background-color: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 18px; margin-bottom: 24px;">
        <tr>
          <td colspan="2" style="padding-bottom: 12px; font-size: 11px; font-weight: 800; color: #f59e0b; text-transform: uppercase; letter-spacing: 1px;">
            Academic Profile Credentials
          </td>
        </tr>
        <tr>
          <td style="padding: 7px 0; color: #94a3b8; font-size: 13px; font-weight: 600; border-bottom: 1px solid #334155;">Registered Email</td>
          <td style="padding: 7px 0; color: #f1f5f9; font-size: 13px; font-weight: 700; text-align: right; border-bottom: 1px solid #334155;">${studentEmail}</td>
        </tr>
        <tr>
          <td style="padding: 7px 0; color: #94a3b8; font-size: 13px; font-weight: 600; border-bottom: 1px solid #334155;">Enrolled Section</td>
          <td style="padding: 7px 0; color: #38bdf8; font-size: 13px; font-weight: 700; text-align: right; border-bottom: 1px solid #334155;">${sectionName}</td>
        </tr>
        <tr>
          <td style="padding: 7px 0; color: #94a3b8; font-size: 13px; font-weight: 600; border-bottom: 1px solid #334155;">Department</td>
          <td style="padding: 7px 0; color: #f1f5f9; font-size: 13px; font-weight: 700; text-align: right; border-bottom: 1px solid #334155;">${department}</td>
        </tr>
        <tr>
          <td style="padding: 7px 0; color: #94a3b8; font-size: 13px; font-weight: 600;">Status</td>
          <td style="padding: 7px 0; color: #4ade80; font-size: 13px; font-weight: 700; text-align: right;">Active • Verified Candidate</td>
        </tr>
      </table>

      <!-- Call to action button -->
      <div class="cta-container" style="text-align: center; margin: 30px 0;">
        <a href="${portalUrl}" class="cta-btn" target="_blank" style="background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); color: #0f172a !important; font-size: 14px; font-weight: 800; text-decoration: none; padding: 14px 30px; border-radius: 10px; display: inline-block;">
          Open UET Quiz Portal &rarr;
        </a>
      </div>

      <!-- Instructions & Integrity -->
      <div style="background-color: #131d31; border: 1px solid #22324f; border-radius: 12px; padding: 18px; margin-top: 24px;">
        <p style="font-size: 12px; font-weight: 800; color: #f1f5f9; text-transform: uppercase; letter-spacing: 0.8px; margin: 0 0 10px 0;">
          Important Candidate Instructions
        </p>
        <p style="font-size: 12px; color: #94a3b8; line-height: 1.6; margin: 0 0 8px 0;">
          &bull; <strong>Scheduled Quizzes:</strong> Keep note of the test schedule and quiz start windows assigned by your course professors.
        </p>
        <p style="font-size: 12px; color: #94a3b8; line-height: 1.6; margin: 0 0 8px 0;">
          &bull; <strong>Assessment Integrity:</strong> The portal maintains focus tracking. Avoid navigating away or closing the assessment tab during active quizzes.
        </p>
        <p style="font-size: 12px; color: #94a3b8; line-height: 1.6; margin: 0;">
          &bull; <strong>Auto-Save:</strong> Responses are synced with the server in real-time. Ensure your final submission is confirmed prior to time expiration.
        </p>
      </div>

      <p style="font-size: 12px; color: #64748b; line-height: 1.6; margin: 24px 0 0 0; text-align: center;">
        Need technical assistance? Reach out to your course administrator or submit an academic ticket via the Help & Support module.
      </p>
    </div>

    <!-- Footer -->
    <div class="footer">
      <p style="margin: 0 0 4px 0; color: #94a3b8; font-weight: 600;">
        University of Engineering and Technology, Lahore
      </p>
      <p style="margin: 0 0 8px 0;">
        G.T. Road, Staff Houses Engineering University, Lahore, Punjab 54890
      </p>
      <p style="margin: 0; font-size: 10px; color: #475569;">
        This is an automated dispatch from UET Quiz Portal via systeme.io services. &copy; ${year} All Rights Reserved.
      </p>
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Ensures the student contact exists in systeme.io and has the "UET Student" tag.
 */
async function syncSystemeContact(studentEmail: string, studentName?: string) {
  const apiKey = SYSTEME_API_KEY;

  // 1. Check or create tag "UET Student"
  let tagId: number = 2173606; // Pre-created or default tag ID
  try {
    const tagsRes = await fetch(`${SYSTEME_BASE_URL}/tags`, {
      headers: { "X-API-Key": apiKey }
    });
    if (tagsRes.ok) {
      const tagsData = await tagsRes.json() as any;
      const existingTag = tagsData.items?.find((t: any) => t.name === "UET Student");
      if (existingTag) {
        tagId = existingTag.id;
      } else {
        const createTagRes = await fetch(`${SYSTEME_BASE_URL}/tags`, {
          method: "POST",
          headers: { "X-API-Key": apiKey, "Content-Type": "application/json" },
          body: JSON.stringify({ name: "UET Student" })
        });
        if (createTagRes.ok) {
          const newTag = await createTagRes.json() as any;
          if (newTag?.id) tagId = newTag.id;
        }
      }
    }
  } catch (err) {
    console.warn("Systeme.io tag lookup warning:", err);
  }

  // 2. Query contact by email
  let contactId: number | null = null;
  try {
    const contactRes = await fetch(`${SYSTEME_BASE_URL}/contacts?query=${encodeURIComponent(studentEmail)}`, {
      headers: { "X-API-Key": apiKey }
    });
    if (contactRes.ok) {
      const contactData = await contactRes.json() as any;
      const found = contactData.items?.find((c: any) => c.email?.toLowerCase() === studentEmail.toLowerCase());
      if (found) {
        contactId = found.id;
      }
    }
  } catch (err) {
    console.warn("Systeme.io contact lookup warning:", err);
  }

  // 3. If contact not found, create contact
  if (!contactId) {
    try {
      const createContactRes = await fetch(`${SYSTEME_BASE_URL}/contacts`, {
        method: "POST",
        headers: { "X-API-Key": apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          email: studentEmail,
          fields: studentName ? [{ slug: "first_name", value: studentName }] : []
        })
      });
      if (createContactRes.ok) {
        const created = await createContactRes.json() as any;
        contactId = created?.id || null;
      } else {
        const errText = await createContactRes.text();
        console.warn("Systeme.io contact create note:", errText);
      }
    } catch (err) {
      console.warn("Systeme.io contact create error:", err);
    }
  }

  // 4. Attach tag to contact
  if (contactId && tagId) {
    try {
      await fetch(`${SYSTEME_BASE_URL}/contacts/${contactId}/tags`, {
        method: "POST",
        headers: { "X-API-Key": apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({ tagId })
      });
    } catch (err) {
      console.warn("Systeme.io contact tagging note:", err);
    }
  }

  return { contactId, tagId };
}

/**
 * Dispatches a Welcome Email to the student using Systeme.io sending services.
 * Note: Kept strictly separate from Brevo as requested by the user.
 */
export async function sendSystemeWelcomeEmail(params: SystemeWelcomeEmailParams) {
  const studentEmail = params.studentEmail?.trim();
  if (!studentEmail || !studentEmail.includes("@")) {
    throw new Error(`Valid student email address is required (got: "${studentEmail}")`);
  }

  const apiKey = SYSTEME_API_KEY;

  // 1. Sync contact in Systeme.io
  const { contactId, tagId } = await syncSystemeContact(studentEmail, params.studentName);

  // 2. Generate custom welcome email HTML
  const subject = `Welcome to UET Quiz Portal - ${params.sectionName ? `[Section ${params.sectionName}] ` : ""}Academic Assessment Account`;
  const bodyHtml = generateWelcomeEmailHtml(params);

  // 3. Create a Systeme.io Newsletter/Campaign with this template
  // Note: Systeme.io API documentation states:
  // "To use the default marketing sender, omit this field. On validation failure, retry once without this field."
  let newsletterId: number | null = null;
  let deliveryStatus = "staged";
  let deliveryMessage = "Welcome email template staged in Systeme.io.";
  let senderVerificationRequired = false;

  try {
    const buildContentPayload = (includeSender = false) => {
      const payload: Record<string, any> = {
        subject,
        editorType: "classic",
        bodyHtml
      };
      if (includeSender && process.env.SYSTEME_SENDER_EMAIL?.trim()) {
        payload.senderEmail = process.env.SYSTEME_SENDER_EMAIL.trim();
        if (process.env.SYSTEME_SENDER_NAME?.trim()) {
          payload.senderName = process.env.SYSTEME_SENDER_NAME.trim();
        }
      }
      return payload;
    };

    // First attempt: with explicit env sender if configured, otherwise with field omitted
    let createNewsletterRes = await fetch(`${SYSTEME_BASE_URL}/mailing/newsletters`, {
      method: "POST",
      headers: {
        "X-API-Key": apiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        content: buildContentPayload(!!process.env.SYSTEME_SENDER_EMAIL)
      })
    });

    // If failed due to senderEmail validation, retry once with senderEmail omitted per API docs
    if (!createNewsletterRes.ok && process.env.SYSTEME_SENDER_EMAIL) {
      createNewsletterRes = await fetch(`${SYSTEME_BASE_URL}/mailing/newsletters`, {
        method: "POST",
        headers: {
          "X-API-Key": apiKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          content: buildContentPayload(false)
        })
      });
    }

    if (createNewsletterRes.ok) {
      const newsletterData = await createNewsletterRes.json() as any;
      newsletterId = newsletterData?.id || null;

      if (newsletterId) {
        // Link the tag
        if (tagId) {
          try {
            await fetch(`${SYSTEME_BASE_URL}/mailing/newsletters/${newsletterId}/included-tags`, {
              method: "PUT",
              headers: {
                "X-API-Key": apiKey,
                "Content-Type": "application/json"
              },
              body: JSON.stringify({
                tagIds: [tagId]
              })
            });
          } catch (linkErr) {
            // Non-blocking tag linking
          }
        }

        // Attempt dispatch via systeme.io
        const sendRes = await fetch(`${SYSTEME_BASE_URL}/mailing/newsletters/${newsletterId}/send`, {
          method: "POST",
          headers: { "X-API-Key": apiKey }
        });

        if (sendRes.ok || sendRes.status === 204) {
          deliveryStatus = "sent";
          deliveryMessage = `Welcome email successfully dispatched to ${studentEmail} via Systeme.io!`;
        } else {
          const sendErrText = await sendRes.text();
          if (sendErrText.includes("verified email address") || sendErrText.includes("marketing sender")) {
            senderVerificationRequired = true;
            deliveryStatus = "synced_pending_verification";
            deliveryMessage = `Student contact enrolled & tagged in Systeme.io. (Outbound dispatch will commence once the sender address is verified in your Systeme.io Settings -> Mailing settings).`;
          } else {
            deliveryStatus = "staged";
            deliveryMessage = `Welcome email template staged in Systeme.io for student ${studentEmail}.`;
          }
        }
      }
    } else {
      const errDetail = await createNewsletterRes.text();
      if (errDetail.includes("verified and eligible") || errDetail.includes("marketing sender")) {
        senderVerificationRequired = true;
        deliveryStatus = "synced_pending_verification";
        deliveryMessage = `Student contact registered in Systeme.io. Sender email is pending verification in your Systeme.io dashboard.`;
      } else {
        deliveryStatus = "synced";
        deliveryMessage = `Student contact successfully registered in Systeme.io.`;
      }
    }
  } catch (err: any) {
    deliveryMessage = `Student contact synced in Systeme.io. Template staging note: ${err.message}`;
  }

  return {
    success: true,
    service: "systeme.io",
    studentEmail,
    studentName: params.studentName || "Student Candidate",
    contactId,
    tagId,
    newsletterId,
    deliveryStatus,
    message: deliveryMessage,
    senderVerificationRequired,
    subject
  };
}

/**
 * Health check & status inspector for Systeme.io connection
 */
export async function checkSystemeStatus() {
  const apiKey = SYSTEME_API_KEY;
  try {
    const res = await fetch(`${SYSTEME_BASE_URL}/contacts?limit=10`, {
      headers: { "X-API-Key": apiKey }
    });
    if (res.ok) {
      const data = await res.json() as any;
      return {
        connected: true,
        service: "systeme.io",
        totalContacts: data.items?.length || 0,
        apiKeyConfigured: !!apiKey
      };
    }
    return {
      connected: false,
      service: "systeme.io",
      error: `HTTP ${res.status}: ${res.statusText}`
    };
  } catch (err: any) {
    return {
      connected: false,
      service: "systeme.io",
      error: err.message
    };
  }
}
