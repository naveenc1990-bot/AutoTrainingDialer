import twilio from "twilio";

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const phoneNumber = process.env.TWILIO_PHONE_NUMBER;

if (!accountSid || !authToken || !phoneNumber) {
  console.warn("Twilio credentials not configured. Voice and SMS features will not work.");
}

export const twilioClient = accountSid && authToken ? twilio(accountSid, authToken) : null;
export const twilioPhoneNumber = phoneNumber;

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

export async function makeCall(to: string, callbackUrl: string): Promise<string | null> {
  if (!twilioClient || !twilioPhoneNumber) {
    console.error("Twilio not configured");
    return null;
  }

  try {
    // Normalize phone number before calling
    const normalizedTo = normalizePhoneNumber(to);
    console.log(`[Twilio] Making call to ${to} (normalized: ${normalizedTo})`);
    
    const statusCallbackUrl = callbackUrl.replace("/voice", "/status");
    const recordingStatusCallbackUrl = callbackUrl.replace("/voice", "/recording");
    const amdCallbackUrl = callbackUrl.replace("/voice", "/amd");
    
    const call = await twilioClient.calls.create({
      to: normalizedTo,
      from: twilioPhoneNumber,
      url: callbackUrl,
      statusCallback: statusCallbackUrl,
      statusCallbackEvent: ["initiated", "ringing", "answered", "completed"],
      asyncAmd: "true",
      asyncAmdStatusCallback: amdCallbackUrl,
      asyncAmdStatusCallbackMethod: "POST",
      record: false,
    });
    console.log(`[Twilio] ✅ Call successful for ${normalizedTo} - SID: ${call.sid}`);
    return call.sid;
  } catch (error: any) {
    console.error(`[Twilio] ❌ Call failed for ${normalizePhoneNumber(to)}:`, {
      message: error?.message || "Unknown error",
      code: error?.code || "UNKNOWN",
      status: error?.status || "UNKNOWN",
      details: error?.details || "No details",
    });
    return null;
  }
}

export async function makeReminderCall(to: string, callbackUrl: string, statusCallbackUrl: string): Promise<string | null> {
  if (!twilioClient || !twilioPhoneNumber) {
    console.error("Twilio not configured");
    return null;
  }

  try {
    const normalizedTo = normalizePhoneNumber(to);
    console.log(`[Twilio] Making reminder call to ${to} (normalized: ${normalizedTo})`);
    
    const call = await twilioClient.calls.create({
      to: normalizedTo,
      from: twilioPhoneNumber,
      url: callbackUrl,
      statusCallback: statusCallbackUrl,
      statusCallbackEvent: ["initiated", "ringing", "answered", "completed"],
      record: false,
    });
    console.log(`[Twilio] ✅ Reminder call successful for ${normalizedTo} - SID: ${call.sid}`);
    return call.sid;
  } catch (error: any) {
    console.error(`[Twilio] ❌ Reminder call failed for ${normalizePhoneNumber(to)}:`, {
      message: error?.message || "Unknown error",
      code: error?.code || "UNKNOWN",
      status: error?.status || "UNKNOWN",
      details: error?.details || "No details",
    });
    return null;
  }
}

export async function sendSMS(to: string, message: string): Promise<boolean> {
  if (!twilioClient || !twilioPhoneNumber) {
    console.error("Twilio not configured");
    return false;
  }

  try {
    await twilioClient.messages.create({
      to,
      from: twilioPhoneNumber,
      body: message,
    });
    return true;
  } catch (error) {
    console.error("Error sending SMS:", error);
    return false;
  }
}

// IVR Voice Configuration - Change this to use a different voice
// Options: Polly.Joanna (female), Polly.Kimberly (female), Polly.Matthew (male), Polly.Joey (male)
// More voices at: https://www.twilio.com/docs/voice/twiml/say/text-speech
export const IVR_VOICE = "Polly.Joanna";
export const IVR_LANGUAGE = "en-US" as const;

export function generateTwiML(message: string, gatherUrl?: string, collectPhoneNumber?: boolean): string {
  const VoiceResponse = twilio.twiml.VoiceResponse;
  const twiml = new VoiceResponse();

  const voiceOptions: any = { voice: IVR_VOICE, language: IVR_LANGUAGE };

  if (gatherUrl) {
    const gatherOptions: any = {
      input: ["dtmf"],
      action: gatherUrl,
      method: "POST",
      timeout: 10
    };

    if (collectPhoneNumber) {
      gatherOptions.finishOnKey = "#";
    } else {
      gatherOptions.numDigits = 1;
    }

    const gather = twiml.gather(gatherOptions);
    gather.say(voiceOptions, message);
  } else {
    twiml.say(voiceOptions, message);
  }

  return twiml.toString();
}

export function generateVoicemailTwiML(message: string): string {
  const VoiceResponse = twilio.twiml.VoiceResponse;
  const twiml = new VoiceResponse();
  
  const voiceOptions: any = { voice: IVR_VOICE, language: IVR_LANGUAGE };
  
  twiml.pause({ length: 2 });
  twiml.say(voiceOptions, message);
  twiml.hangup();

  return twiml.toString();
}
