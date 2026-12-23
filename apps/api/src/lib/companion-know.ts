// Fixed knowledge for the companion: step-by-step device guides and scam warning signs. No model involved.
export type Guide = { topic: string; match: RegExp; title: string; steps: string[] };
export const GUIDES: Guide[] = [
  { topic: "video call", match: /\bvideo ?call|zoom|facetime\b/i, title: "Making a video call", steps: ["Open WhatsApp, or the video app your family uses.", "Find the person's name and tap it.", "Tap the small picture of a camera, near the top of the screen.", "Hold the phone in front of you, so you can see your own face.", "Wait for them to answer. The red button ends the call."] },
  { topic: "wi-fi", match: /\bwi-?fi|internet|online\b/i, title: "Getting back on the internet", steps: ["Open Settings. It usually looks like a small wheel.", "Tap Wi-Fi, and check that the switch at the top is on.", "Look for the name of your home Wi-Fi. If it says Connected, you are done.", "If not, tap the name. The password is often on a sticker under the box from your internet company.", "If it still does not work, switch that box off at the wall, wait half a minute, and switch it on again."] },
  { topic: "photos", match: /\bphotos?|pictures?\b/i, title: "Sending a photo", steps: ["Open your photos and tap the one you want.", "Tap Share. It looks like an arrow, or three joined dots.", "Choose WhatsApp or Messages.", "Tap the name of the person, and check it is the right one.", "Tap the send arrow."] },
  { topic: "whatsapp", match: /\bwhats ?app\b/i, title: "Sending a WhatsApp message", steps: ["Open WhatsApp. It is green, with a white telephone.", "Tap the name of the person you want to write to.", "Tap the empty box at the bottom and type. You can also hold the microphone and speak.", "Check it is the right person, then tap the arrow to send."] },
  { topic: "text size", match: /\btext size|letters|bigger|too small|font\b/i, title: "Making the text bigger", steps: ["Open Settings. It usually looks like a small wheel.", "Tap Display, or Accessibility.", "Tap Font size, or Text size.", "Slide the line to the right until it is easy to read.", "Go back. In Helm you can also choose larger text in My information."] },
  { topic: "sound", match: /\bvolume|sound|quiet|loud|hear\b/i, title: "Changing the sound", steps: ["Find the two buttons on the side of your phone.", "Press the upper one to make it louder.", "Check that the small silent switch is off, if your phone has one.", "During a call, tap Speaker to hear it out loud."] },
  { topic: "password", match: /\bpassword|log ?in|sign ?in\b/i, title: "When you forgot a password", steps: ["Open the website or app yourself. Do not use a link from a message.", "Tap Forgot password, near the place where you type it.", "Type your email address or phone number.", "Open the message that arrives, and follow it. Only do this if you just asked for it.", "Choose a new password and write it in a safe place at home. Never tell it to anyone, not even me."] },
  { topic: "frozen", match: /\bfrozen|stuck|not working|won'?t|slow|black\b/i, title: "When the screen is stuck", steps: ["Hold the button on the side for ten seconds.", "If you see Restart, tap it. If the screen goes black, wait a little.", "Hold the same button again until a picture appears.", "If nothing happens, charge it for half an hour and try again."] },
  { topic: "battery", match: /\bbattery|charge|charging\b/i, title: "Charging your phone", steps: ["Put the small end of the cable into the bottom of the phone. Do not push hard.", "Put the other end into the plug, and the plug into the wall.", "Look for a small lightning sign on the screen.", "If there is no sign, try another plug or cable."] },
];
export const GENERIC_GUIDE: Guide = { topic: "other", match: /$^/, title: "Let's look at it together", steps: ["Tell me what you see on the screen right now. Leave out any passwords or codes.", "Go back to the start by pressing the home button, or swiping up from the bottom.", "Open the app again and try once more.", "If it is still not right, switch the device off and on again."] };

const SIGNS: { re: RegExp; weight: number; say: string }[] = [
  { re: /\b(?:otp|one[- ]time (?:code|password)|verification code|passcode|pin\b|password|cvv|security code)/i, weight: 3, say: "It asks about a code or password. Real companies never do that." },
  { re: /\b(?:gift ?cards?|bitcoin|crypto|western union|moneygram|wire transfer|voucher codes?)\b/i, weight: 3, say: "It wants payment by gift card or transfer. That money cannot come back." },
  { re: /\b(?:any ?desk|team ?viewer|remote access|screen ?shar\w*|install (?:this|the|an) app)\b/i, weight: 3, say: "It wants to control your phone or computer." },
  { re: /\b(?:won|winner|prize|lottery|jackpot|inheritance|claim your|refund)\b/i, weight: 2, say: "It promises money you were not expecting." },
  { re: /\b(?:urgent|immediately|within \d+ (?:hours?|minutes?)|right now|last (?:chance|warning)|final notice|act now|today only)\b/i, weight: 1, say: "It tries to hurry you." },
  { re: /\b(?:suspend\w*|blocked|deactivat\w*|arrest\w*|legal action|police|court|warrant|fined|a fine|locked|expire[sd]?)\b/i, weight: 2, say: "It tries to frighten you." },
  { re: /\b(?:bit\.ly|tinyurl|t\.co|is\.gd|cutt\.ly)\/|https?:\/\/\d+\.\d+|\bclick (?:here|the link|this link|below)\b|\btap (?:the|this) link\b/i, weight: 2, say: "It wants you to open a link." },
  { re: /\b(?:bank (?:account|details)|account (?:number|details)|card (?:number|details)|update your (?:details|kyc|payment|account)|kyc|verify your (?:account|identity|details))\b/i, weight: 2, say: "It asks for your bank or personal details." },
  { re: /\b(?:don'?t tell|do not tell|keep (?:this|it) (?:a )?secret|between us|confidential)\b/i, weight: 3, say: "It asks you to keep a secret from your family." },
  { re: /\b(?:new number|lost my phone|broke(?:n)? my phone|my old number)\b/i, weight: 2, say: "It says a relative has a new number. Call the old number to check." },
  { re: /\b(?:customs|delivery|parcel|package)\b[\s\S]*\b(?:fee|pay|charge)\b/i, weight: 2, say: "It asks for a small delivery fee. This is a common trick." },
];
export function scamCheck(text: string): { risk: "high" | "medium" | "low"; signs: string[]; say: string } {
  const hits = SIGNS.filter((s) => s.re.test(text)), score = hits.reduce((n, s) => n + s.weight, 0), risk = score >= 4 ? "high" : score >= 2 ? "medium" : "low", signs = hits.map((s) => s.say);
  const never = "Never share a PIN, password, one-time code or card number with anyone.";
  // Low never means safe: we only say we saw no usual sign.
  const say = risk === "high" ? `This looks like a scam. ${signs.join(" ")}\n\nDo not reply, pay or open any link. If you worry about your bank, call the number on the back of your card.\n\n${never}`
    : risk === "medium" ? `Please be careful. ${signs.join(" ")}\n\nWait before you do anything. Contact the company or person yourself, with a number you already know.\n\n${never}`
    : `I don't see the usual warning signs, but I cannot promise it is safe. If you were not expecting it, contact the sender yourself, with a number you already know.\n\n${never}`;
  return { risk, signs, say };
}

// Official places to report a scam. By time zone, because that is what we know about where someone lives.
type Place = { name: string; how: string; href: string };
const PLACES: [RegExp, Place][] = [
  [/^Asia\/(?:Kolkata|Calcutta)$/, { name: "the National Cyber Crime portal", how: "cybercrime.gov.in, or call 1930", href: "https://cybercrime.gov.in" }],
  [/^Europe\/London$/, { name: "Report Fraud", how: "reportfraud.police.uk, or call 0300 123 2040. You can forward a scam text to 7726. In Scotland, call the police on 101", href: "https://www.reportfraud.police.uk" }],
  [/^(?:America\/(?:New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Indiana.*|Kentucky.*)|Pacific\/Honolulu)$/, { name: "the Federal Trade Commission", how: "reportfraud.ftc.gov", href: "https://reportfraud.ftc.gov" }],
  [/^America\/(?:Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina)$/, { name: "the Canadian Anti-Fraud Centre", how: "antifraudcentre-centreantifraude.ca, or call 1-888-495-8501", href: "https://antifraudcentre-centreantifraude.ca" }],
  [/^Australia\//, { name: "Scamwatch", how: "scamwatch.gov.au", href: "https://www.scamwatch.gov.au" }],
];
export const reportPlace = (timezone: string): Place => PLACES.find(([re]) => re.test(timezone))?.[1] ?? { name: "your local police", how: "use the number you know for them, not one from the message", href: "https://www.google.com/search?q=report+a+scam+official+police" };
