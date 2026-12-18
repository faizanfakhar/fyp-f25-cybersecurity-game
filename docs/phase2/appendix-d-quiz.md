# Appendix D: Awareness study questionnaire

Version `v1` (`server/content/studyQuiz.js`). Shown in a random order with shuffled options; the correct answer (✔) and explanation are shown to the participant only after the post-test.

**1. (phishing)** An email from "Sapphire Bank Security" says your account will be closed today unless you confirm your details through a link. What is the safest thing to do?

- Click the link quickly so the account is not closed
- Reply to the email and ask if it is real
- ✔ Ignore the link and check by opening the bank's app or calling the number on your card
- Forward it to friends to warn them, then click the link

*Why:* Urgency plus a link is a classic phishing pattern. Reach the bank through a channel you already trust, never through the message.

**2. (phishing)** Which sender address is the strongest warning sign in an email that claims to be from "Indus Mart"?

- orders@indusmart.pk
- ✔ support@indusmart-orders-verify.com
- noreply@indusmart.pk
- All of them are equally safe

*Why:* Look-alike domains add words to a real name. The part just before the last dot (here "indusmart-orders-verify") is the real owner of the address.

**3. (smishing)** You get an SMS: "SwiftPak Courier: your parcel is on hold, pay Rs 85 customs at swiftpak-release.info". You are not expecting a parcel. What should you do?

- Pay the Rs 85, it is a small amount
- ✔ Delete it or report it; check any real parcel on the courier's official app
- Reply STOP to the number
- Open the link only to see what it says

*Why:* Small fees are a hook to collect card details. Replying confirms your number is active, and opening the link can expose you to a fake page.

**4. (vishing)** A caller says they are from your bank's fraud team and asks for the OTP you just received "to block a suspicious payment". What do you do?

- Give the OTP, the caller is trying to help
- Give only the first three digits
- ✔ Hang up and call the bank's number from the back of your card
- Ask the caller to send the request by SMS instead

*Why:* Banks never ask for an OTP. Anyone asking for it is trying to approve a payment or a login with it.

**5. (passwords)** Which is the best password habit?

- One strong password used on every site
- ✔ A long, unique passphrase for each account, stored in a password manager
- Your name plus your birth year, changed every month
- Writing passwords in a notes app called "Passwords"

*Why:* Reused passwords let one leak open every account. Long unique passphrases in a manager are both strong and practical.

**6. (mfa)** Late at night your phone shows many login approval requests you did not start. What should you do?

- Approve one so they stop
- ✔ Deny them, change the account password and report it
- Turn the phone off until morning
- Ignore them, they are a glitch

*Why:* Repeated prompts mean someone already has your password and hopes you approve by mistake (MFA fatigue). Deny, then change the password.

**7. (qr)** A sticker with a QR code has been pasted over the original one on a parking meter. What is the risk?

- None, QR codes cannot be faked
- ✔ It may lead to a fake payment page that steals card details
- It may damage your phone's camera
- It only matters on iPhones

*Why:* A QR code is just a link. Check the address it opens before paying, and be wary of stickers placed over the original.

**8. (skimmer)** At an ATM the card slot feels loose and sticks out further than usual. What should you do?

- Push the card in harder
- Use it but cover the keypad
- ✔ Do not use it; use another ATM and tell the bank
- Pull the slot off yourself

*Why:* A loose or bulky slot can be a skimmer that copies the card. Covering the PIN helps, but the safest choice is another machine.

**9. (wifi)** You are at a café with free Wi-Fi called "Cafe_Free_WiFi". What is the safest way to check your bank balance?

- Use the café Wi-Fi, it has a nice name
- ✔ Use mobile data, or a trusted VPN if you must use public Wi-Fi
- Use the café Wi-Fi in a private browser tab
- Ask the person at the next table which network they use

*Why:* Anyone can create a network with a friendly name. Private tabs hide history, not traffic.

**10. (ransomware)** What protects you best against losing files to ransomware?

- Paying the ransom quickly
- ✔ Regular backups kept offline or separate from the computer, and updated software
- Keeping all files on the desktop
- Renaming important files

*Why:* Offline backups let you restore without paying, and updates close the holes ransomware often uses.

**11. (malware)** You find a USB drive labelled "Salaries 2026" in the office car park. What should you do?

- Plug it into your work PC to find the owner
- Plug it into a home PC instead
- ✔ Hand it to IT or security without plugging it in
- Keep it, it might be useful

*Why:* Dropped drives are a known way to get malware inside. A tempting label is part of the bait.

**12. (deepfake)** On a video call your company's director asks you to urgently transfer Rs 4,500,000 to a new supplier and keep it confidential. What should you do?

- Transfer it, the director is on video
- ✔ Verify through a separate, known channel and follow the normal approval process
- Transfer half now and half later
- Ask the director to turn the camera off and on again

*Why:* Video and voice can be faked. Urgency, secrecy and a new account together call for a check through a channel you already trust.

**13. (updates)** A pop-up on a website says "Your browser is out of date! Download the update now". What should you do?

- Download it from the pop-up
- ✔ Close it and update through the browser's own settings or the official app store
- Click it only if it looks professional
- Disable updates so the pop-ups stop

*Why:* Fake update pop-ups deliver malware. Real updates come from the browser or the system itself.

**14. (privacy)** Which post is most useful to a scammer?

- A photo of a sunset
- ✔ A photo of your new debit card with "finally got it!"
- A review of a restaurant
- A cricket score

*Why:* Card numbers, CNICs, boarding passes and similar documents in photos can be read and reused.

**15. (ics)** In a power plant, why are the control systems (OT) kept on a separate network from office computers (IT)?

- To make the office internet faster
- ✔ So malware from an infected office PC cannot easily reach the machines that run the plant
- Because OT devices cannot use cables
- It is only a tradition, it has no security purpose

*Why:* Segmentation limits how far an attack can spread: an office infection should not be able to reach physical equipment.
