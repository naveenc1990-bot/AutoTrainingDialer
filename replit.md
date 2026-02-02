# IVR Dialer & Training Scheduler

## Overview

This project is an automated IVR (Interactive Voice Response) dialer system designed to schedule training appointments. It allows users to create call campaigns, manage contact lists, execute automated voice calls with intelligent menu navigation, and schedule appointments via an integrated calendar system. The system provides real-time call monitoring, comprehensive reporting, and automated confirmations through SMS and email. The business vision is to streamline appointment scheduling, improve lead qualification, and enhance device recovery processes through automated communication, ultimately boosting efficiency and customer engagement.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

The frontend uses React 18 with TypeScript, Vite for building, and Wouter for routing, creating a single-page application. UI components are built with shadcn/ui on Radix UI primitives, styled with Tailwind CSS, following a Linear-inspired dashboard design. State management leverages TanStack Query for server state and local React state for UI interactions. Key design patterns include compound components, custom hooks, and `react-hook-form` with Zod for validation, all with a mobile-first responsive approach.

### Backend Architecture

The backend is built with Express.js and TypeScript on Node.js, using ESM. It features a RESTful API with JSON communication and request logging. The data layer uses Drizzle ORM with PostgreSQL (Neon serverless) as the primary database, with an in-memory fallback for development. The database schema includes `Campaigns`, `Contacts`, `Call Logs`, `Appointments`, and `Availability Slots` to manage the core functionalities. API architecture follows REST conventions with standardized error handling and webhook support for external services.

### System Design Choices

The system incorporates intelligent contact management features such as timezone-based dialing (EST → CST → MST → PST), a 48-hour cooldown period for contacts who accepted training (Option 1), permanent DNC for opt-outs (Option 3), and an automatic callback scheduler for contacts requesting a call later (Option 4). It supports multiple campaign types: Training, Device Recovery, Sales & Demo, and PHLY, each with specific IVR flows and outcome tracking. Voicemail detection and configurable messages are integrated, along with call recording and transcription. A Live Dialing Dashboard provides real-time monitoring, and comprehensive call reports offer detailed analytics and CSV export.

### PHLY Campaign

PHLY is a separate campaign type for a different team focused on device recovery and troubleshooting. It has its own IVR flow:

- **Option 1**: Return device and receive RSL (Return Shipping Label)
  - Outcome: "rsl-requested"
  - Rep manually sends RSL from the PHLY Report
- **Option 2**: Troubleshoot device
  - Outcome: "transferred-to-support"
  - Call is transferred to PHLY support line (configured via `PHLY_SUPPORT_NUMBER` env var)

**Separate Cost Tracking**: PHLY has a dedicated cost report page (`/phly-report`) that shows:
- Total calls and unique numbers
- RSL requests vs transfers
- Cost breakdown with different rates for standard calls vs transferred calls
- CSV export for billing purposes

### Timezone Filtering

When uploading contacts, you can include timezone information in the CSV file using the format: `+14085551234,EST` (phone number, timezone). Valid timezones are EST, CST, MST, PST. If no timezone is specified, EST is used as the default.

When starting bulk calls, a timezone selection dialog appears allowing you to choose which timezone contacts to dial. The dialog shows:
- Checkboxes for each timezone (EST, CST, MST, PST)
- Contact count per timezone
- Total contacts that will be called based on selection

This allows you to dial contacts in specific timezones (e.g., only EST and CST during morning hours, then MST and PST in the afternoon).

## External Dependencies

-   **Twilio:** Used for Voice API (outbound calling, AMD, TwiML, call recording, transcription), and SMS API (notifications, confirmations). Webhooks are used for status callbacks.
-   **Nodemailer:** Handles SMTP-based email delivery, supporting configurable settings and HTML templates.
-   **connect-pg-simple:** Provides PostgreSQL-backed session storage for persistent user sessions.
-   **PostgreSQL (Neon serverless):** The primary relational database for data persistence.
-   **SendGrid:** (Temporary) Used for email delivery in the demo environment, specifically for Device Recovery RSLs, while awaiting Microsoft Outlook integration.
-   **Recharts:** Utilized for data visualization within the analytics dashboard (bar charts, pie charts).
-   **date-fns:** Used for date manipulation and formatting throughout the application.
-   **Radix UI:** Provides accessible, unstyled component primitives for the UI.
-   **cmdk:** Integrated for command palette functionality.
-   **Lucide React:** Supplies a consistent icon set for the user interface.
-   **Microsoft Outlook (Pending):** Planned integration for corporate email delivery and real-time calendar synchronization.

## Event Scheduler Integration

The dialer integrates with an external Event Scheduler (https://event-scheduler-1--naveenc1990.replit.app) to track training bookings and send automated reminder calls.

### How It Works

1. **Booking Webhook**: When a customer books training via the scheduler, it sends a notification to `/api/training-bookings/webhook`
2. **Booking Tracking**: The dialer stores booking info and links it to contacts by phone number
3. **Automated Reminders**: 
   - 24-hour reminder call before training
   - 1-hour reminder call before training
   - Reminder IVR: "Press 1 to confirm, Press 2 to reschedule"
4. **Reschedule Flow**: If customer presses 2, they receive an SMS with the scheduler link

### Webhook Security

The webhook requires HMAC signature validation. Set the `SCHEDULER_WEBHOOK_SECRET` environment variable with a shared secret between the dialer and scheduler.

The scheduler must include the signature in the `X-Webhook-Signature` header:
```javascript
const signature = crypto.createHmac("sha256", SECRET).update(JSON.stringify(payload)).digest("hex");
```

### Webhook Payload Format

```json
{
  "eventType": "booking.created",
  "bookingId": "unique-booking-id",
  "customer": {
    "name": "John Doe",
    "email": "john@company.com",
    "phone": "+15551234567",
    "company": "Acme Inc"
  },
  "sessionType": "1-to-1",
  "startAt": "2026-01-15T10:00:00Z",
  "endAt": "2026-01-15T11:00:00Z",
  "timezone": "EST"
}
```

### Reminder Scheduler

Reminders run automatically:
- Every 10 minutes, the system checks for bookings starting in ~24 hours or ~1 hour
- Calls are made with idempotency (reminders are not resent if already sent)
- Manual trigger available via POST `/api/training-bookings/process-reminders`