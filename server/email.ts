import nodemailer from "nodemailer";

let transporter: nodemailer.Transporter | null = null;

const emailUser = process.env.EMAIL_USER;
const emailPass = process.env.EMAIL_PASS;
const emailHost = process.env.EMAIL_HOST || "smtp.gmail.com";
const emailPort = process.env.EMAIL_PORT ? parseInt(process.env.EMAIL_PORT) : 587;

if (emailUser && emailPass) {
  transporter = nodemailer.createTransport({
    host: emailHost,
    port: emailPort,
    secure: emailPort === 465,
    auth: {
      user: emailUser,
      pass: emailPass,
    },
  });
} else {
  console.warn("Email credentials not configured. Email features will not work.");
}

export async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  if (!transporter) {
    console.warn("Email not configured, skipping email send");
    return false;
  }

  try {
    await transporter.sendMail({
      from: emailUser,
      to,
      subject,
      html,
    });
    return true;
  } catch (error) {
    console.error("Error sending email:", error);
    return false;
  }
}

export function generateAppointmentEmail(
  phoneNumber: string,
  date: string,
  timeSlot: string
): { subject: string; html: string } {
  const subject = "Training Appointment Confirmed";
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #4F46E5; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background: #f9f9f9; }
        .details { background: white; padding: 15px; margin: 15px 0; border-left: 4px solid #4F46E5; }
        .footer { text-align: center; padding: 20px; color: #666; font-size: 12px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Training Appointment Confirmed</h1>
        </div>
        <div class="content">
          <p>Hello,</p>
          <p>Your training session has been successfully scheduled. Here are the details:</p>
          <div class="details">
            <p><strong>Date:</strong> ${date}</p>
            <p><strong>Time:</strong> ${timeSlot}</p>
            <p><strong>Contact:</strong> ${phoneNumber}</p>
          </div>
          <p>We look forward to seeing you at the scheduled time.</p>
          <p>If you need to reschedule or have any questions, please contact us.</p>
        </div>
        <div class="footer">
          <p>This is an automated message from the IVR Training Scheduler.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  return { subject, html };
}

export function generateRSLEmail(
  name: string,
  rslUrl: string
): { subject: string; html: string } {
  const subject = "Azuga Device Return - Shipping Label Enclosed";
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #DC2626; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background: #f9f9f9; }
        .details { background: white; padding: 20px; margin: 15px 0; border-left: 4px solid #DC2626; }
        .button { 
          display: inline-block; 
          padding: 12px 24px; 
          background: #DC2626; 
          color: white !important; 
          text-decoration: none; 
          border-radius: 5px;
          font-weight: bold;
          margin: 15px 0;
        }
        .instructions { background: #FEF3C7; padding: 15px; margin: 15px 0; border-radius: 5px; }
        .footer { text-align: center; padding: 20px; color: #666; font-size: 12px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>📦 Return Shipping Label</h1>
        </div>
        <div class="content">
          <p>Hello${name ? ` ${name}` : ''},</p>
          <p>Thank you for responding to our call. As requested, here is your prepaid return shipping label for your Azuga device.</p>
          
          <div class="details">
            <p><strong>What to do next:</strong></p>
            <ol>
              <li>Click the button below to download your shipping label</li>
              <li>Print the label on regular paper</li>
              <li>Pack your Azuga device securely in a box</li>
              <li>Attach the label to the outside of the package</li>
              <li>Drop off at any FedEx location or schedule a pickup</li>
            </ol>
          </div>

          <center>
            <a href="${rslUrl}" class="button">Download Shipping Label</a>
          </center>

          <div class="instructions">
            <p><strong>⚠️ Important:</strong></p>
            <ul>
              <li>This is a prepaid label - no shipping cost to you</li>
              <li>Please return the device within 7 days</li>
              <li>Include all accessories (cables, mounts, etc.)</li>
            </ul>
          </div>

          <p>If you have any questions or need assistance, please contact our support team.</p>
          <p>Thank you for your cooperation!</p>
        </div>
        <div class="footer">
          <p>This is an automated message from Azuga Device Recovery System.</p>
          <p>Shipping Label: ${rslUrl.substring(0, 50)}...</p>
        </div>
      </div>
    </body>
    </html>
  `;

  return { subject, html };
}
