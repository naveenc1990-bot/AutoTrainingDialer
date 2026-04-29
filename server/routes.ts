import type { Express, Request } from "express";
import { createServer, type Server } from "http";
import path from "path";
import { storage } from "./storage";
import { insertCampaignSchema, insertContactSchema, insertCallLogSchema, insertAppointmentSchema, insertAvailabilitySlotSchema, insertTrainingBookingSchema } from "@shared/schema";
import { makeCall, makeReminderCall, sendSMS, generateTwiML, generateVoicemailTwiML, twilioClient, twilioPhoneNumber } from "./twilio";
import twilio from "twilio";
import { sendEmail, generateAppointmentEmail, generateRSLEmail } from "./email";
import { z } from "zod";
import crypto from "crypto";

// Build the base URL for webhook callbacks — works correctly behind Replit's reverse proxy
// Prefers x-forwarded-host (set by proxy) over the raw Host header
function getBaseUrl(req: Request): string {
  const proto = req.get("x-forwarded-proto") || req.protocol || "https";
  const host = req.get("x-forwarded-host") || req.get("host") || "localhost:5000";
  return `${proto}://${host}`;
}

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

export async function registerRoutes(app: Express): Promise<Server> {
  app.get("/api/config", async (req, res) => {
    res.json({
      twilioConfigured: Boolean(twilioClient && twilioPhoneNumber),
      emailConfigured: Boolean(process.env.EMAIL_USER && process.env.EMAIL_PASS),
    });
  });

  // Manual SMS sending endpoint
  app.post("/api/send-sms", async (req, res) => {
    try {
      const { to, message } = req.body;
      if (!to || !message) {
        return res.status(400).json({ error: "Missing 'to' or 'message' field" });
      }
      const success = await sendSMS(to, message);
      if (success) {
        res.json({ success: true, message: `SMS sent to ${to}` });
      } else {
        res.status(500).json({ error: "Failed to send SMS" });
      }
    } catch (error) {
      console.error("[SMS] Error:", error);
      res.status(500).json({ error: "Failed to send SMS" });
    }
  });
  app.get("/api/campaigns", async (req, res) => {
    const campaigns = await storage.getCampaigns();
    res.json(campaigns);
  });

  app.get("/api/campaigns/:id", async (req, res) => {
    const campaign = await storage.getCampaign(req.params.id);
    if (!campaign) {
      return res.status(404).json({ error: "Campaign not found" });
    }
    res.json(campaign);
  });

  app.post("/api/campaigns", async (req, res) => {
    try {
      const data = insertCampaignSchema.parse(req.body);
      const campaign = await storage.createCampaign(data);
      res.status(201).json(campaign);
    } catch (error) {
      res.status(400).json({ error: "Invalid campaign data" });
    }
  });

  app.patch("/api/campaigns/:id/status", async (req, res) => {
    try {
      const { status } = req.body;
      const campaign = await storage.updateCampaignStatus(req.params.id, status);
      if (!campaign) {
        return res.status(404).json({ error: "Campaign not found" });
      }
      res.json(campaign);
    } catch (error) {
      res.status(400).json({ error: "Invalid status update" });
    }
  });

  app.patch("/api/campaigns/:id", async (req, res) => {
    try {
      const data = insertCampaignSchema.partial().parse(req.body);
      const campaign = await storage.updateCampaign(req.params.id, data);
      if (!campaign) {
        return res.status(404).json({ error: "Campaign not found" });
      }
      res.json(campaign);
    } catch (error) {
      res.status(400).json({ error: "Invalid campaign data" });
    }
  });

  app.delete("/api/campaigns/:id", async (req, res) => {
    const deleted = await storage.deleteCampaign(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: "Campaign not found" });
    }
    res.status(204).send();
  });

  app.post("/api/campaigns/:id/bulk-contacts", async (req, res) => {
    try {
      const { contactsWithTimezone, phoneNumbers } = req.body;
      
      // Support both new format (contactsWithTimezone) and old format (phoneNumbers) for backward compatibility
      const contacts = contactsWithTimezone || phoneNumbers || [];
      
      if (!Array.isArray(contacts)) {
        return res.status(400).json({ error: "contacts must be an array" });
      }
      
      const campaign = await storage.getCampaign(req.params.id);
      if (!campaign) {
        return res.status(404).json({ error: "Campaign not found" });
      }

      // Convert to contact objects with timezone support
      const contactsToCreate = contacts.map(item => {
        if (typeof item === 'string') {
          // Old format: just phone numbers
          return { phoneNumber: item, timezone: "EST" };
        } else {
          // New format: { phoneNumber, timezone }
          return { phoneNumber: item.phoneNumber, timezone: item.timezone || "EST" };
        }
      });
      
      const createdContacts = await storage.createContactsBulk(contactsToCreate);
      
      console.log(`[Bulk Upload] Created ${createdContacts.length} contacts, now associating with campaign ${campaign.id}`);
      
      const contactsWithCampaign = await Promise.all(createdContacts.map(contact => 
        storage.updateContact(contact.id, { campaignId: campaign.id })
      ));

      console.log(`[Bulk Upload] Successfully associated ${contactsWithCampaign.length} contacts with campaign`);
      
      res.status(201).json({ count: contactsWithCampaign.length, contacts: contactsWithCampaign });
    } catch (error) {
      console.error("[Bulk Upload] Error:", error);
      res.status(400).json({ error: "Invalid bulk data" });
    }
  });

  app.get("/api/contacts", async (req, res) => {
    const contacts = await storage.getContacts();
    res.json(contacts);
  });

  app.get("/api/contacts/:id", async (req, res) => {
    const contact = await storage.getContact(req.params.id);
    if (!contact) {
      return res.status(404).json({ error: "Contact not found" });
    }
    res.json(contact);
  });

  app.post("/api/contacts", async (req, res) => {
    try {
      const data = insertContactSchema.parse(req.body);
      // Normalize phone number before saving
      const normalizedData = { ...data, phoneNumber: normalizePhoneNumber(data.phoneNumber) };
      const contact = await storage.createContact(normalizedData);
      res.status(201).json(contact);
    } catch (error) {
      res.status(400).json({ error: "Invalid contact data" });
    }
  });

  app.post("/api/contacts/bulk", async (req, res) => {
    try {
      const { phoneNumbers } = req.body;
      if (!Array.isArray(phoneNumbers)) {
        return res.status(400).json({ error: "phoneNumbers must be an array" });
      }
      // Convert to new format with timezone (default to EST)
      const contactsData = phoneNumbers.map(phone => ({
        phoneNumber: phone,
        timezone: "EST"
      }));
      console.log(`[Bulk Contact] Normalizing ${phoneNumbers.length} phone numbers:`, { before: phoneNumbers.slice(0, 2) });
      const contacts = await storage.createContactsBulk(contactsData);
      res.status(201).json({ count: contacts.length, contacts });
    } catch (error) {
      res.status(400).json({ error: "Invalid bulk data" });
    }
  });

  app.delete("/api/contacts/:id", async (req, res) => {
    const deleted = await storage.deleteContact(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: "Contact not found" });
    }
    res.status(204).send();
  });

  app.post("/api/contacts/bulk-delete", async (req, res) => {
    try {
      const { ids } = req.body;
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ error: "ids must be a non-empty array" });
      }
      let deletedCount = 0;
      for (const id of ids) {
        const deleted = await storage.deleteContact(id);
        if (deleted) deletedCount++;
      }
      res.json({ deletedCount });
    } catch (error) {
      res.status(400).json({ error: "Failed to delete contacts" });
    }
  });

  app.get("/api/call-logs", async (req, res) => {
    const callLogs = await storage.getCallLogs();
    res.json(callLogs);
  });

  app.get("/api/call-logs/:id", async (req, res) => {
    const callLog = await storage.getCallLog(req.params.id);
    if (!callLog) {
      return res.status(404).json({ error: "Call log not found" });
    }
    res.json(callLog);
  });

  app.post("/api/call-logs", async (req, res) => {
    try {
      const data = insertCallLogSchema.parse(req.body);
      const callLog = await storage.createCallLog(data);
      res.status(201).json(callLog);
    } catch (error) {
      res.status(400).json({ error: "Invalid call log data" });
    }
  });

  // Sync stale "initiated" calls with Twilio's actual status
  // Fixes calls stuck at "initiated" when webhooks were unreachable
  app.post("/api/call-logs/sync-stale", async (req, res) => {
    if (!twilioClient) {
      return res.status(503).json({ error: "Twilio not configured" });
    }

    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    const allLogs = await storage.getCallLogs();
    const staleLogs = allLogs.filter(log =>
      (log.status === "initiated" || log.status === "ringing" || log.status === "in-progress") &&
      new Date(log.startedAt) < tenMinutesAgo &&
      log.callSid
    );

    console.log(`[Sync Stale] Found ${staleLogs.length} stale calls to sync`);

    const results = { synced: 0, errors: 0, skipped: 0 };

    for (const log of staleLogs) {
      try {
        const twilioCall = await twilioClient.calls(log.callSid!).fetch();
        const updates: any = { status: twilioCall.status };

        if (twilioCall.status === "completed") {
          updates.endedAt = new Date(twilioCall.endTime as unknown as string);
          if (twilioCall.duration) updates.duration = parseInt(twilioCall.duration);
          if (!log.outcome) updates.outcome = "no-answer";
        } else if (["no-answer", "busy", "failed", "canceled"].includes(twilioCall.status)) {
          updates.outcome = "no-answer";
          updates.endedAt = new Date();
        }

        await storage.updateCallLog(log.id, updates);
        console.log(`[Sync Stale] ${log.callSid} → ${twilioCall.status} (duration: ${twilioCall.duration}s)`);
        results.synced++;
      } catch (err: any) {
        console.error(`[Sync Stale] Failed for ${log.callSid}:`, err?.message);
        // If Twilio returns 404 (SID not found) or another error, mark as failed
        await storage.updateCallLog(log.id, { status: "failed", outcome: "no-answer", endedAt: new Date() });
        results.errors++;
      }
    }

    res.json({ ...results, total: staleLogs.length, message: `Synced ${results.synced} calls from Twilio` });
  });

  // Callback report - all calls where customer chose callback (option 4)
  app.get("/api/reports/callbacks", async (req, res) => {
    try {
      const allLogs = await storage.getCallLogs();
      const allCampaigns = await storage.getCampaigns();
      const campaignMap = Object.fromEntries(allCampaigns.map(c => [c.id, c]));

      // Only include the original callback request records (outcome = callback-scheduled)
      // The follow-up call logs (ivrPath = callback-call-placed) are linked via callbackCallLogId
      const callbackLogs = allLogs.filter(log => 
        log.outcome === "callback-scheduled"
      );

      const results = await Promise.all(callbackLogs.map(async (log) => {
        let followUpLog = null;
        if (log.callbackCallLogId) {
          const followUp = allLogs.find(l => l.callSid === log.callbackCallLogId || l.id === log.callbackCallLogId);
          if (followUp) {
            followUpLog = {
              outcome: followUp.outcome,
              startedAt: followUp.startedAt,
              duration: followUp.duration,
              ivrPath: followUp.ivrPath,
              answeringMachineDetection: followUp.answeringMachineDetection,
              status: followUp.status,
            };
          }
        }
        return {
          ...log,
          campaignName: campaignMap[log.campaignId]?.name || "Unknown",
          followUpLog,
        };
      }));

      res.json(results);
    } catch (error) {
      console.error("[API] Error fetching callback report:", error);
      res.status(500).json({ error: "Failed to fetch callback report" });
    }
  });

  // Alternate number report - calls where customer entered a different phone number
  app.get("/api/reports/alternate-numbers", async (req, res) => {
    try {
      const allLogs = await storage.getCallLogs();
      const allCampaigns = await storage.getCampaigns();
      const campaignMap = Object.fromEntries(allCampaigns.map(c => [c.id, c]));

      const alternateLogs = allLogs.filter(log => log.alternatePhone && log.alternatePhone.trim() !== "");

      const results = alternateLogs.map(log => ({
        ...log,
        campaignName: campaignMap[log.campaignId]?.name || "Unknown",
      }));

      res.json(results);
    } catch (error) {
      console.error("[API] Error fetching alternate number report:", error);
      res.status(500).json({ error: "Failed to fetch alternate number report" });
    }
  });

  // Resend SMS to alternate number
  app.post("/api/calls/send-sms", async (req, res) => {
    try {
      const { phoneNumber, message } = req.body;
      if (!phoneNumber) return res.status(400).json({ error: "Phone number required" });
      const bookingLink = "https://event-scheduler-1--naveenc1990.replit.app";
      const smsText = message || `Thank you for choosing to receive training! Please book your training slot at your convenience using this link: ${bookingLink}`;
      const sent = await sendSMS(phoneNumber, smsText);
      res.json({ success: sent });
    } catch (error) {
      console.error("[API] Error sending SMS:", error);
      res.status(500).json({ error: "Failed to send SMS" });
    }
  });

  app.get("/api/appointments", async (req, res) => {
    const appointments = await storage.getAppointments();
    res.json(appointments);
  });

  app.get("/api/appointments/:id", async (req, res) => {
    const appointment = await storage.getAppointment(req.params.id);
    if (!appointment) {
      return res.status(404).json({ error: "Appointment not found" });
    }
    res.json(appointment);
  });

  app.post("/api/appointments", async (req, res) => {
    try {
      const data = insertAppointmentSchema.parse(req.body);
      const appointment = await storage.createAppointment(data);
      res.status(201).json(appointment);
    } catch (error) {
      res.status(400).json({ error: "Invalid appointment data" });
    }
  });

  app.get("/api/availability", async (req, res) => {
    const slots = await storage.getAvailabilitySlots();
    res.json(slots);
  });

  app.get("/api/availability/:id", async (req, res) => {
    const slot = await storage.getAvailabilitySlot(req.params.id);
    if (!slot) {
      return res.status(404).json({ error: "Availability slot not found" });
    }
    res.json(slot);
  });

  app.post("/api/availability", async (req, res) => {
    try {
      const data = insertAvailabilitySlotSchema.parse(req.body);
      const slot = await storage.createAvailabilitySlot(data);
      res.status(201).json(slot);
    } catch (error) {
      res.status(400).json({ error: "Invalid availability data" });
    }
  });

  app.patch("/api/availability/:id", async (req, res) => {
    try {
      const slot = await storage.updateAvailabilitySlot(req.params.id, req.body);
      if (!slot) {
        return res.status(404).json({ error: "Availability slot not found" });
      }
      res.json(slot);
    } catch (error) {
      res.status(400).json({ error: "Invalid update data" });
    }
  });

  app.delete("/api/availability/:id", async (req, res) => {
    const deleted = await storage.deleteAvailabilitySlot(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: "Availability slot not found" });
    }
    res.status(204).send();
  });

  app.post("/api/calls/initiate", async (req, res) => {
    try {
      const { campaignId, contactId, phoneNumber } = req.body;
      
      const baseUrl = getBaseUrl(req);
      const callbackUrl = `${baseUrl}/api/twilio/voice`;
      
      const callSid = await makeCall(phoneNumber, callbackUrl);
      
      if (!callSid) {
        return res.status(500).json({ error: "Failed to initiate call" });
      }

      const callLog = await storage.createCallLog({
        campaignId,
        contactId,
        phoneNumber,
        status: "initiated",
        callSid,
        duration: null,
        ivrPath: null,
        outcome: null,
        endedAt: null,
      });

      res.status(201).json(callLog);
    } catch (error) {
      res.status(400).json({ error: "Invalid call initiation request" });
    }
  });

  // Quick dial - call a number without adding to contacts
  app.post("/api/calls/quick-dial", async (req, res) => {
    try {
      const { phoneNumber, campaignId } = req.body;
      
      if (!phoneNumber || !campaignId) {
        return res.status(400).json({ error: "Phone number and campaign are required" });
      }
      
      const campaign = await storage.getCampaign(campaignId);
      if (!campaign) {
        return res.status(404).json({ error: "Campaign not found" });
      }
      
      const baseUrl = getBaseUrl(req);
      const callbackUrl = `${baseUrl}/api/twilio/voice`;
      
      const callSid = await makeCall(phoneNumber, callbackUrl);
      
      if (!callSid) {
        return res.status(500).json({ error: "Failed to initiate call" });
      }

      const callLog = await storage.createCallLog({
        campaignId,
        contactId: null,
        phoneNumber,
        status: "initiated",
        callSid,
        duration: null,
        ivrPath: null,
        outcome: null,
        endedAt: null,
      });

      console.log(`[Quick Dial] Call initiated to ${phoneNumber} using campaign "${campaign.name}"`);
      res.status(201).json(callLog);
    } catch (error) {
      console.error("[Quick Dial] Error:", error);
      res.status(400).json({ error: "Failed to initiate quick dial" });
    }
  });

  app.post("/api/campaigns/:id/bulk-call", async (req, res) => {
    try {
      const campaignId = req.params.id;
      const { selectedTimezones } = req.body; // Optional: array of timezones to filter by (e.g., ["EST", "CST"])
      const campaign = await storage.getCampaign(campaignId);
      
      if (!campaign) {
        return res.status(404).json({ error: "Campaign not found" });
      }

      const contacts = await storage.getContacts();
      
      // Get contacts in this campaign
      let campaignContacts = contacts.filter(c => c.campaignId === campaignId);
      
      // Filter by selected timezones if provided
      if (selectedTimezones && Array.isArray(selectedTimezones) && selectedTimezones.length > 0) {
        campaignContacts = campaignContacts.filter(c => 
          selectedTimezones.includes(c.timezone || "EST")
        );
        console.log(`[Bulk Call] Filtered to ${campaignContacts.length} contacts in timezones: ${selectedTimezones.join(", ")}`);
      }

      // 48-hour cooldown: don't call if they accepted (Option 1) within last 48 hours
      // doNotCall flag is still permanent (for Option 3)
      const now = new Date();
      const fortyEightHoursAgo = new Date(now.getTime() - 48 * 60 * 60 * 1000);
      
      // Get permanent DNC list for checking
      const dncListEntries = await storage.getDncList();
      const dncPhoneNumbers = new Set(dncListEntries.map(d => d.phoneNumber));
      
      const contactsToCall = campaignContacts.filter(c => {
        // Check permanent DNC list first (persists even if contact was deleted and re-added)
        const normalizedPhone = c.phoneNumber.startsWith('+') ? c.phoneNumber : '+1' + c.phoneNumber.replace(/[\s\-()]/g, '');
        if (dncPhoneNumbers.has(normalizedPhone)) {
          console.log(`[Bulk Call] Skipping ${c.phoneNumber} - on permanent DNC list`);
          return false;
        }
        
        // Permanent DNC (Option 3) - never call
        if (c.doNotCall) return false;
        
        // 48-hour cooldown for Option 1 (accepted training)
        if (c.lastAcceptedAt && new Date(c.lastAcceptedAt) > fortyEightHoursAgo) {
          console.log(`[Bulk Call] Skipping ${c.phoneNumber} - accepted within 48 hours (at ${c.lastAcceptedAt})`);
          return false;
        }
        
        // Check if callback is scheduled for the future (Option 4)
        if (c.callbackScheduledFor && new Date(c.callbackScheduledFor) > now) {
          console.log(`[Bulk Call] Skipping ${c.phoneNumber} - callback scheduled for ${c.callbackScheduledFor}`);
          return false;
        }
        
        return true;
      });

      if (contactsToCall.length === 0) {
        return res.status(400).json({ error: "No eligible contacts to call (all have already accepted or opted out)" });
      }

      const baseUrl = getBaseUrl(req);
      const callbackUrl = `${baseUrl}/api/twilio/voice`;

      console.log(`[Bulk Call] Base URL for webhooks: ${baseUrl} (host=${req.get("host")} x-forwarded-host=${req.get("x-forwarded-host")})`);
      console.log(`[Bulk Call] Starting calls for ${contactsToCall.length}/${campaignContacts.length} eligible contacts (${campaignContacts.length - contactsToCall.length} already accepted or opted out)`);
      
      // Sort contacts by timezone order: EST -> CST -> MST -> PST
      const timezoneOrder = { "EST": 1, "CST": 2, "MST": 3, "PST": 4 };
      const sortedContacts = [...contactsToCall].sort((a, b) => {
        const tzA = (timezoneOrder as any)[a.timezone || "EST"] || 5;
        const tzB = (timezoneOrder as any)[b.timezone || "EST"] || 5;
        return tzA - tzB;
      });
      
      console.log(`[Bulk Call] Sorted contacts by timezone:`, sortedContacts.map(c => `${c.phoneNumber}(${c.timezone})`).join(", "));
      
      const callResults = [];
      
      // Call each number sequentially with 1 second delay between calls (Twilio's default limit is 1 CPS)
      for (const contact of sortedContacts) {
        try {
          const callSid = await makeCall(contact.phoneNumber, callbackUrl);
          
          if (callSid) {
            const callLog = await storage.createCallLog({
              campaignId,
              contactId: contact.id,
              phoneNumber: contact.phoneNumber,
              status: "initiated",
              callSid,
              duration: null,
              ivrPath: null,
              outcome: null,
              endedAt: null,
            });
            console.log(`[Bulk Call] Call initiated for ${contact.phoneNumber} with SID ${callSid}`);
            callResults.push({ success: true, contact: contact.phoneNumber, callLog });
          } else {
            console.warn(`[Bulk Call] Failed to get SID for ${contact.phoneNumber}`);
            callResults.push({ success: false, contact: contact.phoneNumber, error: "No call SID returned" });
          }
        } catch (error) {
          console.error(`[Bulk Call] Error calling ${contact.phoneNumber}:`, error);
          callResults.push({ success: false, contact: contact.phoneNumber, error: String(error) });
        }
        
        // Wait 1 second before calling the next number (Twilio's default CPS limit is 1 call/second)
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
      
      const successCount = callResults.filter(r => r.success).length;
      const skippedCount = campaignContacts.length - contactsToCall.length;
      
      console.log(`[Bulk Call] Completed: ${successCount}/${contactsToCall.length} calls initiated (${skippedCount} skipped - already accepted or DNC)`);
      res.status(200).json({ 
        campaignId, 
        totalContacts: campaignContacts.length,
        callableContacts: contactsToCall.length,
        skippedCount,
        successCount,
        results: callResults 
      });
    } catch (error) {
      console.error("[Bulk Call] Error:", error);
      res.status(500).json({ error: "Failed to initiate bulk calls" });
    }
  });

  app.post("/api/twilio/voice", async (req, res) => {
    const callSid = req.body.CallSid;
    const baseUrl = getBaseUrl(req);
    
    const callLogs = await storage.getCallLogs();
    const callLog = callLogs.find(log => log.callSid === callSid);
    
    let gatherUrl = `${baseUrl}/api/twilio/gather-initial`;
    let message = "Hello! This is a call from Azuga. Thank you for being a valued customer. We'd like to offer a 30-minute training session to help you use our system more effectively, at a time convenient for you. Please press one of the following options: 1, Schedule training. 2, Skip training. 3, Stop receiving calls. 4, Call again after 3 days. If you choose option 1, you will receive a text message with a link to book your preferred slot.";
    
    if (callLog) {
      const campaign = await storage.getCampaign(callLog.campaignId);
      
      if (campaign) {
        if (campaign.type === "device_recovery") {
          gatherUrl = `${baseUrl}/api/twilio/device-recovery/gather-initial`;
          message = "Hello, this is Azuga calling about an important device return. We request you to ship back the Azuga devices to us at the earliest. The good news is, we've already created a prepaid return shipping label for you at no cost. Press 1 to receive the return shipping label via email right now, so you can print it and ship the device today. Press 2 if you've already shipped the device back to us. Press 3 if you need more time and would like us to call you back in a few days. Press 9 to be removed from our calling list.";
          
          if (campaign.ivrScript && campaign.ivrScript.trim()) {
            message = campaign.ivrScript;
          }
        } else if (campaign.type === "sales") {
          gatherUrl = `${baseUrl}/api/twilio/sales/gather-initial`;
          message = "Hello, this is Azuga calling to share information about our GPS tracking solutions. Say or press 1 to schedule a live demo with our team. Say or press 2 to request a free trial device. Say or press 3 if you'd prefer we don't call again. Thank you!";
          
          if (campaign.ivrScript && campaign.ivrScript.trim()) {
            message = campaign.ivrScript;
          }
        } else if (campaign.type === "phly") {
          gatherUrl = `${baseUrl}/api/twilio/phly/gather-initial`;
          message = "Hello, this is the philly Support Team. Our records show that your device has not been in use. Please choose one of the following options. Press 1 if Return shipping label required to return devices. Press 2 if you would like to keep the device for another vehicle. Press 3 for troubleshooting support or to speak with a representative. To repeat these options, press 9.";
          
          if (campaign.ivrScript && campaign.ivrScript.trim()) {
            message = campaign.ivrScript;
          }
        } else {
          if (campaign.ivrScript && campaign.ivrScript.trim()) {
            message = campaign.ivrScript;
          }
        }
      }
    }
    
    const twiml = generateTwiML(message, gatherUrl);
    
    console.log("[IVR] Voice endpoint - Campaign type:", callLog ? "detected" : "unknown");
    console.log("[IVR] Voice endpoint - Generated TwiML:", twiml);
    
    res.type("text/xml");
    res.send(twiml);
  });

  app.post("/api/twilio/gather-initial", async (req, res) => {
    try {
      console.log("[IVR] POST request received to gather-initial");
      console.log("[IVR] Full request body:", JSON.stringify(req.body, null, 2));
      
      const digitInput = req.body.Digits;
      const speechResult = req.body.SpeechResult;
      const callSid = req.body.CallSid;
      const phoneNumber = req.body.To;

      console.log(`[IVR] Received - Digits: ${digitInput}, Speech: ${speechResult}, to ${phoneNumber} (Call SID: ${callSid})`);

      // Map speech to digit
      let digit = digitInput;
      if (speechResult) {
        const speech = speechResult.toLowerCase().replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "").trim();
        if (speech.includes("one") || speech.includes("1")) digit = "1";
        else if (speech.includes("two") || speech.includes("2")) digit = "2";
        else if (speech.includes("three") || speech.includes("3")) digit = "3";
        else if (speech.includes("four") || speech.includes("4")) digit = "4";
      }

      console.log(`[IVR] Interpreted selection: ${digit}`);

      const callLogs = await storage.getCallLogs();
      const callLog = callLogs.find(log => log.callSid === callSid);

      if (digit === "1") {
        if (callLog) {
          await storage.updateCallLog(callLog.id, { 
            ivrPath: "interested"
          });
        }

        const baseUrl = getBaseUrl(req);
        const confirmUrl = `${baseUrl}/api/twilio/gather-phone-confirm`;
        
        const twiml = generateTwiML(
          `Is this your mobile number? Will you receive text if we send a message on this number? If yes, press 4. If not, press 5 and enter your number.`,
          confirmUrl
        );
      
        res.type("text/xml");
        res.send(twiml);
    } else if (digit === "2") {
      const bookingLink = "https://event-scheduler-1--naveenc1990.replit.app";
      const smsMessage = `Thank you for your time! Here's the training booking link in case you need it in the future: ${bookingLink}`;
      
      console.log(`[IVR] Option 2 - Attempting to send SMS to ${phoneNumber}`);
      let smsSent = false;
      try {
        smsSent = await sendSMS(phoneNumber, smsMessage);
        console.log(`[IVR] SMS send result: ${smsSent ? 'SUCCESS' : 'FAILED'}`);
      } catch (error) {
        console.error("[IVR] Failed to send SMS:", error);
      }

      if (callLog) {
        await storage.updateCallLog(callLog.id, { 
          ivrPath: "not-interested",
          outcome: smsSent ? "declined-link-sent" : "declined"
        });
      }

      const twiml = generateTwiML(
        smsSent 
          ? "Thank you for your time. We will send you the link via text to book your training slot in case you need it in the future. Goodbye."
          : "Thank you for your time. Goodbye."
      );
      
      res.type("text/xml");
      res.send(twiml);
    } else if (digit === "3") {
      if (callLog) {
        await storage.updateCallLog(callLog.id, { 
          ivrPath: "do-not-call",
          outcome: "do-not-call"
        });
        
        await storage.addToDnc(callLog.phoneNumber, "opted-out-training");
        console.log(`[DNC] Added ${callLog.phoneNumber} to permanent DNC list`);
        
        const contact = callLog.contactId ? await storage.getContact(callLog.contactId) : undefined;
        if (contact) {
          await storage.updateContact(contact.id, { doNotCall: true });
        }
      }

      const twiml = generateTwiML("We understand. You will not receive any more calls from us. Goodbye.");
      
      res.type("text/xml");
      res.send(twiml);
    } else if (digit === "4") {
      // Option 4: Schedule callback after 3 working days
      // Calculate 3 working days from now (skip weekends)
      const now = new Date();
      let callbackDate = new Date(now);
      let workingDaysAdded = 0;
      
      while (workingDaysAdded < 3) {
        callbackDate.setDate(callbackDate.getDate() + 1);
        const dayOfWeek = callbackDate.getDay();
        // Skip Saturday (6) and Sunday (0)
        if (dayOfWeek !== 0 && dayOfWeek !== 6) {
          workingDaysAdded++;
        }
      }
      
      console.log(`[IVR] Option 4 - Scheduling callback for ${callbackDate.toISOString()}`);
      
      if (callLog) {
        await storage.updateCallLog(callLog.id, { 
          ivrPath: "callback-requested",
          outcome: "callback-scheduled",
          callbackScheduledFor: callbackDate,
          callbackCompleted: false
        });
        
        const contact = callLog.contactId ? await storage.getContact(callLog.contactId) : undefined;
        if (contact) {
          await storage.updateContact(contact.id, { 
            callbackScheduledFor: callbackDate 
          });
          console.log(`[IVR] Contact ${contact.phoneNumber} scheduled for callback on ${callbackDate.toDateString()}`);
        }
      }

      const twiml = generateTwiML("Thank you. We will call you back in 3 working days. Goodbye.");
      
      res.type("text/xml");
      res.send(twiml);
    } else {
      const baseUrl = getBaseUrl(req);
      const gatherUrl = `${baseUrl}/api/twilio/gather-initial`;
      
      const twiml = generateTwiML(
        "Invalid selection. Please press 1 to schedule training, 2 to skip training, 3 to stop receiving calls, or 4 if you want us to call you after 3 days.",
        gatherUrl
      );
      
        res.type("text/xml");
        res.send(twiml);
      }
    } catch (error) {
      console.error("[IVR] Error in gather-initial handler:", error);
      const errorTwiml = generateTwiML("We're sorry, an application error occurred. Please try again later. Goodbye.");
      res.type("text/xml");
      res.send(errorTwiml);
    }
  });

  app.get("/api/twilio/gather-initial", async (req, res) => {
    console.log("[IVR] GET request to gather-initial (timeout case) - hanging up");
    const twiml = generateTwiML("We didn't receive your selection. Goodbye.");
    res.type("text/xml");
    res.send(twiml);
  });

  app.post("/api/twilio/gather-phone-confirm", async (req, res) => {
    try {
      console.log("[IVR] POST request received to gather-phone-confirm");
      const digit = req.body.Digits;
      const callSid = req.body.CallSid;
      const phoneNumber = req.body.To;

      console.log(`[IVR] Phone confirm - Digit: ${digit}, CallSid: ${callSid}`);

      if (digit === "4") {
        const bookingLink = "https://event-scheduler-1--naveenc1990.replit.app";
        const smsMessage = `Thank you for choosing to receive training! Please book your training slot at your convenience using this link: ${bookingLink}`;
        
        console.log(`[IVR] Sending SMS to confirmed number: ${phoneNumber}`);
        let smsSent = false;
        try {
          smsSent = await sendSMS(phoneNumber, smsMessage);
          console.log(`[IVR] SMS send result: ${smsSent ? 'SUCCESS' : 'FAILED'}`);
        } catch (error) {
          console.error("[IVR] Failed to send SMS:", error);
        }

        const callLogs = await storage.getCallLogs();
        const callLog = callLogs.find(log => log.callSid === callSid);
        if (callLog) {
          await storage.updateCallLog(callLog.id, { 
            outcome: smsSent ? "accepted" : "accepted-sms-failed"
          });
          
          // Set 48-hour cooldown for Option 1 (accepted training)
          const contact = callLog.contactId ? await storage.getContact(callLog.contactId) : undefined;
          if (contact) {
            await storage.updateContact(contact.id, { lastAcceptedAt: new Date() });
            console.log(`[IVR] Set 48-hour cooldown for ${contact.phoneNumber}`);
          }
        }

        const twiml = generateTwiML(
          smsSent 
            ? "Thank you! You will receive a text message shortly with a link to book your training slot at your convenience. We look forward to training you. Goodbye!"
            : "Thank you for your interest in training! Unfortunately, we couldn't send you the booking link via text message. Please contact us directly to schedule your training session. Goodbye."
        );
        
        res.type("text/xml");
        res.send(twiml);
      } else if (digit === "5") {
        const baseUrl = getBaseUrl(req);
        const newNumberUrl = `${baseUrl}/api/twilio/gather-new-number`;
        
        const twiml = generateTwiML(
          "Please enter your mobile number followed by the pound key.",
          newNumberUrl,
          true
        );
        
        res.type("text/xml");
        res.send(twiml);
      } else {
        const baseUrl = getBaseUrl(req);
        const confirmUrl = `${baseUrl}/api/twilio/gather-phone-confirm`;
        
        const twiml = generateTwiML(
          "Invalid selection. Press 4 if this is your mobile number, or press 5 to enter a different number.",
          confirmUrl
        );
        
        res.type("text/xml");
        res.send(twiml);
      }
    } catch (error) {
      console.error("[IVR] Error in gather-phone-confirm handler:", error);
      const errorTwiml = generateTwiML("We're sorry, an application error occurred. Please try again later. Goodbye.");
      res.type("text/xml");
      res.send(errorTwiml);
    }
  });

  app.post("/api/twilio/gather-new-number", async (req, res) => {
    try {
      console.log("[IVR] POST request received to gather-new-number");
      const enteredNumber = req.body.Digits;
      const callSid = req.body.CallSid;

      console.log(`[IVR] New number entered: ${enteredNumber}, CallSid: ${callSid}`);

      if (!enteredNumber || enteredNumber.length < 10) {
        const baseUrl = getBaseUrl(req);
        const newNumberUrl = `${baseUrl}/api/twilio/gather-new-number`;
        
        const twiml = generateTwiML(
          "Invalid number. Please enter a valid mobile number followed by the pound key.",
          newNumberUrl,
          true
        );
        
        res.type("text/xml");
        res.send(twiml);
        return;
      }

      const baseUrl = getBaseUrl(req);
      const confirmUrl = `${baseUrl}/api/twilio/gather-number-confirm?number=${enteredNumber}`;
      
      const digitsSpoken = enteredNumber.split('').join(', ');
      const twiml = generateTwiML(
        `You entered: ${digitsSpoken}. Press star to confirm, or press 9 to re-enter.`,
        confirmUrl
      );
      
      res.type("text/xml");
      res.send(twiml);
    } catch (error) {
      console.error("[IVR] Error in gather-new-number handler:", error);
      const errorTwiml = generateTwiML("We're sorry, an application error occurred. Please try again later. Goodbye.");
      res.type("text/xml");
      res.send(errorTwiml);
    }
  });

  app.post("/api/twilio/gather-number-confirm", async (req, res) => {
    try {
      console.log("[IVR] POST request received to gather-number-confirm");
      const digit = req.body.Digits;
      const callSid = req.body.CallSid;
      const confirmedNumber = req.query.number as string;

      console.log(`[IVR] Number confirmation - Digit: ${digit}, Number: ${confirmedNumber}`);

      if (digit === "*") {
        let formattedNumber = confirmedNumber;
        
        if (!formattedNumber.startsWith("+")) {
          if (formattedNumber.length === 10) {
            formattedNumber = `+91${formattedNumber}`;
          } else if (formattedNumber.startsWith("91") && formattedNumber.length === 12) {
            formattedNumber = `+${formattedNumber}`;
          } else if (formattedNumber.startsWith("1") && formattedNumber.length === 11) {
            formattedNumber = `+${formattedNumber}`;
          } else {
            formattedNumber = `+${formattedNumber}`;
          }
        }
        
        const bookingLink = "https://event-scheduler-1--naveenc1990.replit.app";
        const smsMessage = `Thank you for choosing to receive training! Please book your training slot at your convenience using this link: ${bookingLink}`;
        
        console.log(`[IVR] Sending SMS to new number: ${formattedNumber}`);
        let smsSent = false;
        try {
          smsSent = await sendSMS(formattedNumber, smsMessage);
          console.log(`[IVR] SMS send result: ${smsSent ? 'SUCCESS' : 'FAILED'}`);
        } catch (error) {
          console.error("[IVR] Failed to send SMS:", error);
        }

        const callLogs = await storage.getCallLogs();
        const callLog = callLogs.find(log => log.callSid === callSid);
        if (callLog) {
          await storage.updateCallLog(callLog.id, { 
            outcome: smsSent ? "accepted" : "accepted-sms-failed",
            alternatePhone: formattedNumber
          });
          
          // Set 48-hour cooldown for Option 1 (accepted training)
          const contact = callLog.contactId ? await storage.getContact(callLog.contactId) : undefined;
          if (contact) {
            await storage.updateContact(contact.id, { lastAcceptedAt: new Date() });
            console.log(`[IVR] Set 48-hour cooldown for ${contact.phoneNumber}`);
          }
        }

        const twiml = generateTwiML(
          smsSent 
            ? "Thank you! You will receive a text message shortly with a link to book your training slot at your convenience. We look forward to training you. Goodbye!"
            : "Thank you for your interest in training! Unfortunately, we couldn't send you the booking link via text message. Please contact us directly to schedule your training session. Goodbye."
        );
        
        res.type("text/xml");
        res.send(twiml);
      } else if (digit === "9") {
        const baseUrl = getBaseUrl(req);
        const newNumberUrl = `${baseUrl}/api/twilio/gather-new-number`;
        
        const twiml = generateTwiML(
          "Please enter your mobile number followed by the pound key.",
          newNumberUrl,
          true
        );
        
        res.type("text/xml");
        res.send(twiml);
      } else {
        const baseUrl = getBaseUrl(req);
        const confirmUrl = `${baseUrl}/api/twilio/gather-number-confirm?number=${confirmedNumber}`;
        
        const twiml = generateTwiML(
          "Invalid selection. Press star to confirm the number, or press 9 to re-enter.",
          confirmUrl
        );
        
        res.type("text/xml");
        res.send(twiml);
      }
    } catch (error) {
      console.error("[IVR] Error in gather-number-confirm handler:", error);
      const errorTwiml = generateTwiML("We're sorry, an application error occurred. Please try again later. Goodbye.");
      res.type("text/xml");
      res.send(errorTwiml);
    }
  });

  app.post("/api/twilio/gather-date", async (req, res) => {
    const digit = req.body.Digits;
    const callSid = req.body.CallSid;

    const dayMap: Record<string, number> = {
      "1": 1,
      "2": 2,
      "3": 3,
      "4": 4,
      "5": 5,
    };

    const dayNameMap: Record<string, string> = {
      "1": "Monday",
      "2": "Tuesday",
      "3": "Wednesday",
      "4": "Thursday",
      "5": "Friday",
    };

    if (!dayMap[digit]) {
      const baseUrl = getBaseUrl(req);
      const gatherUrl = `${baseUrl}/api/twilio/gather-date`;
      
      const twiml = generateTwiML(
        "Invalid selection. Please press a number between 1 and 5.",
        gatherUrl
      );
      
      res.type("text/xml");
      res.send(twiml);
      return;
    }

    const dayOfWeek = dayMap[digit];
    const availableSlots = await storage.getAvailableSlots(dayOfWeek);

    if (availableSlots.length === 0) {
      const baseUrl = getBaseUrl(req);
      const gatherUrl = `${baseUrl}/api/twilio/gather-date`;
      
      const twiml = generateTwiML(
        "Sorry, no slots available for that day. Please choose another day.",
        gatherUrl
      );
      
      res.type("text/xml");
      res.send(twiml);
      return;
    }

    const callLogs = await storage.getCallLogs();
    const callLog = callLogs.find(log => log.callSid === callSid);
    if (callLog) {
      await storage.updateCallLog(callLog.id, { 
        ivrPath: `interested > ${dayNameMap[digit]}`
      });
    }

    let message = `Great! We have the following slots available on ${dayNameMap[digit]}. `;
    availableSlots.slice(0, 3).forEach((slot, index) => {
      message += `Press ${index + 1} for ${slot.startTime} to ${slot.endTime}. `;
    });

    const baseUrl = getBaseUrl(req);
    const gatherUrl = `${baseUrl}/api/twilio/gather-slot?day=${digit}`;
    
    const twiml = generateTwiML(message, gatherUrl);
    
    res.type("text/xml");
    res.send(twiml);
  });

  app.post("/api/twilio/gather-slot", async (req, res) => {
    const digit = req.body.Digits;
    const callSid = req.body.CallSid;
    const phoneNumber = req.body.From;
    const dayDigit = req.query.day as string;

    const dayMap: Record<string, number> = {
      "1": 1,
      "2": 2,
      "3": 3,
      "4": 4,
      "5": 5,
    };

    const dayNameMap: Record<string, string> = {
      "1": "Monday",
      "2": "Tuesday",
      "3": "Wednesday",
      "4": "Thursday",
      "5": "Friday",
    };

    const dayOfWeek = dayMap[dayDigit];
    const availableSlots = await storage.getAvailableSlots(dayOfWeek);
    const slotIndex = parseInt(digit) - 1;

    if (slotIndex < 0 || slotIndex >= availableSlots.length) {
      const baseUrl = getBaseUrl(req);
      const gatherUrl = `${baseUrl}/api/twilio/gather-slot?day=${dayDigit}`;
      
      const twiml = generateTwiML(
        "Invalid selection. Please try again.",
        gatherUrl
      );
      
      res.type("text/xml");
      res.send(twiml);
      return;
    }

    const selectedSlot = availableSlots[slotIndex];

    const callLogs = await storage.getCallLogs();
    const callLog = callLogs.find(log => log.callSid === callSid);

    if (callLog) {
      const appointment = await storage.createAppointment({
        callLogId: callLog.id,
        contactId: callLog.contactId || "",
        phoneNumber: phoneNumber,
        name: null,
        date: dayNameMap[dayDigit],
        timeSlot: `${selectedSlot.startTime} - ${selectedSlot.endTime}`,
        status: "scheduled",
        confirmationSent: false,
      });

      await storage.updateAvailabilitySlot(selectedSlot.id, {
        currentBookings: selectedSlot.currentBookings + 1,
      });

      await storage.updateCallLog(callLog.id, { 
        outcome: "accepted",
        ivrPath: `interested > ${dayNameMap[dayDigit]} > ${selectedSlot.startTime}`
      });
      
      // Set 48-hour cooldown for Option 1 (accepted training)
      const contact = callLog.contactId ? await storage.getContact(callLog.contactId) : undefined;
      if (contact) {
        await storage.updateContact(contact.id, { lastAcceptedAt: new Date() });
        console.log(`[IVR] Set 48-hour cooldown for ${contact.phoneNumber}`);
      }

      const smsMessage = `Training confirmed for ${dayNameMap[dayDigit]} at ${selectedSlot.startTime}. We'll see you then!`;
      const smsSent = await sendSMS(phoneNumber, smsMessage);

      if (contact && contact.email) {
        const { subject, html } = generateAppointmentEmail(
          phoneNumber,
          dayNameMap[dayDigit],
          `${selectedSlot.startTime} - ${selectedSlot.endTime}`
        );
        await sendEmail(contact.email, subject, html);
      }

      if (smsSent) {
        await storage.updateAppointment(appointment.id, { confirmationSent: true });
      }
    }

    const twiml = generateTwiML(
      "Great! Your training session has been scheduled. You will receive a confirmation via SMS and email. Thank you!"
    );
    
    res.type("text/xml");
    res.send(twiml);
  });

  app.post("/api/twilio/status", async (req, res) => {
    // Always respond 200 first so Twilio doesn't retry on slow DB calls
    res.status(200).send();

    const callSid = req.body.CallSid;
    const callStatus = req.body.CallStatus;
    const callDuration = req.body.CallDuration;

    console.log(`[Twilio Status] SID=${callSid} Status=${callStatus} Duration=${callDuration ?? "N/A"}`);

    if (!callSid || !callStatus) {
      console.warn("[Twilio Status] Missing CallSid or CallStatus in request body");
      return;
    }

    try {
      const callLogs = await storage.getCallLogs();
      const callLog = callLogs.find(log => log.callSid === callSid);

      if (!callLog) {
        console.warn(`[Twilio Status] No call log found for SID ${callSid}`);
        return;
      }

      const updates: any = { status: callStatus };

      if (callStatus === "completed") {
        updates.endedAt = new Date();
        if (callDuration) updates.duration = parseInt(callDuration);
        if (!callLog.outcome) updates.outcome = "abandoned";
      } else if (["no-answer", "busy", "failed", "canceled"].includes(callStatus)) {
        updates.outcome = "no-answer";
        updates.endedAt = new Date();
      }

      await storage.updateCallLog(callLog.id, updates);
      console.log(`[Twilio Status] Updated call log ${callLog.id} → status=${callStatus}`);
    } catch (err) {
      console.error("[Twilio Status] Error updating call log:", err);
    }
  });

  app.post("/api/twilio/recording", async (req, res) => {
    const callSid = req.body.CallSid;
    const recordingSid = req.body.RecordingSid;
    const recordingUrl = req.body.RecordingUrl;
    const recordingStatus = req.body.RecordingStatus;

    const callLogs = await storage.getCallLogs();
    const callLog = callLogs.find(log => log.callSid === callSid);

    if (callLog && recordingUrl && recordingSid) {
      const fullRecordingUrl = recordingUrl.endsWith('.mp3') 
        ? recordingUrl
        : `${recordingUrl}.mp3`;
      
      await storage.updateCallLog(callLog.id, {
        recordingUrl: fullRecordingUrl,
        recordingStatus: recordingStatus || "completed",
      });

    }

    res.status(200).send();
  });

  app.post("/api/twilio/transcription", async (req, res) => {
    const callSid = req.body.CallSid;
    const transcriptionText = req.body.TranscriptionText;
    const transcriptionStatus = req.body.TranscriptionStatus;

    const callLogs = await storage.getCallLogs();
    const callLog = callLogs.find(log => log.callSid === callSid);

    if (callLog && transcriptionText) {
      await storage.updateCallLog(callLog.id, {
        transcriptionText,
        transcriptionStatus: transcriptionStatus || "completed",
      });
    }

    res.status(200).send();
  });

  app.post("/api/twilio/amd", async (req, res) => {
    const callSid = req.body.CallSid;
    const answeredBy = req.body.AnsweredBy;

    const callLogs = await storage.getCallLogs();
    const callLog = callLogs.find(log => log.callSid === callSid);

    if (callLog && answeredBy) {
      await storage.updateCallLog(callLog.id, {
        answeringMachineDetection: answeredBy,
      });

      if (answeredBy === "machine_end_beep" || answeredBy === "machine_end_silence") {
        const campaigns = await storage.getCampaigns();
        const campaign = campaigns.find(c => c.id === callLog.campaignId);
        
        if (campaign?.voicemailMessage && twilioClient) {
          try {
            const baseUrl = getBaseUrl(req);
            const voicemailUrl = `${baseUrl}/api/twilio/voicemail?campaignId=${campaign.id}`;
            
            await twilioClient.calls(callSid).update({
              url: voicemailUrl,
              method: "POST",
            });
          } catch (error) {
            console.error("Error redirecting to voicemail:", error);
          }
        }
      }
    }

    res.status(200).send();
  });

  app.post("/api/twilio/voicemail", async (req, res) => {
    const campaignId = req.query.campaignId as string;
    
    if (campaignId) {
      const campaigns = await storage.getCampaigns();
      const campaign = campaigns.find(c => c.id === campaignId);
      
      if (campaign?.voicemailMessage) {
        const twiml = generateVoicemailTwiML(campaign.voicemailMessage);
        res.type("text/xml");
        res.send(twiml);
        return;
      }
    }
    
    const VoiceResponse = twilio.twiml.VoiceResponse;
    const twiml = new VoiceResponse();
    twiml.hangup();
    res.type("text/xml");
    res.send(twiml.toString());
  });

  app.post("/api/twilio/device-recovery/gather-initial", async (req, res) => {
    try {
      console.log("[Device Recovery] POST request received to gather-initial");
      console.log("[Device Recovery] Request body:", JSON.stringify(req.body, null, 2));

      const digit = req.body.Digits || req.body.SpeechResult;
      const callSid = req.body.CallSid;
      const baseUrl = getBaseUrl(req);

      console.log(`[Device Recovery] Received digit/speech: ${digit}`);

      const speechToDigit: Record<string, string> = {
        "one": "1", "two": "2", "three": "3", "nine": "9",
        "1": "1", "2": "2", "3": "3", "9": "9"
      };
      const normalizedDigit = speechToDigit[digit?.toLowerCase()] || digit;

      const callLogs = await storage.getCallLogs();
      const callLog = callLogs.find(log => log.callSid === callSid);

      if (normalizedDigit === "1") {
        console.log("[Device Recovery] Option 1 - Email RSL selected");
        
        if (callLog) {
          const contact = callLog.contactId ? await storage.getContact(callLog.contactId) : undefined;
          const emailOnFile = contact?.email;

          if (emailOnFile) {
            const confirmUrl = `${baseUrl}/api/twilio/device-recovery/email-confirm?email=${encodeURIComponent(emailOnFile)}`;
            const message = `We have the email address ${emailOnFile} on file. Press 1 to confirm and receive the shipping label, or press 2 to speak with our support team if you need to update your email address.`;
            
            const twiml = generateTwiML(message, confirmUrl);
            res.type("text/xml");
            res.send(twiml);
          } else {
            const message = "We don't have an email address on file. Please press 2 to speak with our support team to provide your email address.";
            const confirmUrl = `${baseUrl}/api/twilio/device-recovery/email-confirm?email=`;
            
            const twiml = generateTwiML(message, confirmUrl);
            res.type("text/xml");
            res.send(twiml);
          }

          await storage.updateCallLog(callLog.id, {
            ivrPath: (callLog.ivrPath || "") + " > Option 1 (Email RSL)",
            outcome: "rsl_email_requested"
          });
        }
        return;
      }

      if (normalizedDigit === "2") {
        console.log("[Device Recovery] Option 2 - Already shipped selected");
        
        if (callLog) {
          await storage.updateCallLog(callLog.id, {
            ivrPath: (callLog.ivrPath || "") + " > Option 2 (Already Shipped)",
            outcome: "already_shipped",
            endedAt: new Date()
          });

          if (callLog.contactId) {
            await storage.updateContact(callLog.contactId, {
              status: "completed"
            });
          }
        }

        const twiml = generateTwiML(
          "Thank you for confirming! We'll update our records. You should receive a confirmation once we receive your device. Have a great day!"
        );
        res.type("text/xml");
        res.send(twiml);
        return;
      }

      if (normalizedDigit === "3") {
        console.log("[Device Recovery] Option 3 - Call back later selected");
        
        if (callLog) {
          await storage.updateCallLog(callLog.id, {
            ivrPath: (callLog.ivrPath || "") + " > Option 3 (Call Back Later)",
            outcome: "callback_requested",
            endedAt: new Date()
          });
        }

        const twiml = generateTwiML(
          "No problem! We'll call you back in 3 business days. Thank you!"
        );
        res.type("text/xml");
        res.send(twiml);
        return;
      }

      if (normalizedDigit === "9") {
        console.log("[Device Recovery] Option 9 - Do not call selected");
        
        if (callLog) {
          await storage.updateCallLog(callLog.id, {
            ivrPath: (callLog.ivrPath || "") + " > Option 9 (Do Not Call)",
            outcome: "do_not_call",
            endedAt: new Date()
          });

          await storage.addToDnc(callLog.phoneNumber, "opted-out-device-recovery");
          console.log(`[DNC] Added ${callLog.phoneNumber} to permanent DNC list`);

          if (callLog.contactId) {
            await storage.updateContact(callLog.contactId, {
              doNotCall: true
            });
          }
        }

        const twiml = generateTwiML(
          "We understand. You've been removed from our calling list. Goodbye."
        );
        res.type("text/xml");
        res.send(twiml);
        return;
      }

      const gatherUrl = `${baseUrl}/api/twilio/device-recovery/gather-initial`;
      const message = "Sorry, I didn't understand that. Please press 1 to email the return label, 2 if you've already shipped, 3 to be called back later, or 9 to stop receiving calls.";
      
      const twiml = generateTwiML(message, gatherUrl);
      res.type("text/xml");
      res.send(twiml);

    } catch (error) {
      console.error("[Device Recovery] Error in gather-initial:", error);
      const twiml = generateTwiML("We're sorry, an error occurred. Please try again later. Goodbye.");
      res.type("text/xml");
      res.send(twiml);
    }
  });

  app.post("/api/twilio/device-recovery/email-confirm", async (req, res) => {
    try {
      console.log("[Device Recovery] POST request received to email-confirm");
      
      const digit = req.body.Digits || req.body.SpeechResult;
      const callSid = req.body.CallSid;
      const emailOnFile = req.query.email as string;
      const baseUrl = getBaseUrl(req);

      const speechToDigit: Record<string, string> = {
        "one": "1", "two": "2", "1": "1", "2": "2"
      };
      const normalizedDigit = speechToDigit[digit?.toLowerCase()] || digit;

      if (normalizedDigit === "1") {
        console.log(`[Device Recovery] Email confirmed: ${emailOnFile}`);
        
        const callLogs = await storage.getCallLogs();
        const callLog = callLogs.find(log => log.callSid === callSid);
        
        if (callLog) {
          const contact = callLog.contactId ? await storage.getContact(callLog.contactId) : undefined;
          const rslUrl = contact?.rslUrl || "https://example.com/rsl-placeholder";
          
          const { subject, html } = generateRSLEmail(contact?.name || "", rslUrl);
          const emailSent = await sendEmail(emailOnFile, subject, html);

          await storage.updateCallLog(callLog.id, {
            ivrPath: (callLog.ivrPath || "") + " > Email Confirmed",
            outcome: "rsl_emailed",
            emailSent,
            emailDeliveryStatus: emailSent ? "sent" : "failed",
            emailSentAt: new Date(),
            endedAt: new Date()
          });

          const message = emailSent
            ? `Great! We've sent the return shipping label to ${emailOnFile}. Please check your inbox and print the label. Thank you!`
            : "We're sorry, there was an error sending the email. Please contact our support team for assistance.";
          
          const twiml = generateTwiML(message);
          res.type("text/xml");
          res.send(twiml);
        }
        return;
      }

      if (normalizedDigit === "2") {
        console.log("[Device Recovery] Transferring to support team");
        
        const callLogs = await storage.getCallLogs();
        const callLog = callLogs.find(log => log.callSid === callSid);
        
        if (callLog) {
          await storage.updateCallLog(callLog.id, {
            ivrPath: (callLog.ivrPath || "") + " > Transfer to Support",
            outcome: "transferred_to_support",
            endedAt: new Date()
          });
        }

        const VoiceResponse = twilio.twiml.VoiceResponse;
        const twiml = new VoiceResponse();
        
        twiml.say("I'm transferring you to an agent, please hold. This may take 1 to 2 minutes. I've already provided your details to our support agent so they can help you update your email address directly.");
        
        const dial = twiml.dial({
          action: `${baseUrl}/api/twilio/device-recovery/transfer-complete`,
          timeout: 120
        });
        
        dial.number({
          url: `${baseUrl}/api/twilio/device-recovery/agent-whisper`
        }, "+14086750586");
        
        res.type("text/xml");
        res.send(twiml.toString());
        return;
      }

      const confirmUrl = `${baseUrl}/api/twilio/device-recovery/email-confirm?email=${encodeURIComponent(emailOnFile)}`;
      const message = "Sorry, I didn't understand. Press 1 to confirm the email address, or press 2 to speak with our support team.";
      
      const twiml = generateTwiML(message, confirmUrl);
      res.type("text/xml");
      res.send(twiml);

    } catch (error) {
      console.error("[Device Recovery] Error in email-confirm:", error);
      const twiml = generateTwiML("We're sorry, an error occurred. Goodbye.");
      res.type("text/xml");
      res.send(twiml);
    }
  });

  app.post("/api/twilio/device-recovery/agent-whisper", async (req, res) => {
    try {
      console.log("[Device Recovery] POST request received to agent-whisper");
      
      const VoiceResponse = twilio.twiml.VoiceResponse;
      const twiml = new VoiceResponse();
      
      twiml.pause({ length: 7 });
      twiml.say("Customer on the line wants to update their email address to receive the return shipping label.");
      
      res.type("text/xml");
      res.send(twiml.toString());
    } catch (error) {
      console.error("[Device Recovery] Error in agent-whisper:", error);
      res.type("text/xml");
      res.send("<Response></Response>");
    }
  });

  app.post("/api/twilio/device-recovery/transfer-complete", async (req, res) => {
    try {
      console.log("[Device Recovery] POST request received to transfer-complete");
      console.log("[Device Recovery] Dial status:", req.body.DialCallStatus);
      
      const dialStatus = req.body.DialCallStatus;
      const VoiceResponse = twilio.twiml.VoiceResponse;
      const twiml = new VoiceResponse();
      
      if (dialStatus === "completed") {
        twiml.say("Thank you for calling. Goodbye.");
      } else if (dialStatus === "busy" || dialStatus === "no-answer") {
        twiml.say("We're sorry, our support team is currently unavailable. Please try again later or call us directly. Goodbye.");
      } else {
        twiml.say("We're sorry, we couldn't connect you to our support team. Please call us directly. Goodbye.");
      }
      
      res.type("text/xml");
      res.send(twiml.toString());
    } catch (error) {
      console.error("[Device Recovery] Error in transfer-complete:", error);
      const twiml = generateTwiML("Thank you for calling. Goodbye.");
      res.type("text/xml");
      res.send(twiml);
    }
  });

  app.post("/api/twilio/device-recovery/email-entry", async (req, res) => {
    try {
      console.log("[Device Recovery] POST request received to email-entry");
      
      const speechResult = req.body.SpeechResult;
      const callSid = req.body.CallSid;
      const baseUrl = getBaseUrl(req);

      console.log(`[Device Recovery] Email spoken: ${speechResult}`);

      if (speechResult) {
        const email = speechResult.toLowerCase().replace(/\s+/g, "");
        
        const confirmUrl = `${baseUrl}/api/twilio/device-recovery/email-send?email=${encodeURIComponent(email)}`;
        const message = `You said ${email}. Say or press star to confirm, or say or press 9 to re-enter.`;
        
        const twiml = generateTwiML(message, confirmUrl);
        res.type("text/xml");
        res.send(twiml);
        return;
      }

      const gatherUrl = `${baseUrl}/api/twilio/device-recovery/email-entry`;
      const message = "Sorry, I didn't catch that. Please say your email address clearly, then press pound.";
      
      const twiml = generateTwiML(message, gatherUrl);
      res.type("text/xml");
      res.send(twiml);

    } catch (error) {
      console.error("[Device Recovery] Error in email-entry:", error);
      const twiml = generateTwiML("We're sorry, an error occurred. Goodbye.");
      res.type("text/xml");
      res.send(twiml);
    }
  });

  app.post("/api/twilio/device-recovery/email-send", async (req, res) => {
    try {
      console.log("[Device Recovery] POST request received to email-send");
      
      const digit = req.body.Digits || req.body.SpeechResult;
      const callSid = req.body.CallSid;
      const emailAddress = req.query.email as string;
      const baseUrl = getBaseUrl(req);

      const speechToDigit: Record<string, string> = {
        "star": "*", "*": "*", "nine": "9", "9": "9"
      };
      const normalizedDigit = speechToDigit[digit?.toLowerCase()] || digit;

      if (normalizedDigit === "*") {
        console.log(`[Device Recovery] Sending email to: ${emailAddress}`);
        
        const callLogs = await storage.getCallLogs();
        const callLog = callLogs.find(log => log.callSid === callSid);
        
        if (callLog) {
          const contact = callLog.contactId ? await storage.getContact(callLog.contactId) : undefined;
          const rslUrl = contact?.rslUrl || "https://example.com/rsl-placeholder";
          
          const { subject, html } = generateRSLEmail(contact?.name || "", rslUrl);
          const emailSent = await sendEmail(emailAddress, subject, html);

          await storage.updateCallLog(callLog.id, {
            ivrPath: (callLog.ivrPath || "") + " > Email Sent",
            outcome: "rsl_emailed",
            emailSent,
            emailDeliveryStatus: emailSent ? "sent" : "failed",
            emailSentAt: new Date(),
            endedAt: new Date()
          });

          const message = emailSent
            ? `Perfect! We've sent the return shipping label to ${emailAddress}. Please check your inbox. Thank you!`
            : "We're sorry, there was an error sending the email. Please contact our support team.";
          
          const twiml = generateTwiML(message);
          res.type("text/xml");
          res.send(twiml);
        }
        return;
      }

      if (normalizedDigit === "9") {
        console.log("[Device Recovery] Customer wants to re-enter email");
        
        const gatherUrl = `${baseUrl}/api/twilio/device-recovery/email-entry`;
        const message = "No problem. Please say your email address clearly, then press pound.";
        
        const twiml = generateTwiML(message, gatherUrl);
        res.type("text/xml");
        res.send(twiml);
        return;
      }

      const confirmUrl = `${baseUrl}/api/twilio/device-recovery/email-send?email=${encodeURIComponent(emailAddress)}`;
      const message = "Sorry, I didn't understand. Say or press star to confirm, or say or press 9 to re-enter your email.";
      
      const twiml = generateTwiML(message, confirmUrl);
      res.type("text/xml");
      res.send(twiml);

    } catch (error) {
      console.error("[Device Recovery] Error in email-send:", error);
      const twiml = generateTwiML("We're sorry, an error occurred. Goodbye.");
      res.type("text/xml");
      res.send(twiml);
    }
  });

  // Sales Campaign IVR Handler
  app.post("/api/twilio/sales/gather-initial", async (req, res) => {
    try {
      console.log("[Sales] POST request received to gather-initial");
      console.log("[Sales] Request body:", JSON.stringify(req.body, null, 2));

      const digitInput = req.body.Digits;
      const speechResult = req.body.SpeechResult;
      const callSid = req.body.CallSid;

      console.log(`[Sales] Received - Digits: ${digitInput}, Speech: ${speechResult}`);

      // Map speech to digit
      let digit = digitInput;
      if (speechResult) {
        const speech = speechResult.toLowerCase().replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "").trim();
        if (speech.includes("one") || speech.includes("1")) digit = "1";
        else if (speech.includes("two") || speech.includes("2")) digit = "2";
        else if (speech.includes("three") || speech.includes("3")) digit = "3";
      }

      console.log(`[Sales] Interpreted selection: ${digit}`);

      const callLogs = await storage.getCallLogs();
      const callLog = callLogs.find(log => log.callSid === callSid);
      
      // Get customer's phone number from call log or fallback to From field
      const phoneNumber = callLog?.phoneNumber ?? req.body.From;
      console.log(`[Sales] Customer phone number: ${phoneNumber}`);

      // Option 1: Book a demo
      if (digit === "1") {
        console.log("[Sales] Option 1 - Book demo selected");
        
        const demoBookingLink = "https://outlook.office.com/book/AzugaTraining1@SalesBridge.onmicrosoft.com/?ismsaljsauthenabled";
        const smsMessage = `Thank you for your interest in Azuga! Here's your link to schedule a live demo with our team: ${demoBookingLink}`;
        
        let smsSent = false;
        try {
          smsSent = await sendSMS(phoneNumber, smsMessage);
          console.log(`[Sales] SMS send result: ${smsSent ? 'SUCCESS' : 'FAILED'}`);
        } catch (error) {
          console.error("[Sales] Failed to send SMS:", error);
        }

        if (callLog) {
          await storage.updateCallLog(callLog.id, {
            ivrPath: (callLog.ivrPath || "") + " > Option 1 (Book Demo)",
            outcome: smsSent ? "accepted" : "accepted-sms-failed",
            endedAt: new Date()
          });
        }

        const message = smsSent
          ? "Perfect! We've sent you a text message with a link to book your demo. Our team looks forward to showing you Azuga's capabilities. Thank you!"
          : "Thank you for your interest! We'll have our team reach out to you shortly to schedule your demo. Have a great day!";
        
        const twiml = generateTwiML(message);
        res.type("text/xml");
        res.send(twiml);
        return;
      }

      // Option 2: Request trial device
      if (digit === "2") {
        console.log("[Sales] Option 2 - Trial device selected");
        
        const trialSignupLink = "https://www.azuga.com/free-trial";
        const smsMessage = `Great choice! Here's your link to sign up for a free Azuga trial device: ${trialSignupLink}. Fill out the form and we'll ship it right away!`;
        
        let smsSent = false;
        try {
          smsSent = await sendSMS(phoneNumber, smsMessage);
          console.log(`[Sales] SMS send result: ${smsSent ? 'SUCCESS' : 'FAILED'}`);
        } catch (error) {
          console.error("[Sales] Failed to send SMS:", error);
        }

        if (callLog) {
          await storage.updateCallLog(callLog.id, {
            ivrPath: (callLog.ivrPath || "") + " > Option 2 (Trial Device)",
            outcome: smsSent ? "accepted" : "accepted-sms-failed",
            endedAt: new Date()
          });
        }

        const message = smsSent
          ? "Excellent! We've texted you a link to request your free trial device. Complete the form and we'll ship it to you. Thank you!"
          : "Thank you for your interest! We'll have our team contact you about setting up your free trial. Have a great day!";
        
        const twiml = generateTwiML(message);
        res.type("text/xml");
        res.send(twiml);
        return;
      }

      // Option 3: Do not call
      if (digit === "3") {
        console.log("[Sales] Option 3 - Do not call selected");
        
        if (callLog) {
          await storage.addToDnc(callLog.phoneNumber, "opted-out-sales");
          console.log(`[DNC] Added ${callLog.phoneNumber} to permanent DNC list`);
          
          const contact = callLog.contactId ? await storage.getContact(callLog.contactId) : undefined;
          if (contact) {
            await storage.updateContact(contact.id, { doNotCall: true });
          }

          await storage.updateCallLog(callLog.id, {
            ivrPath: (callLog.ivrPath || "") + " > Option 3 (DNC)",
            outcome: "do-not-call",
            endedAt: new Date()
          });
        }

        const message = "Understood. We've removed you from our calling list. Thank you for your time.";
        const twiml = generateTwiML(message);
        res.type("text/xml");
        res.send(twiml);
        return;
      }

      // Invalid input
      console.log("[Sales] Invalid input received");
      const baseUrl = getBaseUrl(req);
      const gatherUrl = `${baseUrl}/api/twilio/sales/gather-initial`;
      
      const message = "Sorry, I didn't catch that. Say or press 1 to book a demo, 2 for a trial device, or 3 if you prefer not to be called again.";
      const twiml = generateTwiML(message, gatherUrl);
      res.type("text/xml");
      res.send(twiml);

    } catch (error) {
      console.error("[Sales] Error in gather-initial:", error);
      const twiml = generateTwiML("We're sorry, an error occurred. Goodbye.");
      res.type("text/xml");
      res.send(twiml);
    }
  });

  // PHLY Campaign IVR Gather Endpoint
  app.post("/api/twilio/phly/gather-initial", async (req, res) => {
    try {
      console.log("[PHLY] POST request received to gather-initial");
      console.log("[PHLY] Request body:", JSON.stringify(req.body, null, 2));

      const digitInput = req.body.Digits;
      const speechResult = req.body.SpeechResult;
      const callSid = req.body.CallSid;

      console.log(`[PHLY] Received - Digits: ${digitInput}, Speech: ${speechResult}`);

      let digit = digitInput;
      if (speechResult) {
        const speech = speechResult.toLowerCase().replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "").trim();
        if (speech.includes("one") || speech.includes("1")) digit = "1";
        else if (speech.includes("two") || speech.includes("2")) digit = "2";
        else if (speech.includes("three") || speech.includes("3")) digit = "3";
        else if (speech.includes("nine") || speech.includes("9")) digit = "9";
      }

      console.log(`[PHLY] Interpreted selection: ${digit}`);

      const callLogs = await storage.getCallLogs();
      const callLog = callLogs.find(log => log.callSid === callSid);
      const phoneNumber = callLog?.phoneNumber ?? req.body.From;

      // Option 9: Repeat options
      if (digit === "9") {
        console.log("[PHLY] Option 9 - Repeat options selected");
        const baseUrl = getBaseUrl(req);
        const gatherUrl = `${baseUrl}/api/twilio/phly/gather-initial`;

        const message = "Press 1 if Return shipping label required to return devices. Press 2 if you would like to keep the device for another vehicle. Press 3 for troubleshooting support or to speak with a representative. To repeat these options, press 9.";
        const twiml = generateTwiML(message, gatherUrl);
        res.type("text/xml");
        res.send(twiml);
        return;
      }

      // Option 1: Return device
      if (digit === "1") {
        console.log("[PHLY] Option 1 - Return device / RSL selected");

        if (callLog) {
          await storage.updateCallLog(callLog.id, {
            ivrPath: (callLog.ivrPath || "") + " > Option 1 (Return Device/RSL)",
            outcome: "rsl-requested",
            endedAt: new Date()
          });
        }

        const message = "Thank you! A representative will send you the return shipping label shortly via email. You'll receive instructions on how to ship the device back to us at no cost. Have a great day!";
        const twiml = generateTwiML(message);
        res.type("text/xml");
        res.send(twiml);
        return;
      }

      // Option 2: Keep device for another vehicle
      if (digit === "2") {
        console.log("[PHLY] Option 2 - Keep device for future vehicle selected");

        if (callLog) {
          await storage.updateCallLog(callLog.id, {
            ivrPath: (callLog.ivrPath || "") + " > Option 2 (Keep for Future Vehicle)",
            outcome: "keep-for-future-vehicle",
            endedAt: new Date()
          });
        }

        const message = "Thank you for letting us know! We've noted that you'd like to keep the device for another vehicle. If you need any help in the future, please don't hesitate to reach out. Have a great day!";
        const twiml = generateTwiML(message);
        res.type("text/xml");
        res.send(twiml);
        return;
      }

      // Option 3: Troubleshoot / speak with representative - Transfer to PHLY support line
      if (digit === "3") {
        console.log("[PHLY] Option 3 - Troubleshoot/representative selected, transferring to support");

        if (callLog) {
          await storage.updateCallLog(callLog.id, {
            ivrPath: (callLog.ivrPath || "") + " > Option 3 (Troubleshoot/Transfer)",
            outcome: "transferred-to-support",
            endedAt: new Date()
          });
        }

        // Transfer to PHLY support line - no recording on transferred calls
        const phlySupportNumber = process.env.PHLY_SUPPORT_NUMBER || "+18005551234";
        
        const VoiceResponse = twilio.twiml.VoiceResponse;
        const response = new VoiceResponse();
        response.say({ voice: "Polly.Joanna" }, "Please hold while we connect you to a representative.");
        response.dial({
          callerId: twilioPhoneNumber,
          timeout: 30,
          record: "do-not-record"
        }, phlySupportNumber);
        response.say({ voice: "Polly.Joanna" }, "We were unable to connect you. Please try again later. Goodbye.");
        
        console.log(`[PHLY] Transferring call to support: ${phlySupportNumber}`);
        res.type("text/xml");
        res.send(response.toString());
        return;
      }

      // Invalid input - retry
      console.log("[PHLY] Invalid input received");
      const baseUrl = getBaseUrl(req);
      const gatherUrl = `${baseUrl}/api/twilio/phly/gather-initial`;

      const message = "Sorry, I didn't catch that. Press 1 if Return shipping label required to return devices. Press 2 if you would like to keep the device for another vehicle. Press 3 for troubleshooting support or to speak with a representative. To repeat these options, press 9.";
      const twiml = generateTwiML(message, gatherUrl);
      res.type("text/xml");
      res.send(twiml);

    } catch (error) {
      console.error("[PHLY] Error in gather-initial:", error);
      const twiml = generateTwiML("We're sorry, an error occurred. Goodbye.");
      res.type("text/xml");
      res.send(twiml);
    }
  });

  // Serve demo RSL PDF
  app.get("/api/demo-rsl.pdf", (req, res) => {
    const pdfPath = path.resolve(import.meta.dirname, "..", "attached_assets", "01352191_1762571074479.pdf");
    res.sendFile(pdfPath);
  });

  // API endpoint to manually trigger callback check
  app.post("/api/callbacks/process", async (req, res) => {
    try {
      const result = await processScheduledCallbacks();
      res.json(result);
    } catch (error) {
      console.error("[Callback] Error processing callbacks:", error);
      res.status(500).json({ error: "Failed to process callbacks" });
    }
  });

  // Get pending callbacks
  app.get("/api/callbacks/pending", async (req, res) => {
    try {
      const contacts = await storage.getContacts();
      const now = new Date();
      const pendingCallbacks = contacts.filter(c => 
        c.callbackScheduledFor && new Date(c.callbackScheduledFor) <= now && !c.doNotCall
      );
      const upcomingCallbacks = contacts.filter(c => 
        c.callbackScheduledFor && new Date(c.callbackScheduledFor) > now && !c.doNotCall
      );
      res.json({
        pending: pendingCallbacks.length,
        upcoming: upcomingCallbacks.length,
        pendingContacts: pendingCallbacks.map(c => ({
          id: c.id,
          phoneNumber: c.phoneNumber,
          timezone: c.timezone,
          callbackScheduledFor: c.callbackScheduledFor
        })),
        upcomingContacts: upcomingCallbacks.map(c => ({
          id: c.id,
          phoneNumber: c.phoneNumber,
          timezone: c.timezone,
          callbackScheduledFor: c.callbackScheduledFor
        }))
      });
    } catch (error) {
      console.error("[Callback] Error getting pending callbacks:", error);
      res.status(500).json({ error: "Failed to get pending callbacks" });
    }
  });

  // Background job: Process scheduled callbacks every 5 minutes
  async function processScheduledCallbacks() {
    console.log("[Callback Scheduler] Checking for due callbacks...");
    
    const callLogs = await storage.getCallLogs();
    const now = new Date();
    
    // Find call logs pending callback:
    // - outcome is "callback-scheduled" and not completed
    // - either no scheduled date (treat as past-due) OR scheduled date is in the past
    const dueCallbacks = callLogs.filter(log => 
      !log.callbackCompleted &&
      log.outcome === "callback-scheduled" &&
      (!log.callbackScheduledFor || new Date(log.callbackScheduledFor) <= now)
    );
    
    if (dueCallbacks.length === 0) {
      console.log("[Callback Scheduler] No due callbacks found");
      return { processed: 0, success: 0, failed: 0 };
    }
    
    console.log(`[Callback Scheduler] Found ${dueCallbacks.length} due callbacks`);
    
    let successCount = 0;
    let failedCount = 0;
    
    // Track processed phone numbers to avoid duplicate calls
    const processedPhones = new Set<string>();
    
    for (const callLog of dueCallbacks) {
      try {
        // Skip if we already processed this phone number in this batch
        if (processedPhones.has(callLog.phoneNumber)) {
          console.log(`[Callback Scheduler] Skipping duplicate callback for ${callLog.phoneNumber}`);
          // Mark as completed to prevent future retries
          await storage.updateCallLog(callLog.id, { callbackCompleted: true });
          continue;
        }
        
        // Check if contact is on DNC list
        const contacts = await storage.getContacts();
        const contact = contacts.find(c => c.phoneNumber === callLog.phoneNumber);
        if (contact?.doNotCall) {
          console.log(`[Callback Scheduler] Skipping ${callLog.phoneNumber} - on DNC list`);
          await storage.updateCallLog(callLog.id, { callbackCompleted: true });
          continue;
        }
        
        // Find the campaign for this call log
        const campaign = callLog.campaignId ? await storage.getCampaign(callLog.campaignId) : null;
        
        if (!campaign) {
          console.log(`[Callback Scheduler] No campaign found for ${callLog.phoneNumber}, skipping`);
          await storage.updateCallLog(callLog.id, { callbackCompleted: true });
          continue;
        }
        
        console.log(`[Callback Scheduler] Initiating callback to ${callLog.phoneNumber}`);
        
        // Build the callback URL
        const protocol = "https";
        const host = process.env.REPLIT_DEV_DOMAIN || "localhost:5000";
        const callbackUrl = `${protocol}://${host}/api/twilio/voice`;
        
        // Make the call
        const callSid = await makeCall(callLog.phoneNumber, callbackUrl);
        
        if (callSid) {
          // Create new call log for the callback
          await storage.createCallLog({
            campaignId: campaign.id,
            contactId: callLog.contactId,
            phoneNumber: callLog.phoneNumber,
            status: "initiated",
            callSid,
            ivrPath: "callback-call-placed"
          });
          
          // Mark original callback as completed
          await storage.updateCallLog(callLog.id, { 
            callbackCompleted: true,
            callbackCallLogId: callSid 
          });
          
          // Clear callback from contact if exists
          if (contact) {
            await storage.updateContact(contact.id, { callbackScheduledFor: null });
          }
          
          processedPhones.add(callLog.phoneNumber);
          console.log(`[Callback Scheduler] Successfully initiated callback to ${callLog.phoneNumber}`);
          successCount++;
        } else {
          failedCount++;
          console.log(`[Callback Scheduler] Failed to initiate callback to ${callLog.phoneNumber}`);
        }
        
        // Add delay between calls (1 second for Twilio CPS limit)
        await new Promise(resolve => setTimeout(resolve, 1000));
        
      } catch (error) {
        console.error(`[Callback Scheduler] Error processing callback for ${callLog.phoneNumber}:`, error);
        failedCount++;
      }
    }
    
    console.log(`[Callback Scheduler] Completed: ${successCount} successful, ${failedCount} failed`);
    return { processed: dueCallbacks.length, success: successCount, failed: failedCount };
  }
  
  // Manual endpoint to dial selected (or all pending) callbacks immediately
  // Body: { ids?: string[] }  — if ids provided, dial those specific log IDs; else dial all pending
  app.post("/api/callbacks/dial-now", async (req, res) => {
    try {
      const { ids } = req.body as { ids?: string[] };
      console.log(`[Callback Manual] dial-now triggered, ids: ${ids ? ids.join(",") : "all-pending"}`);

      const allLogs = await storage.getCallLogs();
      let targets: typeof allLogs;

      if (ids && ids.length > 0) {
        // Dial specific selected records by ID
        targets = allLogs.filter(log => ids.includes(log.id));
      } else {
        // Dial all pending (not completed) callbacks
        targets = allLogs.filter(log =>
          !log.callbackCompleted &&
          log.outcome === "callback-scheduled"
        );
      }

      if (targets.length === 0) {
        return res.json({ processed: 0, success: 0, failed: 0, message: "No callbacks found to dial" });
      }

      console.log(`[Callback Manual] Dialing ${targets.length} callbacks`);
      let successCount = 0;
      let failedCount = 0;
      const processedPhones = new Set<string>();
      const contacts = await storage.getContacts();

      for (const callLog of targets) {
        try {
          if (processedPhones.has(callLog.phoneNumber)) {
            successCount++; // already queued this batch
            continue;
          }
          const contact = contacts.find(c => c.phoneNumber === callLog.phoneNumber);
          if (contact?.doNotCall) {
            console.log(`[Callback Manual] Skipping ${callLog.phoneNumber} — on DNC`);
            failedCount++;
            continue;
          }
          const campaign = callLog.campaignId ? await storage.getCampaign(callLog.campaignId) : null;
          if (!campaign) {
            console.log(`[Callback Manual] No campaign for ${callLog.phoneNumber}, skipping`);
            failedCount++;
            continue;
          }
          const protocol = "https";
          const host = process.env.REPLIT_DEV_DOMAIN || "localhost:5000";
          const callbackUrl = `${protocol}://${host}/api/twilio/voice`;
          const callSid = await makeCall(callLog.phoneNumber, callbackUrl);
          if (callSid) {
            await storage.createCallLog({
              campaignId: campaign.id,
              contactId: callLog.contactId,
              phoneNumber: callLog.phoneNumber,
              status: "initiated",
              callSid,
              ivrPath: "callback-call-placed"
            });
            await storage.updateCallLog(callLog.id, {
              callbackCompleted: true,
              callbackCallLogId: callSid
            });
            if (contact) {
              await storage.updateContact(contact.id, { callbackScheduledFor: null });
            }
            processedPhones.add(callLog.phoneNumber);
            successCount++;
          } else {
            failedCount++;
          }
          await new Promise(resolve => setTimeout(resolve, 1000));
        } catch (err) {
          console.error(`[Callback Manual] Error for ${callLog.phoneNumber}:`, err);
          failedCount++;
        }
      }

      console.log(`[Callback Manual] Done: ${successCount} dialed, ${failedCount} failed`);
      res.json({ processed: targets.length, success: successCount, failed: failedCount });
    } catch (error) {
      console.error("[Callback Manual] Error:", error);
      res.status(500).json({ error: "Failed to process callbacks" });
    }
  });

  // Start the callback scheduler - runs every 5 minutes
  const CALLBACK_CHECK_INTERVAL = 5 * 60 * 1000; // 5 minutes
  setInterval(async () => {
    try {
      await processScheduledCallbacks();
    } catch (error) {
      console.error("[Callback Scheduler] Error in scheduled check:", error);
    }
  }, CALLBACK_CHECK_INTERVAL);
  
  // Run initial check after 30 seconds (allow server to fully start)
  // Also backfill any old callback records that are missing a scheduled date
  setTimeout(async () => {
    try {
      const allLogs = await storage.getCallLogs();
      const missing = allLogs.filter(log =>
        log.outcome === "callback-scheduled" &&
        !log.callbackCompleted &&
        !log.callbackScheduledFor
      );
      if (missing.length > 0) {
        console.log(`[Callback Scheduler] Backfilling ${missing.length} callbacks missing a scheduled date → setting to now`);
        const pastDate = new Date(Date.now() - 1000); // 1 second in the past so they're immediately due
        await Promise.all(missing.map(log =>
          storage.updateCallLog(log.id, { callbackScheduledFor: pastDate })
        ));
        console.log(`[Callback Scheduler] Backfill complete`);
      }
    } catch (err) {
      console.error("[Callback Scheduler] Backfill error:", err);
    }

    console.log("[Callback Scheduler] Running initial callback check...");
    try {
      await processScheduledCallbacks();
    } catch (error) {
      console.error("[Callback Scheduler] Error in initial check:", error);
    }
  }, 30000);

  // ============================================
  // TRAINING BOOKING INTEGRATION
  // ============================================

  // Webhook secret for secure communication with the scheduler
  const SCHEDULER_WEBHOOK_SECRET = process.env.SCHEDULER_WEBHOOK_SECRET || "default-webhook-secret-change-me";
  const SCHEDULER_BOOKING_URL = process.env.SCHEDULER_BOOKING_URL || "https://event-scheduler-1--naveenc1990.replit.app";

  // Validate webhook signature from scheduler
  function validateWebhookSignature(payload: string, signature: string): boolean {
    if (!signature) return false;
    const expectedSignature = crypto
      .createHmac("sha256", SCHEDULER_WEBHOOK_SECRET)
      .update(payload)
      .digest("hex");
    return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature));
  }

  // Booking webhook schema
  const trainingBookingWebhookSchema = z.object({
    eventType: z.enum(["booking.created", "booking.updated", "booking.cancelled"]),
    bookingId: z.string(),
    customer: z.object({
      name: z.string(),
      email: z.string().email(),
      phone: z.string(),
      company: z.string().optional(),
    }),
    sessionType: z.string().optional(),
    startAt: z.string(),
    endAt: z.string().optional(),
    timezone: z.string().optional(),
  });

  // Receive booking notifications from the event scheduler
  app.post("/api/training-bookings/webhook", async (req, res) => {
    try {
      console.log("[Training Webhook] Received booking notification");
      
      // Security: Validate HMAC signature from scheduler (accept both header names)
      const signature = (req.headers["x-webhook-signature"] || req.headers["x-signature"]) as string;
      const payload = JSON.stringify(req.body);
      
      if (!signature) {
        console.log("[Training Webhook] Missing signature header");
        return res.status(401).json({ error: "Unauthorized - missing signature" });
      }
      
      if (!validateWebhookSignature(payload, signature)) {
        console.log("[Training Webhook] Invalid signature");
        return res.status(401).json({ error: "Unauthorized - invalid signature" });
      }

      // Parse and validate the request body
      const data = trainingBookingWebhookSchema.parse(req.body);
      console.log(`[Training Webhook] Event: ${data.eventType}, Booking: ${data.bookingId}, Phone: ${data.customer.phone}`);

      const normalizedPhone = normalizePhoneNumber(data.customer.phone);

      if (data.eventType === "booking.created" || data.eventType === "booking.updated") {
        // Check if booking already exists
        const existingBooking = await storage.getTrainingBookingByBookingId(data.bookingId);

        if (existingBooking) {
          // Update existing booking
          await storage.updateTrainingBooking(existingBooking.id, {
            customerName: data.customer.name,
            customerEmail: data.customer.email,
            company: data.customer.company || null,
            sessionType: data.sessionType || "1-to-1",
            startAt: new Date(data.startAt),
            endAt: data.endAt ? new Date(data.endAt) : null,
            timezone: data.timezone || "EST",
            status: "booked",
          });
          console.log(`[Training Webhook] Updated booking ${data.bookingId}`);
        } else {
          // Try to link to existing contact
          const contacts = await storage.getContacts();
          const matchingContact = contacts.find(c => normalizePhoneNumber(c.phoneNumber) === normalizedPhone);

          // Create new booking
          await storage.createTrainingBooking({
            bookingId: data.bookingId,
            contactId: matchingContact?.id || null,
            phoneNumber: data.customer.phone,
            customerName: data.customer.name,
            customerEmail: data.customer.email,
            company: data.customer.company || null,
            sessionType: data.sessionType || "1-to-1",
            startAt: new Date(data.startAt),
            endAt: data.endAt ? new Date(data.endAt) : null,
            timezone: data.timezone || "EST",
            status: "booked",
          });
          console.log(`[Training Webhook] Created new booking ${data.bookingId} for ${normalizedPhone}`);
        }
      } else if (data.eventType === "booking.cancelled") {
        const existingBooking = await storage.getTrainingBookingByBookingId(data.bookingId);
        if (existingBooking) {
          await storage.cancelTrainingBooking(existingBooking.id);
          console.log(`[Training Webhook] Cancelled booking ${data.bookingId}`);
        }
      }

      res.status(202).json({ success: true, message: "Webhook received" });
    } catch (error: any) {
      console.error("[Training Webhook] Error processing webhook:", error);
      if (error.name === "ZodError") {
        return res.status(400).json({ error: "Invalid payload format", details: error.errors });
      }
      res.status(500).json({ error: "Failed to process webhook" });
    }
  });

  // Get all training bookings
  app.get("/api/training-bookings", async (req, res) => {
    try {
      const bookings = await storage.getTrainingBookings();
      res.json(bookings);
    } catch (error) {
      console.error("[Training Bookings] Error fetching bookings:", error);
      res.status(500).json({ error: "Failed to fetch bookings" });
    }
  });

  // Get bookings needing reminders
  app.get("/api/training-bookings/pending-reminders", async (req, res) => {
    try {
      const reminders24h = await storage.getBookingsNeedingReminder24h();
      const reminders1h = await storage.getBookingsNeedingReminder1h();
      res.json({
        pending24h: reminders24h.length,
        pending1h: reminders1h.length,
        bookings24h: reminders24h,
        bookings1h: reminders1h,
      });
    } catch (error) {
      console.error("[Training Bookings] Error fetching pending reminders:", error);
      res.status(500).json({ error: "Failed to fetch pending reminders" });
    }
  });

  // Trigger reminder calls manually (for testing)
  app.post("/api/training-bookings/process-reminders", async (req, res) => {
    try {
      const result = await processTrainingReminders();
      res.json(result);
    } catch (error) {
      console.error("[Training Reminders] Error processing reminders:", error);
      res.status(500).json({ error: "Failed to process reminders" });
    }
  });

  // Test reminder call for a specific booking (bypasses timing checks)
  app.post("/api/training-bookings/:id/test-reminder", async (req, res) => {
    try {
      const { id } = req.params;
      const booking = await storage.getTrainingBooking(id);
      
      if (!booking) {
        return res.status(404).json({ error: "Booking not found" });
      }
      
      if (booking.status !== "booked") {
        return res.status(400).json({ error: "Can only test reminders for booked appointments" });
      }

      console.log(`[Test Reminder] Initiating test call to ${booking.phoneNumber} for booking ${id}`);
      
      // Format date and time for speech
      const startDate = new Date(booking.startAt);
      const dateStr = startDate.toLocaleDateString("en-US", { 
        weekday: "long", 
        month: "long", 
        day: "numeric",
        timeZone: "UTC"
      });
      const timeStr = startDate.toLocaleTimeString("en-US", { 
        hour: "numeric", 
        minute: "2-digit", 
        hour12: true,
        timeZone: "UTC"
      });
      
      if (!twilioClient || !twilioPhoneNumber) {
        return res.status(500).json({ error: "Twilio not configured" });
      }

      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
        <Response>
          <Say voice="Polly.Joanna">Hello! This is a reminder from Azuga about your training session scheduled for ${dateStr} at ${timeStr}. Press 1 to confirm your attendance, or press 2 if you need to reschedule.</Say>
          <Gather numDigits="1" action="${process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : ""}/api/twilio/training-reminder?bookingId=${booking.id}" method="POST" timeout="10">
            <Say voice="Polly.Joanna">Press 1 to confirm, or press 2 to reschedule.</Say>
          </Gather>
          <Say voice="Polly.Joanna">We didn't receive your response. Goodbye.</Say>
        </Response>`;

      const call = await twilioClient.calls.create({
        to: booking.phoneNumber,
        from: twilioPhoneNumber,
        twiml: twiml,
        statusCallback: `${process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : ""}/api/twilio/status`,
        statusCallbackEvent: ["completed"],
      });

      console.log(`[Test Reminder] Call initiated: ${call.sid}`);
      
      res.json({ 
        success: true, 
        message: `Test reminder call initiated to ${booking.phoneNumber}`,
        callSid: call.sid 
      });
    } catch (error) {
      console.error("[Test Reminder] Error:", error);
      res.status(500).json({ error: "Failed to initiate test reminder call" });
    }
  });

  // IVR handler for training reminder calls
  app.post("/api/twilio/training-reminder", async (req, res) => {
    const { CallSid, From, To, Digits } = req.body;
    const bookingId = req.query.bookingId as string;
    const reminderType = req.query.type as string; // "24h" or "1h"

    console.log(`[Training Reminder] Call ${CallSid}, Booking: ${bookingId}, Type: ${reminderType}, Digits: ${Digits}`);

    const booking = bookingId ? await storage.getTrainingBookingByBookingId(bookingId) : null;
    
    if (!booking) {
      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
        <Response>
          <Say voice="alice">Sorry, we could not find your booking. Goodbye.</Say>
          <Hangup/>
        </Response>`;
      res.type("text/xml").send(twiml);
      return;
    }

    // Format date and time for speech
    const startDate = new Date(booking.startAt);
    const dateStr = startDate.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    const timeStr = startDate.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });

    if (!Digits) {
      // Initial prompt
      const timeMessage = reminderType === "24h" 
        ? `tomorrow, ${dateStr}, at ${timeStr}`
        : `in about one hour, at ${timeStr}`;

      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
        <Response>
          <Gather input="dtmf" numDigits="1" timeout="10" action="/api/twilio/training-reminder?bookingId=${bookingId}&amp;type=${reminderType}">
            <Say voice="alice">Hi, this is a reminder from Azuga. You have training scheduled ${timeMessage}.</Say>
            <Say voice="alice">Press 1 to confirm you will attend. Press 2 if you need to reschedule.</Say>
          </Gather>
          <Say voice="alice">We didn't receive a response. Goodbye.</Say>
          <Hangup/>
        </Response>`;
      res.type("text/xml").send(twiml);
      return;
    }

    if (Digits === "1") {
      // Confirmed attendance - update call log outcome
      const callLog = await storage.getCallLogByCallSid(CallSid);
      if (callLog) {
        await storage.updateCallLog(callLog.id, { outcome: "reminder-confirmed" });
        console.log(`[Training Reminder] Customer confirmed attendance, callLogId: ${callLog.id}`);
      }
      
      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
        <Response>
          <Say voice="alice">Thank you for confirming. We look forward to seeing you at your training session. Goodbye!</Say>
          <Hangup/>
        </Response>`;
      res.type("text/xml").send(twiml);
      return;
    }

    if (Digits === "2") {
      // Needs to reschedule - update call log outcome
      const callLog = await storage.getCallLogByCallSid(CallSid);
      if (callLog) {
        await storage.updateCallLog(callLog.id, { outcome: "reminder-reschedule" });
        console.log(`[Training Reminder] Customer requested reschedule, callLogId: ${callLog.id}`);
      }
      
      await storage.updateTrainingBooking(booking.id, { status: "reschedule_requested" });
      
      const rescheduleLink = `${SCHEDULER_BOOKING_URL}`;
      await sendSMS(
        booking.phoneNumber,
        `Azuga Training: You requested to reschedule. Please book a new time here: ${rescheduleLink}`
      );

      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
        <Response>
          <Say voice="alice">No problem! We've sent you a text message with a link to reschedule your training. Goodbye!</Say>
          <Hangup/>
        </Response>`;
      res.type("text/xml").send(twiml);
      return;
    }

    // Invalid input
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
      <Response>
        <Gather input="dtmf" numDigits="1" timeout="10" action="/api/twilio/training-reminder?bookingId=${bookingId}&amp;type=${reminderType}">
          <Say voice="alice">Sorry, I didn't understand that. Press 1 to confirm, or press 2 to reschedule.</Say>
        </Gather>
        <Say voice="alice">We didn't receive a response. Goodbye.</Say>
        <Hangup/>
      </Response>`;
    res.type("text/xml").send(twiml);
  });

  // Status callback handler for reminder calls (free - no extra Twilio charge)
  app.post("/api/twilio/reminder-status", async (req, res) => {
    const { CallSid, CallStatus, CallDuration } = req.body;
    const callLogId = req.query.callLogId as string;
    const bookingId = req.query.bookingId as string;
    const reminderType = req.query.type as string;

    console.log(`[Reminder Status] CallSid: ${CallSid}, Status: ${CallStatus}, Duration: ${CallDuration}, CallLogId: ${callLogId}`);

    if (callLogId) {
      try {
        let outcome: string | undefined;
        let status: string = CallStatus;

        // Map Twilio status to our status/outcome
        if (CallStatus === "completed") {
          status = "completed";
          // The actual outcome (confirmed/rescheduled) is set in the training-reminder handler
          // If no outcome was set, default to "reminder-completed"
          const existingLog = await storage.getCallLog(callLogId);
          if (!existingLog?.outcome) {
            outcome = "reminder-completed";
          }
        } else if (CallStatus === "busy") {
          status = "completed";
          outcome = "busy";
        } else if (CallStatus === "no-answer") {
          status = "no-answer";
          outcome = "no-answer";
        } else if (CallStatus === "failed") {
          status = "failed";
          outcome = "call-failed";
        } else if (CallStatus === "canceled") {
          status = "failed";
          outcome = "canceled";
        }

        const updateData: any = { status };
        if (outcome) updateData.outcome = outcome;
        if (CallDuration) updateData.duration = parseInt(CallDuration, 10);

        await storage.updateCallLog(callLogId, updateData);
        console.log(`[Reminder Status] Updated call log ${callLogId}: status=${status}, outcome=${outcome || 'unchanged'}`);
      } catch (error) {
        console.error(`[Reminder Status] Error updating call log:`, error);
      }
    }

    res.sendStatus(200);
  });

  // Process training reminders
  async function processTrainingReminders() {
    console.log("[Training Reminders] Checking for due reminders...");
    
    const reminders24h = await storage.getBookingsNeedingReminder24h();
    const reminders1h = await storage.getBookingsNeedingReminder1h();
    
    let success24h = 0, failed24h = 0;
    let success1h = 0, failed1h = 0;

    // Get or create a reminder campaign for tracking
    let reminderCampaign = (await storage.getCampaigns()).find(c => c.name === "Training Reminders");
    if (!reminderCampaign) {
      reminderCampaign = await storage.createCampaign({
        name: "Training Reminders",
        description: "Automated reminder calls for scheduled training sessions",
        type: "training",
        status: "active",
      });
    }

    // Process 24-hour reminders
    for (const booking of reminders24h) {
      try {
        console.log(`[Training Reminders] Sending 24h reminder to ${booking.phoneNumber}`);
        
        const protocol = "https";
        const host = process.env.REPLIT_DEV_DOMAIN || "localhost:5000";
        const callbackUrl = `${protocol}://${host}/api/twilio/training-reminder?bookingId=${booking.bookingId}&type=24h`;
        const statusCallbackUrl = `${protocol}://${host}/api/twilio/reminder-status?bookingId=${booking.bookingId}&type=24h`;
        
        // Create call log entry first
        const callLog = await storage.createCallLog({
          campaignId: reminderCampaign.id,
          phoneNumber: booking.phoneNumber,
          status: "initiated",
        });
        
        const callSid = await makeReminderCall(booking.phoneNumber, callbackUrl, statusCallbackUrl + `&callLogId=${callLog.id}`);
        
        if (callSid) {
          // Update call log with the Twilio CallSid
          await storage.updateCallLog(callLog.id, { callSid });
          
          await storage.updateTrainingBooking(booking.id, {
            reminder24hSentAt: new Date(),
            reminder24hCallLogId: callLog.id,
          });
          success24h++;
          console.log(`[Training Reminders] 24h reminder sent successfully to ${booking.phoneNumber}, callLogId: ${callLog.id}`);
        } else {
          await storage.updateCallLog(callLog.id, { status: "failed", outcome: "call-failed" });
          failed24h++;
          console.log(`[Training Reminders] Failed to send 24h reminder to ${booking.phoneNumber}`);
        }
        
        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 1000));
      } catch (error) {
        console.error(`[Training Reminders] Error sending 24h reminder to ${booking.phoneNumber}:`, error);
        failed24h++;
      }
    }

    // Process 1-hour reminders
    for (const booking of reminders1h) {
      try {
        console.log(`[Training Reminders] Sending 1h reminder to ${booking.phoneNumber}`);
        
        const protocol = "https";
        const host = process.env.REPLIT_DEV_DOMAIN || "localhost:5000";
        const callbackUrl = `${protocol}://${host}/api/twilio/training-reminder?bookingId=${booking.bookingId}&type=1h`;
        const statusCallbackUrl = `${protocol}://${host}/api/twilio/reminder-status?bookingId=${booking.bookingId}&type=1h`;
        
        // Create call log entry first
        const callLog = await storage.createCallLog({
          campaignId: reminderCampaign.id,
          phoneNumber: booking.phoneNumber,
          status: "initiated",
        });
        
        const callSid = await makeReminderCall(booking.phoneNumber, callbackUrl, statusCallbackUrl + `&callLogId=${callLog.id}`);
        
        if (callSid) {
          // Update call log with the Twilio CallSid
          await storage.updateCallLog(callLog.id, { callSid });
          
          await storage.updateTrainingBooking(booking.id, {
            reminder1hSentAt: new Date(),
            reminder1hCallLogId: callLog.id,
          });
          success1h++;
          console.log(`[Training Reminders] 1h reminder sent successfully to ${booking.phoneNumber}, callLogId: ${callLog.id}`);
        } else {
          await storage.updateCallLog(callLog.id, { status: "failed", outcome: "call-failed" });
          failed1h++;
          console.log(`[Training Reminders] Failed to send 1h reminder to ${booking.phoneNumber}`);
        }
        
        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 1000));
      } catch (error) {
        console.error(`[Training Reminders] Error sending 1h reminder to ${booking.phoneNumber}:`, error);
        failed1h++;
      }
    }

    const result = {
      processed24h: reminders24h.length,
      success24h,
      failed24h,
      processed1h: reminders1h.length,
      success1h,
      failed1h,
    };
    
    console.log(`[Training Reminders] Completed:`, result);
    return result;
  }

  // Start the training reminder scheduler - runs every 10 minutes
  const REMINDER_CHECK_INTERVAL = 10 * 60 * 1000; // 10 minutes
  setInterval(async () => {
    try {
      await processTrainingReminders();
    } catch (error) {
      console.error("[Training Reminders] Error in scheduled check:", error);
    }
  }, REMINDER_CHECK_INTERVAL);
  
  // Run initial reminder check after 60 seconds
  setTimeout(async () => {
    console.log("[Training Reminders] Running initial reminder check...");
    try {
      await processTrainingReminders();
    } catch (error) {
      console.error("[Training Reminders] Error in initial check:", error);
    }
  }, 60000);

  const httpServer = createServer(app);

  return httpServer;
}
