# Design Guidelines: Automated IVR Dialer & Training Scheduler

## Design Approach
**System-Based Approach**: This is a utility-focused, data-intensive productivity tool requiring clarity and efficiency over visual flair. Drawing inspiration from **Linear** for clean interfaces and **Notion** for information density, with **Carbon Design System** patterns for enterprise functionality.

**Core Principle**: Dashboard-first design optimized for frequent daily use, call monitoring, and appointment management.

---

## Typography System

**Font Stack**: 
- Primary: Inter (via Google Fonts CDN)
- Monospace: JetBrains Mono for phone numbers, timestamps, IVR scripts

**Hierarchy**:
- Dashboard title: text-2xl, font-semibold
- Section headers: text-lg, font-medium
- Data labels: text-sm, font-medium, uppercase tracking-wide
- Body text: text-base, font-normal
- Metrics/stats: text-3xl, font-bold
- Table data: text-sm
- Phone numbers: font-mono, text-sm

---

## Layout System

**Spacing Primitives**: Tailwind units of **2, 4, 6, 8, 12, 16** (p-4, m-8, gap-6, etc.)

**Container Structure**:
- Sidebar: Fixed width 256px (w-64)
- Main content: flex-1 with max-w-7xl, px-8
- Card padding: p-6
- Section spacing: space-y-8
- Grid gaps: gap-6

---

## Component Library

### Navigation & Layout
**Sidebar Navigation** (fixed left, full height):
- Logo/brand area at top (h-16)
- Navigation links with icons (py-3, px-4, rounded-md)
- Active state with subtle background
- Bottom section for user profile

**Top Bar**:
- Breadcrumbs/page title (left)
- Quick actions: Start Campaign, Add Number (right)
- Search bar for filtering campaigns/contacts

### Dashboard Components

**Stats Cards** (grid-cols-1 md:grid-cols-2 lg:grid-cols-4, gap-6):
- Metric value (large, bold)
- Label below
- Trend indicator (small icon + percentage)
- Icon in top-right corner

**Campaign Management Table**:
- Sortable columns: Campaign Name, Status, Numbers Called, Accepted, Scheduled, Success Rate
- Status badges (inline-flex, px-3, py-1, rounded-full, text-xs)
- Action buttons (icon-only for quick actions)
- Row hover states
- Pagination controls at bottom

**Call Activity Timeline**:
- Vertical timeline layout
- Each entry: timestamp (left), call details (center), status badge (right)
- Phone numbers in monospace font
- Expandable details for IVR flow path taken

**IVR Script Builder**:
- Tree/flowchart visualization of IVR menu structure
- Editable nodes for each menu level
- Connector lines between nodes
- Add/delete node buttons
- Preview panel showing script text

### Forms & Inputs

**Phone Number List Manager**:
- Bulk upload area (drag-drop or file select)
- Table view of numbers with validation status
- Individual add/edit/remove actions
- CSV export functionality

**Appointment Scheduler Configuration**:
- Time slot grid (days × hours)
- Toggle switches for available/unavailable
- Duration selector
- Buffer time between appointments
- Integration status indicator (calendar sync)

**Campaign Creator Form**:
- Multi-step wizard (3 steps: Details → IVR Script → Phone List)
- Progress indicator at top
- Form fields: Campaign name, description, schedule
- Radio buttons for IVR template selection
- Preview step before launch

### Data Displays

**Availability Calendar**:
- Weekly grid view
- Time slots with booking status (open, booked, blocked)
- Hover tooltip showing booking details
- Click to edit/block slots

**Reporting Dashboard**:
- Date range picker (top-right)
- Chart area: Bar/line charts for call volume, success rates over time
- Breakdown tables: by campaign, by day, by outcome
- Export to CSV button

**Call Detail Modal**:
- Full-screen overlay (max-w-2xl centered)
- Header: phone number, timestamp, duration
- Body: IVR path taken (visual flow), recording playback controls
- Footer: booking details if scheduled, notes section

### Overlays & Modals

**Confirmation Dialogs**: Simple center modal (max-w-md) for destructive actions

**Settings Panel**: Slide-out from right (w-96) for:
- Notification preferences
- Integration credentials (Twilio, calendar, email)
- Business hours configuration

---

## Icons
**Library**: Heroicons (via CDN)
- Navigation: outline style
- Stats cards: solid style
- Actions: outline style (20px)

---

## Interaction Patterns

**Tables**: 
- Sticky headers on scroll
- Row selection with checkboxes (left column)
- Bulk actions appear when rows selected

**Real-time Updates**:
- Live call status indicators (pulsing animation for active calls)
- Toast notifications for completed calls/bookings (top-right)

**Empty States**:
- Centered illustration or icon
- Primary CTA button to take first action
- Helper text explaining next steps

---

## Responsive Behavior

**Desktop (default)**: Sidebar + main content
**Tablet (md)**: Collapsible sidebar, hamburger menu
**Mobile**: Bottom tab navigation, stacked cards, simplified tables (hide non-critical columns)

---

## Key Screens Structure

1. **Dashboard Home**: Stats cards + recent activity timeline + quick actions
2. **Campaigns**: Table of campaigns + filters + create button
3. **Call Log**: Detailed table with search/filter + export
4. **Calendar/Availability**: Weekly view + booking list
5. **IVR Scripts**: List view + builder/editor
6. **Phone Numbers**: Table + bulk upload + validation status
7. **Reports**: Charts + date filters + export options
8. **Settings**: Integration setup + preferences