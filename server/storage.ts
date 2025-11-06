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
} from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  getCampaigns(): Promise<Campaign[]>;
  getCampaign(id: string): Promise<Campaign | undefined>;
  createCampaign(campaign: InsertCampaign): Promise<Campaign>;
  updateCampaignStatus(id: string, status: string): Promise<Campaign | undefined>;
  deleteCampaign(id: string): Promise<boolean>;

  getContacts(): Promise<Contact[]>;
  getContact(id: string): Promise<Contact | undefined>;
  getContactsByCampaign(campaignId: string): Promise<Contact[]>;
  createContact(contact: InsertContact): Promise<Contact>;
  createContactsBulk(phoneNumbers: string[]): Promise<Contact[]>;
  deleteContact(id: string): Promise<boolean>;

  getCallLogs(): Promise<CallLog[]>;
  getCallLog(id: string): Promise<CallLog | undefined>;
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
}

export class MemStorage implements IStorage {
  private campaigns: Map<string, Campaign>;
  private contacts: Map<string, Contact>;
  private callLogs: Map<string, CallLog>;
  private appointments: Map<string, Appointment>;
  private availabilitySlots: Map<string, AvailabilitySlot>;

  constructor() {
    this.campaigns = new Map();
    this.contacts = new Map();
    this.callLogs = new Map();
    this.appointments = new Map();
    this.availabilitySlots = new Map();
  }

  async getCampaigns(): Promise<Campaign[]> {
    return Array.from(this.campaigns.values());
  }

  async getCampaign(id: string): Promise<Campaign | undefined> {
    return this.campaigns.get(id);
  }

  async createCampaign(insertCampaign: InsertCampaign): Promise<Campaign> {
    const id = randomUUID();
    const campaign: Campaign = {
      ...insertCampaign,
      id,
      createdAt: new Date(),
    };
    this.campaigns.set(id, campaign);
    return campaign;
  }

  async updateCampaignStatus(id: string, status: string): Promise<Campaign | undefined> {
    const campaign = this.campaigns.get(id);
    if (!campaign) return undefined;
    
    const updated = { ...campaign, status };
    this.campaigns.set(id, updated);
    return updated;
  }

  async deleteCampaign(id: string): Promise<boolean> {
    return this.campaigns.delete(id);
  }

  async getContacts(): Promise<Contact[]> {
    return Array.from(this.contacts.values());
  }

  async getContact(id: string): Promise<Contact | undefined> {
    return this.contacts.get(id);
  }

  async getContactsByCampaign(campaignId: string): Promise<Contact[]> {
    return Array.from(this.contacts.values()).filter(
      (contact) => contact.campaignId === campaignId
    );
  }

  async createContact(insertContact: InsertContact): Promise<Contact> {
    const id = randomUUID();
    const contact: Contact = {
      ...insertContact,
      id,
      addedAt: new Date(),
    };
    this.contacts.set(id, contact);
    return contact;
  }

  async createContactsBulk(phoneNumbers: string[]): Promise<Contact[]> {
    const contacts: Contact[] = [];
    for (const phoneNumber of phoneNumbers) {
      const contact = await this.createContact({
        phoneNumber,
        name: null,
        campaignId: null,
        status: "pending",
        validationStatus: "valid",
      });
      contacts.push(contact);
    }
    return contacts;
  }

  async deleteContact(id: string): Promise<boolean> {
    return this.contacts.delete(id);
  }

  async getCallLogs(): Promise<CallLog[]> {
    return Array.from(this.callLogs.values()).sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );
  }

  async getCallLog(id: string): Promise<CallLog | undefined> {
    return this.callLogs.get(id);
  }

  async getCallLogsByCampaign(campaignId: string): Promise<CallLog[]> {
    return Array.from(this.callLogs.values()).filter(
      (log) => log.campaignId === campaignId
    );
  }

  async createCallLog(insertCallLog: InsertCallLog): Promise<CallLog> {
    const id = randomUUID();
    const callLog: CallLog = {
      ...insertCallLog,
      id,
      startedAt: new Date(),
    };
    this.callLogs.set(id, callLog);
    return callLog;
  }

  async updateCallLog(id: string, updates: Partial<CallLog>): Promise<CallLog | undefined> {
    const callLog = this.callLogs.get(id);
    if (!callLog) return undefined;
    
    const updated = { ...callLog, ...updates };
    this.callLogs.set(id, updated);
    return updated;
  }

  async getAppointments(): Promise<Appointment[]> {
    return Array.from(this.appointments.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  async getAppointment(id: string): Promise<Appointment | undefined> {
    return this.appointments.get(id);
  }

  async createAppointment(insertAppointment: InsertAppointment): Promise<Appointment> {
    const id = randomUUID();
    const appointment: Appointment = {
      ...insertAppointment,
      id,
      createdAt: new Date(),
    };
    this.appointments.set(id, appointment);
    return appointment;
  }

  async updateAppointment(id: string, updates: Partial<Appointment>): Promise<Appointment | undefined> {
    const appointment = this.appointments.get(id);
    if (!appointment) return undefined;
    
    const updated = { ...appointment, ...updates };
    this.appointments.set(id, updated);
    return updated;
  }

  async getAvailabilitySlots(): Promise<AvailabilitySlot[]> {
    return Array.from(this.availabilitySlots.values()).sort(
      (a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime)
    );
  }

  async getAvailabilitySlot(id: string): Promise<AvailabilitySlot | undefined> {
    return this.availabilitySlots.get(id);
  }

  async getAvailableSlots(dayOfWeek: number): Promise<AvailabilitySlot[]> {
    return Array.from(this.availabilitySlots.values()).filter(
      (slot) => slot.dayOfWeek === dayOfWeek && slot.isAvailable && slot.currentBookings < slot.maxBookings
    );
  }

  async createAvailabilitySlot(insertSlot: InsertAvailabilitySlot): Promise<AvailabilitySlot> {
    const id = randomUUID();
    const slot: AvailabilitySlot = {
      ...insertSlot,
      id,
    };
    this.availabilitySlots.set(id, slot);
    return slot;
  }

  async updateAvailabilitySlot(id: string, updates: Partial<AvailabilitySlot>): Promise<AvailabilitySlot | undefined> {
    const slot = this.availabilitySlots.get(id);
    if (!slot) return undefined;
    
    const updated = { ...slot, ...updates };
    this.availabilitySlots.set(id, updated);
    return updated;
  }

  async deleteAvailabilitySlot(id: string): Promise<boolean> {
    return this.availabilitySlots.delete(id);
  }
}

export const storage = new MemStorage();
