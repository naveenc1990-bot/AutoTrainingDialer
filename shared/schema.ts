import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, integer, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const campaigns = pgTable("campaigns", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  type: text("type").notNull().default("training"),
  status: text("status").notNull().default("draft"),
  ivrScript: text("ivr_script"),
  voicemailMessage: text("voicemail_message"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const contacts = pgTable("contacts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  phoneNumber: text("phone_number").notNull(),
  name: text("name"),
  email: text("email"),
  timezone: text("timezone").default("EST"), // EST, MST, CST, PST, or other timezones
  campaignId: varchar("campaign_id"),
  status: text("status").notNull().default("pending"),
  validationStatus: text("validation_status").notNull().default("valid"),
  doNotCall: boolean("do_not_call").notNull().default(false),
  rslUrl: text("rsl_url"),
  salesforceCaseId: text("salesforce_case_id"),
  addedAt: timestamp("added_at").notNull().defaultNow(),
  lastAcceptedAt: timestamp("last_accepted_at"), // When Option 1 was selected (48-hour cooldown)
  callbackScheduledFor: timestamp("callback_scheduled_for"), // When Option 4 callback should happen
});

export const callLogs = pgTable("call_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  campaignId: varchar("campaign_id").notNull(),
  contactId: varchar("contact_id"),
  phoneNumber: text("phone_number").notNull(),
  status: text("status").notNull().default("initiated"),
  callSid: text("call_sid"),
  duration: integer("duration"),
  ivrPath: text("ivr_path"),
  outcome: text("outcome"),
  recordingUrl: text("recording_url"),
  recordingStatus: text("recording_status"),
  transcriptionText: text("transcription_text"),
  transcriptionStatus: text("transcription_status"),
  answeringMachineDetection: text("answering_machine_detection"),
  emailSent: boolean("email_sent").notNull().default(false),
  emailDeliveryStatus: text("email_delivery_status"),
  emailSentAt: timestamp("email_sent_at"),
  callbackScheduledFor: timestamp("callback_scheduled_for"),
  callbackCompleted: boolean("callback_completed").default(false),
  callbackCallLogId: varchar("callback_call_log_id"),
  alternatePhone: text("alternate_phone"),
  callCost: text("call_cost"),
  startedAt: timestamp("started_at").notNull().defaultNow(),
  endedAt: timestamp("ended_at"),
});

export const appointments = pgTable("appointments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  callLogId: varchar("call_log_id").notNull(),
  contactId: varchar("contact_id").notNull(),
  phoneNumber: text("phone_number").notNull(),
  name: text("name"),
  date: text("date").notNull(),
  timeSlot: text("time_slot").notNull(),
  status: text("status").notNull().default("scheduled"),
  confirmationSent: boolean("confirmation_sent").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const availabilitySlots = pgTable("availability_slots", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  dayOfWeek: integer("day_of_week").notNull(),
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
  isAvailable: boolean("is_available").notNull().default(true),
  maxBookings: integer("max_bookings").notNull().default(1),
  currentBookings: integer("current_bookings").notNull().default(0),
});

export const dncList = pgTable("dnc_list", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  phoneNumber: text("phone_number").notNull().unique(),
  reason: text("reason").default("opted-out"),
  addedAt: timestamp("added_at").notNull().defaultNow(),
});

export const trainingBookings = pgTable("training_bookings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  schedulerEventId: text("scheduler_event_id").unique(),
  bookingId: text("booking_id").unique(),
  contactId: varchar("contact_id"),
  phoneNumber: text("phone_number").notNull(),
  customerName: text("customer_name"),
  customerEmail: text("customer_email"),
  company: text("company"),
  sessionType: text("session_type").default("1-to-1"),
  startAt: timestamp("start_at").notNull(),
  endAt: timestamp("end_at"),
  timezone: text("timezone").default("EST"),
  status: text("status").notNull().default("booked"),
  reminder24hSentAt: timestamp("reminder_24h_sent_at"),
  reminder1hSentAt: timestamp("reminder_1h_sent_at"),
  reminder24hCallLogId: varchar("reminder_24h_call_log_id"),
  reminder1hCallLogId: varchar("reminder_1h_call_log_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertCampaignSchema = createInsertSchema(campaigns).omit({
  id: true,
  createdAt: true,
});

export const insertContactSchema = createInsertSchema(contacts).omit({
  id: true,
  addedAt: true,
});

export const insertCallLogSchema = createInsertSchema(callLogs).omit({
  id: true,
  startedAt: true,
});

export const insertAppointmentSchema = createInsertSchema(appointments).omit({
  id: true,
  createdAt: true,
});

export const insertAvailabilitySlotSchema = createInsertSchema(availabilitySlots).omit({
  id: true,
});

export const insertDncSchema = createInsertSchema(dncList).omit({
  id: true,
  addedAt: true,
});

export const insertTrainingBookingSchema = createInsertSchema(trainingBookings).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type Campaign = typeof campaigns.$inferSelect;
export type InsertCampaign = z.infer<typeof insertCampaignSchema>;

export type Contact = typeof contacts.$inferSelect;
export type InsertContact = z.infer<typeof insertContactSchema>;

export type CallLog = typeof callLogs.$inferSelect;
export type InsertCallLog = z.infer<typeof insertCallLogSchema>;

export type Appointment = typeof appointments.$inferSelect;
export type InsertAppointment = z.infer<typeof insertAppointmentSchema>;

export type AvailabilitySlot = typeof availabilitySlots.$inferSelect;
export type InsertAvailabilitySlot = z.infer<typeof insertAvailabilitySlotSchema>;

export type DncEntry = typeof dncList.$inferSelect;
export type InsertDnc = z.infer<typeof insertDncSchema>;

export type TrainingBooking = typeof trainingBookings.$inferSelect;
export type InsertTrainingBooking = z.infer<typeof insertTrainingBookingSchema>;
