// Tips shown while the city or an interior loads (Phase 10).
// General awareness advice: they never give away a scenario's answer.
export const LOADING_TIPS = Object.freeze([
  "Banks never ask for your OTP, PIN or password: not by call, SMS or e-mail.",
  "Urgency is a red flag. \"Act now or lose your account\" is how scammers rush you.",
  "Check the real domain: in support@bank-verify.com the owner is bank-verify.com.",
  "A parcel fee you weren't expecting? Track it in the courier's own app, not the SMS link.",
  "Use a long, unique passphrase for each account, and keep them in a password manager.",
  "Login prompts you didn't start mean someone has your password. Deny, then change it.",
  "A QR sticker over another one can lead to a fake payment page. Check the address first.",
  "A loose or bulky ATM card slot can hide a skimmer. Use another machine.",
  "Public Wi-Fi with a friendly name can be anyone's. Use mobile data for banking.",
  "Keep an offline backup: ransomware can't lock what it can't reach.",
  "Found a USB drive? Hand it to IT. Never plug it in to \"find the owner\".",
  "Voices and video can be faked. Verify big or secret requests through a known channel.",
  "Update apps from the app store or system settings, never from a website pop-up.",
  "Photos of cards, CNICs and boarding passes can be read and reused. Don't post them.",
  "In plants and hospitals, keeping office IT apart from control systems stops attacks spreading.",
  "Press your phone key any time: Cyber Buddy can explain a warning sign.",
]);

/** The tip for a counter value (wraps around). */
export const tipAt = (i) => LOADING_TIPS[((i % LOADING_TIPS.length) + LOADING_TIPS.length) % LOADING_TIPS.length];

/** A random starting index, so returning players see different tips. */
export const randomTipIndex = (rand = Math.random) => Math.floor(rand() * LOADING_TIPS.length);
