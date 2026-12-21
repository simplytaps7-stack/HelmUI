# Helm pitch: what to record

| File | What it is |
|---|---|
| `Helm_demo_2min.mp4` | 1:56 demo, 1920×1080 H.264, silent track. It's a real screen recording of the working app, which is shown unmodified (the full-page AI workspace). The captions and step list sit in a side panel next to it. |
| `Helm_pitch_deck.pptx` | 15 slides in the requested order. The demo is embedded on slide 7, and each slide has a speaker script in its notes. |
| `src/` | The scripts that produced both files (Playwright recording + pptxgenjs deck). |

What is real and what is simulated (both are labelled in the video):
- **Real:** the HelmUI screens with no UI changes, the backend, the database, the live AI model, workflows A1/A5, the guardrails, Approve/Decline and the audit trail
- sample client data
- live Helm app and live AI model
- Telegram is a **simulated** local Bot API, so nothing reached real Telegram

## Submission video (6 min max, face visible)

1. Record yourself presenting slides 1–6 (about 1:45).
2. On slide 7, play the 2-minute demo with your voice-over below. Put your webcam in the **bottom-left corner**, which is kept free in the demo.
3. Present slides 8–15 (about 2:15). Read the speaker notes; each is 15–20 seconds.
4. Upload it as an **unlisted** YouTube, Vimeo or Canva link, and put the link on slide 15 and in the Agent Card.

## Voice-over for the 2-minute demo (about 280 words; times match the captions)

**0:00 Title.** "This is Helm, an AI sales assistant for real-estate brokers, recorded live on our working prototype."

**0:07 Problem.** "Brokers get leads around the clock, and slow replies lose deals. But nobody wants an AI saying things to their clients without control."

**0:19 Oversight.** "So first, the broker switches on: ask me before messaging a client."

**0:23 Received.** "A new client taps the broker's Telegram link. Helm creates the lead and confirms the opt-in, and says it's an AI."

**0:34 Trigger.** "The broker adds the details in chat and runs intake. Watch the steps. Understand: Helm matches the Telegram lead and scores it. Check: it finds a matching listing and assigns an owner. Prepare: it writes the exact reply."

**0:45 Ask.** "Then it stops. Nothing goes out until the broker approves."

**0:48 Execute.** "Approve. The safety checks pass, the message lands on the client's phone, and the next step is set."

**1:01 Lead to deal.** "One line books the viewing, and the lead moves to the viewing stage."

**1:08 Limits.** "A second lead: the broker declines, and nothing is sent. When a client replies STOP, Helm opts them out for good. Every step is in the audit trail."

**1:28 Security.** "Keys stay on the server, links are signed, every message carries an AI disclosure, and nothing is called sent unless the provider confirms it."

**1:37 Evidence.** "These are measured: the approval flow passes 11 of 11 checks. The cost is an estimate. Our fix: chat used to wait 60 seconds; now it is 3."

**1:47 Close.** "Reply in seconds, not hours, with the broker in control. Try it at the link."

## Still to fill (marked TO FILL / [ ] in the deck)
- Slides 5–6: your story, photo and team.
- Slide 3: a cited market figure and 3–5 broker quotes.
- Slide 15 and the video's last frame: the judge link and the video link.
- Prices and the cost per task are **ESTIMATES**; keep the labels.

## Regenerate
- **Video:** start the demo stack (`demo.sh`: live `.env` + simulated Telegram on :8798), then run `node src/video2.cjs`. Encode with ffmpeg: `-t 115.5`, libx264, CRF 20, `faststart`.
- **Deck:** `NODE_PATH=<pptxgenjs> node src/deck15.js`, then run the pptx skill's `validate.py`.
