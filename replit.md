# IVR Dialer & Training Scheduler

## Overview

An automated IVR (Interactive Voice Response) dialer system designed for scheduling training appointments. The application enables users to create call campaigns, manage contact lists, execute automated voice calls with intelligent menu navigation, and schedule appointments through an integrated calendar system. The system provides real-time call monitoring, comprehensive reporting, and automated confirmations via SMS and email.

## User Preferences

Preferred communication style: Simple, everyday language.

## Pending Integrations

**Microsoft Outlook (Calendar + Email)** - User organization (Bridgestone) requires IT admin approval for Outlook connector (connector:ccfg_outlook_01K4BBCKRJKP82N3PYQPZQ6DAK). Awaiting management approval followed by IT authorization. Once approved, will enable:
1. Email delivery for RSL (Return Shipping Labels) via corporate Microsoft account
2. Real-time calendar sync and automatic event creation for training appointments

**Current Temporary Setup (Demo)** - Using SendGrid free tier (100 emails/day) for Device Recovery RSL email delivery. Configured with SENDGRID_API_KEY and FROM_EMAIL secrets. This enables full demo functionality while awaiting Microsoft Outlook corporate approval.

## Recent Updates (December 2025)

**48-Hour Cooldown & Callback Scheduling (Dec 9, 2025)** - Major update to contact management logic: (1) **48-hour cooldown for Option 1**: Instead of permanent DNC, contacts who select Option 1 (accept training) now have a 48-hour cooldown period. After 48 hours, they become eligible for calls again if re-uploaded. Uses new `lastAcceptedAt` timestamp field. (2) **Option 4 - Callback in 3 Working Days**: New IVR option "Say or press 4 if you want us to call you after 3 days". System calculates 3 working days (skipping weekends) and stores callback date in new `callbackScheduledFor` field. Contacts with future callbacks are automatically skipped during bulk calls. (3) **Bulk Delete Contacts**: View Numbers section now includes Select All checkbox and individual checkboxes for bulk deletion of phone numbers.

**Live Dialing Dashboard & Call Reports (Dec 9, 2025)** - Added comprehensive monitoring and reporting features: (1) **Live Dialing Dashboard** (/live): Real-time view showing active calls count, current timezone being dialed with local time, today's call count, timezone cards with EST/CST/MST/PST local times and contact counts, active calls list with animated indicators, and recent call results with outcome badges. Dashboard auto-refreshes every 2 seconds. (2) **Complete Call Report** (/call-report): Detailed breakdown of who chose what options - filterable by campaign and outcome type, statistics cards for Total/Accepted/Declined/DNC/Abandoned/No Answer, detailed table showing phone number, timezone, campaign, option chosen, status, and date/time, plus CSV export functionality. (3) **Delete Contacts**: View Numbers section now includes X button to remove individual phone numbers from campaigns.

**Smart Contact Management & Timezone-Based Dialing (Dec 9, 2025)** - Implemented intelligent timezone-based calling with automatic DNC (Do Not Call) filtering to prevent duplicate contact. Features include: (1) **Timezone-based dialing**: Contacts uploaded with format "phone_number,timezone" (e.g., "+1 408 675 0586,EST") automatically sorted EST → CST → MST → PST for optimal calling during business hours, (2) **48-hour cooldown**: Bulk calling automatically skips any contact who accepted training (Option 1) within the last 48 hours. After 48 hours, they become eligible again if re-uploaded. (3) **Option 3 permanent DNC**: Contacts who select Option 3 (stop receiving calls) are permanently marked as DNC and never called again. (4) **Clear button**: Upload dialog includes "Clear" button to empty list before submitting, enabling safe day-to-day re-uploads of contact lists with overlapping numbers, (5) **Timezone field**: Database stores timezone per contact with EST default for unlabeled entries, (6) **Detailed reporting**: Bulk call response shows total contacts, eligible contacts, skip count, and success count for transparency.

## Previous Updates (November 2025)

**Sales & Demo Campaign (Nov 12, 2025)** - Implemented complete Sales & Demo campaign type with 3-option IVR menu for lead qualification and nurturing. Features include: (1) Option 1: Book live demo - sends SMS with Microsoft Outlook booking link for sales team demo scheduling, (2) Option 2: Request free trial device - sends SMS with trial signup form link (https://www.azuga.com/free-trial), (3) Option 3: Do not call - marks contact as DNC and respects opt-out preference. System uses hybrid DTMF + speech recognition for VoIP compatibility. Fixed critical SMS routing bug to send messages to customer's phone number (callLog.phoneNumber with fallback to req.body.From) instead of Twilio DID. Campaign type selector now includes "Sales & Demo" option alongside Training and Device Recovery. Outcomes tracked: "accepted" (demo/trial requested), "accepted-sms-failed", "do-not-call", "abandoned". All three campaign types now fully operational with consistent IVR patterns and comprehensive logging.

**Device Recovery IVR Campaign (Nov 8, 2025)** - Implemented complete Device Recovery campaign system with professional email delivery for return shipping labels. Features include: (1) 4-option IVR menu: Email RSL (Option 1), Already shipped (Option 2), Call back later (Option 3), Do not call (Option 9), (2) Email confirmation flow asking users to confirm their email address via digit-by-digit readback before sending RSL, (3) Professional HTML email template for RSL delivery (emoji-free, compliant with branding guidelines), (4) Email delivery status tracking (sent/failed/pending) displayed in call logs, (5) Database schema extended with campaign type field, RSL URL, Salesforce case ID, and email delivery tracking, (6) Frontend campaign selector for choosing Training vs Device Recovery campaign types. Email status badges only display for Device Recovery outcomes to avoid false "Failed" labels on non-email calls. System ready for Salesforce integration to fetch RSL URLs and update case statuses.

**✅ Training Campaign Fully Operational (Nov 8, 2025)** - IVR dialer system successfully tested end-to-end with complete DTMF detection, SMS delivery, and Outlook booking link integration. Final bugs resolved: (1) Fixed TypeScript error by changing `input: "dtmf"` to `input: ["dtmf"]` array syntax required by Twilio SDK, (2) Fixed webhook URLs to use HTTPS protocol for Replit deployment, (3) Fixed SMS recipient bug by using `req.body.To` (call recipient) instead of `req.body.From` (Twilio caller ID) for outbound calls, (4) Enhanced option 2 (decline now) to also send booking link via SMS for future use, (5) Implemented multi-step phone number confirmation flow for option 1 with ability to confirm current number or enter alternate number with automatic country code detection. System now successfully detects both DTMF and speech input, sends SMS to correct recipient for options 1 and 2, and delivers Microsoft Outlook booking link.

**Speech Recognition for VoIP Compatibility** - Added hybrid DTMF + speech input to IVR gather operations to solve VoIP DTMF detection issues. Callers can now either press digits (1/2/3) OR speak their selection ("one", "two", "three"). This addresses the root cause where VoIP systems (Skype, Google Voice, etc.) often fail to transmit RFC-2833 DTMF signals that Twilio requires. Speech recognition uses Twilio's built-in ASR with custom hints for optimal accuracy.

**Custom IVR Script** - Updated default IVR message to Azuga-branded training invitation script with clear call-to-action for scheduling, skipping, or opting out. Message emphasizes value proposition (30-minute training at convenient time) and sets expectation that pressing 1 will trigger SMS with booking link.

**Database Migration Complete** - Successfully migrated from in-memory storage to PostgreSQL with Drizzle ORM. All data now persists across server restarts using node-postgres driver for compatibility with Replit environment.

**Call Recording & Transcription** - Implemented automated call recording with Twilio Recording API. Recording URLs stored in database with .mp3 extension for audio playback. Transcription automatically requested via Twilio Transcriptions API after recording completes. Frontend displays collapsible sections with audio player and transcript text in call logs.

**Voicemail Detection** - Integrated Twilio Answering Machine Detection (AMD) with DetectMessageEnd mode for accurate voicemail detection. When voicemail detected, system automatically leaves configurable voicemail message from campaign settings. AMD status (human/machine/unknown/fax) tracked in call logs and displayed with status badges in UI.

**Advanced Reporting & Analytics** - Comprehensive analytics dashboard with interactive data filtering and export capabilities. Features include: date range filtering (7d/30d/90d/all time), campaign-specific drill-down, real-time metrics (total calls, acceptance rates, outcomes distribution), data visualizations (pie charts for call outcomes, bar charts for daily volume, campaign performance progress bars), and CSV export functionality for both call logs and appointments with timestamped filenames.

## System Architecture

### Frontend Architecture

**Framework & Build System**
- React 18 with TypeScript for type-safe component development
- Vite as the build tool and development server with HMR (Hot Module Replacement)
- Wouter for lightweight client-side routing
- Single-page application (SPA) architecture with code splitting

**UI Component System**
- shadcn/ui component library built on Radix UI primitives
- Tailwind CSS with custom design tokens following a utility-first approach
- Design system inspired by Linear with dashboard-first optimization
- Custom CSS variables for theming with light/dark mode support
- Typography: Inter for UI text, JetBrains Mono for monospaced data (phone numbers, timestamps)
- Consistent spacing system using Tailwind units (2, 4, 6, 8, 12, 16)

**State Management**
- TanStack Query (React Query) for server state management and caching
- Query invalidation patterns for real-time data synchronization
- Optimistic updates disabled (staleTime: Infinity) for data consistency
- Local React state for UI-specific interactions

**Design Patterns**
- Compound component pattern for complex UI elements (forms, dialogs, sidebars)
- Custom hooks for shared logic (useToast, useIsMobile, useFormField)
- Form validation using react-hook-form with Zod schema resolvers
- Responsive design with mobile-first approach and adaptive layouts

### Backend Architecture

**Server Framework**
- Express.js with TypeScript running on Node.js
- ESM (ES Modules) for modern JavaScript module system
- RESTful API design with JSON request/response format
- Request logging middleware with response capture and truncation

**Data Layer**
- Drizzle ORM for type-safe database interactions
- PostgreSQL as the primary database (configured via Neon serverless)
- In-memory fallback storage implementation for development/testing
- Schema-first design with Zod validation derived from Drizzle schemas

**Database Schema Design**
- **Campaigns**: Core entity for organizing outbound calling efforts with campaign type (Training/Device Recovery/Sales), optional voicemail messages
- **Contacts**: Phone number registry with validation status, campaign association, email address, RSL URL, and Salesforce case ID
- **Call Logs**: Comprehensive call history with IVR path tracking, outcomes, recording URLs, transcripts, AMD status, and email delivery tracking (emailSent, emailDeliveryStatus, emailSentAt)
- **Appointments**: Scheduled training sessions with confirmation status
- **Availability Slots**: Weekly recurring time slots for appointment scheduling

**API Architecture**
- Resource-based endpoints following REST conventions
- Standardized error handling with appropriate HTTP status codes
- CRUD operations for all primary entities
- Webhook endpoints for external service callbacks (Twilio)

### External Dependencies

**Twilio Integration**
- Voice API for outbound calling capabilities with AMD (Answering Machine Detection)
- TwiML generation for dynamic IVR script execution and voicemail messages
- SMS API for appointment confirmations and notifications
- Status callback webhooks for real-time call status updates
- Call recording with automatic transcription requests
- AMD async callbacks for voicemail detection and handling

**Email Service**
- Nodemailer for SMTP-based email delivery
- Configurable SMTP settings (Gmail by default, port 587)
- HTML email templates for appointment confirmations
- Graceful degradation when credentials are not configured

**Session Management**
- connect-pg-simple for PostgreSQL-backed session storage
- Session data persisted to database for reliability
- Cookie-based session identification

**Development Tools**
- Replit-specific plugins for development banner and error overlay
- Cartographer plugin for enhanced development experience
- Runtime error modal for better debugging

**UI Libraries & Charts**
- Recharts for data visualization (bar charts, pie charts)
- date-fns for date manipulation and formatting
- Radix UI for accessible, unstyled component primitives
- cmdk for command palette functionality
- Lucide React for consistent iconography

**Configuration**
- Environment variables for sensitive credentials (DATABASE_URL, Twilio keys, email credentials)
- Feature detection API endpoint to verify integration status
- Drizzle Kit for database migrations and schema management