import {
  type Campaign,
  type InsertCampaign,
  type Contact,
  type InsertContact,
  type CallLog,
  type InsertCallLog,
  type Appointment,
  type InsertAppointment,
  type AvailabilitySlot,
  type InsertAvailabilitySlot,
  type DncEntry,
  type InsertDnc,
  type TrainingBooking,
  type InsertTrainingBooking,
  campaigns,
  contacts,
  callLogs,
  appointments,
  availabilitySlots,
  dncList,
  trainingBookings,
} from "@shared/schema";
import { db } from "../db";
import { eq, and, lt, gte, lte, isNull, sql } from "drizzle-orm";

// Normalize phone numbers to ensure proper formatting for Twilio
function normalizePhoneNumber(phone: string): string {
  // Remove all spaces, dashes, parentheses
  let cleaned = phone.replace(/[\s\-()]/g, "");
  
  // If it starts with +, check if it's missing the country code
  if (cleaned.startsWith("+")) {
    // If it's + followed by 10 digits (missing country code), add +1 for US
    if (cleaned.match(/^\+\d{10}$/)) {
      cleaned = "+1" + cleaned.substring(1);
    }
  } else {
    // If it doesn't start with +, assume US number and add +1
    cleaned = "+1" + cleaned;
  }
  
  return cleaned;
}

export interface IStorage {
  getCampaigns(): Promise<Campaign[]>;
  getCampaign(id: string): Promise<Campaign | undefined>;
  createCampaign(campaign: InsertCampaign): Promise<Campaign>;
  updateCampaign(id: string, updates: Partial<InsertCampaign>): Promise<Campaign | undefined>;
  updateCampaignStatus(id: string, status: string): Promise<Campaign | undefined>;
  deleteCampaign(id: string): Promise<boolean>;

  getContacts(): Promise<Contact[]>;
  getContact(id: string): Promise<Contact | undefined>;
  getContactsByCampaign(campaignId: string): Promise<Contact[]>;
  createContact(contact: InsertContact): Promise<Contact>;
  createContactsBulk(contactsData: Array<{ phoneNumber: string; timezone?: string }>): Promise<Contact[]>;
  updateContact(id: string, updates: Partial<Contact>): Promise<Contact | undefined>;
  deleteContact(id: string): Promise<boolean>;

  getCallLogs(): Promise<CallLog[]>;
  getCallLog(id: string): Promise<CallLog | undefined>;
  getCallLogByCallSid(callSid: string): Promise<CallLog | undefined>;
  getCallLogsByCampaign(campaignId: string): Promise<CallLog[]>;
  createCallLog(callLog: InsertCallLog): Promise<CallLog>;
  updateCallLog(id: string, updates: Partial<CallLog>): Promise<CallLog | undefined>;

  getAppointments(): Promise<Appointment[]>;
  getAppointment(id: string): Promise<Appointment | undefined>;
  createAppointment(appointment: InsertAppointment): Promise<Appointment>;
  updateAppointment(id: string, updates: Partial<Appointment>): Promise<Appointment | undefined>;

  getAvailabilitySlots(): Promise<AvailabilitySlot[]>;
  getAvailabilitySlot(id: string): Promise<AvailabilitySlot | undefined>;
  getAvailableSlots(dayOfWeek: number): Promise<AvailabilitySlot[]>;
  createAvailabilitySlot(slot: InsertAvailabilitySlot): Promise<AvailabilitySlot>;
  updateAvailabilitySlot(id: string, updates: Partial<AvailabilitySlot>): Promise<AvailabilitySlot | undefined>;
  deleteAvailabilitySlot(id: string): Promise<boolean>;

  getDncList(): Promise<DncEntry[]>;
  isPhoneOnDnc(phoneNumber: string): Promise<boolean>;
  addToDnc(phoneNumber: string, reason?: string): Promise<DncEntry>;
  removeFromDnc(phoneNumber: string): Promise<boolean>;

  getTrainingBookings(): Promise<TrainingBooking[]>;
  getTrainingBooking(id: string): Promise<TrainingBooking | undefined>;
  getTrainingBookingByBookingId(bookingId: string): Promise<TrainingBooking | undefined>;
  getTrainingBookingByPhone(phoneNumber: string): Promise<TrainingBooking[]>;
  getBookingsNeedingReminder24h(): Promise<TrainingBooking[]>;
  getBookingsNeedingReminder1h(): Promise<TrainingBooking[]>;
  createTrainingBooking(booking: InsertTrainingBooking): Promise<TrainingBooking>;
  updateTrainingBooking(id: string, updates: Partial<TrainingBooking>): Promise<TrainingBooking | undefined>;
  cancelTrainingBooking(id: string): Promise<TrainingBooking | undefined>;
}

export class DatabaseStorage implements IStorage {
  async getCampaigns(): Promise<Campaign[]> {
    return await db.select().from(campaigns);
  }

  async getCampaign(id: string): Promise<Campaign | undefined> {
    const result = await db.select().from(campaigns).where(eq(campaigns.id, id));
    return result[0];
  }

  async createCampaign(insertCampaign: InsertCampaign): Promise<Campaign> {
    const result = await db.insert(campaigns).values(insertCampaign).returning();
    return result[0];
  }

  async updateCampaign(id: string, updates: Partial<InsertCampaign>): Promise<Campaign | undefined> {
    const result = await db
      .update(campaigns)
      .set(updates)
      .where(eq(campaigns.id, id))
      .returning();
    return result[0];
  }

  async updateCampaignStatus(id: string, status: string): Promise<Campaign | undefined> {
    const result = await db
      .update(campaigns)
      .set({ status })
      .where(eq(campaigns.id, id))
      .returning();
    return result[0];
  }

  async deleteCampaign(id: string): Promise<boolean> {
    const result = await db.delete(campaigns).where(eq(campaigns.id, id)).returning();
    return result.length > 0;
  }

  async getContacts(): Promise<Contact[]> {
    const allContacts = await db.select().from(contacts);
    // Normalize all phone numbers when retrieving
    return allContacts.map(contact => ({
      ...contact,
      phoneNumber: normalizePhoneNumber(contact.phoneNumber)
    }));
  }

  async getContact(id: string): Promise<Contact | undefined> {
    const result = await db.select().from(contacts).where(eq(contacts.id, id));
    if (!result[0]) return undefined;
    // Normalize phone number
    return {
      ...result[0],
      phoneNumber: normalizePhoneNumber(result[0].phoneNumber)
    };
  }

  async getContactsByCampaign(campaignId: string): Promise<Contact[]> {
    const campaignContacts = await db.select().from(contacts).where(eq(contacts.campaignId, campaignId));
    // Normalize all phone numbers when retrieving
    return campaignContacts.map(contact => ({
      ...contact,
      phoneNumber: normalizePhoneNumber(contact.phoneNumber)
    }));
  }

  async createContact(insertContact: InsertContact): Promise<Contact> {
    // Normalize phone number before storing
    const normalizedContact = { ...insertContact, phoneNumber: normalizePhoneNumber(insertContact.phoneNumber) };
    const result = await db.insert(contacts).values(normalizedContact).returning();
    return result[0];
  }

  async createContactsBulk(contactsData: Array<{ phoneNumber: string; timezone?: string }>): Promise<Contact[]> {
    const normalizedContacts = contactsData.map((item) => ({
      phoneNumber: normalizePhoneNumber(item.phoneNumber), // Normalize before storing
      timezone: item.timezone || "EST",
      name: null,
      email: null,
      campaignId: null,
      status: "pending" as const,
      validationStatus: "valid" as const,
    }));
    const result = await db.insert(contacts).values(normalizedContacts).returning();
    return result;
  }

  async updateContact(id: string, updates: Partial<Contact>): Promise<Contact | undefined> {
    const result = await db
      .update(contacts)
      .set(updates)
      .where(eq(contacts.id, id))
      .returning();
    return result[0];
  }

  async deleteContact(id: string): Promise<boolean> {
    const result = await db.delete(contacts).where(eq(contacts.id, id)).returning();
    return result.length > 0;
  }

  async getCallLogs(): Promise<CallLog[]> {
    const result = await db.select().from(callLogs).orderBy(callLogs.startedAt);
    return result.reverse();
  }

  async getCallLog(id: string): Promise<CallLog | undefined> {
    const result = await db.select().from(callLogs).where(eq(callLogs.id, id));
    return result[0];
  }

  async getCallLogByCallSid(callSid: string): Promise<CallLog | undefined> {
    const result = await db.select().from(callLogs).where(eq(callLogs.callSid, callSid));
    return result[0];
  }

  async getCallLogsByCampaign(campaignId: string): Promise<CallLog[]> {
    return await db.select().from(callLogs).where(eq(callLogs.campaignId, campaignId));
  }

  async createCallLog(insertCallLog: InsertCallLog): Promise<CallLog> {
    const result = await db.insert(callLogs).values(insertCallLog).returning();
    return result[0];
  }

  async updateCallLog(id: string, updates: Partial<CallLog>): Promise<CallLog | undefined> {
    const result = await db
      .update(callLogs)
      .set(updates)
      .where(eq(callLogs.id, id))
      .returning();
    return result[0];
  }

  async getAppointments(): Promise<Appointment[]> {
    const result = await db.select().from(appointments).orderBy(appointments.createdAt);
    return result.reverse();
  }

  async getAppointment(id: string): Promise<Appointment | undefined> {
    const result = await db.select().from(appointments).where(eq(appointments.id, id));
    return result[0];
  }

  async createAppointment(insertAppointment: InsertAppointment): Promise<Appointment> {
    const result = await db.insert(appointments).values(insertAppointment).returning();
    return result[0];
  }

  async updateAppointment(id: string, updates: Partial<Appointment>): Promise<Appointment | undefined> {
    const result = await db
      .update(appointments)
      .set(updates)
      .where(eq(appointments.id, id))
      .returning();
    return result[0];
  }

  async getAvailabilitySlots(): Promise<AvailabilitySlot[]> {
    const result = await db.select().from(availabilitySlots).orderBy(availabilitySlots.dayOfWeek, availabilitySlots.startTime);
    return result;
  }

  async getAvailabilitySlot(id: string): Promise<AvailabilitySlot | undefined> {
    const result = await db.select().from(availabilitySlots).where(eq(availabilitySlots.id, id));
    return result[0];
  }

  async getAvailableSlots(dayOfWeek: number): Promise<AvailabilitySlot[]> {
    const result = await db
      .select()
      .from(availabilitySlots)
      .where(
        and(
          eq(availabilitySlots.dayOfWeek, dayOfWeek),
          eq(availabilitySlots.isAvailable, true),
          lt(availabilitySlots.currentBookings, availabilitySlots.maxBookings)
        )
      );
    return result;
  }

  async createAvailabilitySlot(insertSlot: InsertAvailabilitySlot): Promise<AvailabilitySlot> {
    const result = await db.insert(availabilitySlots).values(insertSlot).returning();
    return result[0];
  }

  async updateAvailabilitySlot(id: string, updates: Partial<AvailabilitySlot>): Promise<AvailabilitySlot | undefined> {
    const result = await db
      .update(availabilitySlots)
      .set(updates)
      .where(eq(availabilitySlots.id, id))
      .returning();
    return result[0];
  }

  async deleteAvailabilitySlot(id: string): Promise<boolean> {
    const result = await db.delete(availabilitySlots).where(eq(availabilitySlots.id, id)).returning();
    return result.length > 0;
  }

  async getDncList(): Promise<DncEntry[]> {
    return await db.select().from(dncList).orderBy(dncList.addedAt);
  }

  async isPhoneOnDnc(phoneNumber: string): Promise<boolean> {
    const normalized = normalizePhoneNumber(phoneNumber);
    const result = await db.select().from(dncList).where(eq(dncList.phoneNumber, normalized));
    return result.length > 0;
  }

  async addToDnc(phoneNumber: string, reason: string = "opted-out"): Promise<DncEntry> {
    const normalized = normalizePhoneNumber(phoneNumber);
    const existing = await db.select().from(dncList).where(eq(dncList.phoneNumber, normalized));
    if (existing.length > 0) {
      return existing[0];
    }
    const result = await db.insert(dncList).values({ phoneNumber: normalized, reason }).returning();
    return result[0];
  }

  async removeFromDnc(phoneNumber: string): Promise<boolean> {
    const normalized = normalizePhoneNumber(phoneNumber);
    const result = await db.delete(dncList).where(eq(dncList.phoneNumber, normalized)).returning();
    return result.length > 0;
  }

  async getTrainingBookings(): Promise<TrainingBooking[]> {
    const result = await db.select().from(trainingBookings).orderBy(trainingBookings.startAt);
    return result;
  }

  async getTrainingBooking(id: string): Promise<TrainingBooking | undefined> {
    const result = await db.select().from(trainingBookings).where(eq(trainingBookings.id, id));
    return result[0];
  }

  async getTrainingBookingByBookingId(bookingId: string): Promise<TrainingBooking | undefined> {
    const result = await db.select().from(trainingBookings).where(eq(trainingBookings.bookingId, bookingId));
    return result[0];
  }

  async getTrainingBookingByPhone(phoneNumber: string): Promise<TrainingBooking[]> {
    const normalized = normalizePhoneNumber(phoneNumber);
    return await db.select().from(trainingBookings).where(eq(trainingBookings.phoneNumber, normalized));
  }

  async getBookingsNeedingReminder24h(): Promise<TrainingBooking[]> {
    const now = new Date();
    // Get any bookings in the next 24 hours that haven't had a 24h reminder
    // This catches both scheduled reminders AND missed ones when app restarts
    const in1h = new Date(now.getTime() + 1 * 60 * 60 * 1000); // At least 1h away (so 1h reminder can still happen)
    const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    
    return await db.select().from(trainingBookings).where(
      and(
        eq(trainingBookings.status, "booked"),
        gte(trainingBookings.startAt, in1h),
        lte(trainingBookings.startAt, in24h),
        isNull(trainingBookings.reminder24hSentAt)
      )
    );
  }

  async getBookingsNeedingReminder1h(): Promise<TrainingBooking[]> {
    const now = new Date();
    // Get any bookings in the next 1 hour that haven't had a 1h reminder
    // Also include bookings up to 10 minutes past (in case we just missed it)
    const tenMinAgo = new Date(now.getTime() - 10 * 60 * 1000);
    const in1h = new Date(now.getTime() + 60 * 60 * 1000);
    
    return await db.select().from(trainingBookings).where(
      and(
        eq(trainingBookings.status, "booked"),
        gte(trainingBookings.startAt, tenMinAgo),
        lte(trainingBookings.startAt, in1h),
        isNull(trainingBookings.reminder1hSentAt)
      )
    );
  }

  async createTrainingBooking(booking: InsertTrainingBooking): Promise<TrainingBooking> {
    const normalizedBooking = {
      ...booking,
      phoneNumber: normalizePhoneNumber(booking.phoneNumber),
    };
    const result = await db.insert(trainingBookings).values(normalizedBooking).returning();
    return result[0];
  }

  async updateTrainingBooking(id: string, updates: Partial<TrainingBooking>): Promise<TrainingBooking | undefined> {
    const updateData = {
      ...updates,
      updatedAt: new Date(),
    };
    const result = await db.update(trainingBookings).set(updateData).where(eq(trainingBookings.id, id)).returning();
    return result[0];
  }

  async cancelTrainingBooking(id: string): Promise<TrainingBooking | undefined> {
    const result = await db.update(trainingBookings)
      .set({ status: "cancelled", updatedAt: new Date() })
      .where(eq(trainingBookings.id, id))
      .returning();
    return result[0];
  }
}

export const storage = new DatabaseStorage();
