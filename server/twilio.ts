import twilio from "twilio";

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const phoneNumber = process.env.TWILIO_PHONE_NUMBER;

if (!accountSid || !authToken || !phoneNumber) {
  console.warn("Twilio credentials not configured. Voice and SMS features will not work.");
}

export const twilioClient = accountSid && authToken ? twilio(accountSid, authToken) : null;
export const twilioPhoneNumber = phoneNumber;

export async function makeCall(to: string, callbackUrl: string): Promise<string | null> {
  if (!twilioClient || !twilioPhoneNumber) {
    console.error("Twilio not configured");
    return null;
  }

  try {
    const statusCallbackUrl = callbackUrl.replace("/voice", "/status");
    const recordingStatusCallbackUrl = callbackUrl.replace("/voice", "/recording");
    const amdCallbackUrl = callbackUrl.replace("/voice", "/amd");
    
    const call = await twilioClient.calls.create({
      to,
      from: twilioPhoneNumber,
      url: callbackUrl,
      statusCallback: statusCallbackUrl,
      statusCallbackEvent: ["initiated", "ringing", "answered", "completed"],
      record: true,
      recordingStatusCallback: recordingStatusCallbackUrl,
      recordingStatusCallbackEvent: ["completed"],
      machineDetection: "DetectMessageEnd",
      asyncAmd: "true",
      asyncAmdStatusCallback: amdCallbackUrl,
      asyncAmdStatusCallbackMethod: "POST",
    });
    return call.sid;
  } catch (error) {
    console.error("Error making call:", error);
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

export function generateTwiML(message: string, gatherUrl?: string): string {
  const VoiceResponse = twilio.twiml.VoiceResponse;
  const twiml = new VoiceResponse();

  if (gatherUrl) {
    const gather = twiml.gather({
      input: ["dtmf", "speech"],
      action: gatherUrl,
      method: "POST",
      timeout: 5,
      speechTimeout: "auto",
      hints: "one, two, three, 1, 2, 3",
      finishOnKey: "#"
    });
    gather.say(message);
  } else {
    twiml.say(message);
  }

  return twiml.toString();
}

export function generateVoicemailTwiML(message: string): string {
  const VoiceResponse = twilio.twiml.VoiceResponse;
  const twiml = new VoiceResponse();
  
  twiml.pause({ length: 2 });
  twiml.say(message);
  twiml.hangup();

  return twiml.toString();
}
