Markdown
# WhatsApp Sound Sticker Bot (Baileys)

A Node.js WhatsApp bot powered by `@whiskeysockets/baileys` and `FFmpeg` that converts short videos or audio clips into animated or static `512x512` WebP stickers paired with `48kHz` mono Opus audio, complete with `sound-sha256` EXIF metadata (`0x5741`) and custom protobuf wire encoding (`field 134` + `stickerMessage` field `26`).

## Features

- **Video to Sound Sticker:** Converts up to 5 seconds of video into an animated WebP sticker (`15 fps`, `512x512` padded with transparent background) paired with extracted Opus audio.
- **Audio + Cover to Sound Sticker:** Converts up to 5 seconds of audio into Opus format using a local `cover.png` image as the static WebP sticker artwork.
- **EXIF Audio Hash Embedding:** Computes the SHA-256 hash of the encoded Opus buffer (`sound-sha256`) and embeds it inside the WebP `EXIF` chunk alongside sticker emoji metadata (`🔊`).
- **Custom Wire Payload (`field 134`):** Encodes `StickerMessage` (with fields `24`, `25`, and embedded `AudioMessage` in field `26`) inside `field 134` and relays it via Baileys.
- **Self-Chat Saveable Sticker Copy:** Sends a standard `{ sticker }` copy to your own account (`<your_number>@s.whatsapp.net`) when sending to another chat so you can easily save the sticker to your own WhatsApp sticker tray.
- **Automatic Temp Cleanup:** Cleans up temporary WebP, input, and Opus files in `tmp/` after each request.

## Tech Stack & Dependencies

- **Runtime:** Node.js (v18+ or v20+)
- **WhatsApp Library:** `@whiskeysockets/baileys`
- **Media Processing:** `FFmpeg` (`libwebp`, `libopus`)
- **Terminal QR & Logging:** `qrcode-terminal`, `pino`
- **Built-in Node Modules:** `fs`, `path`, `crypto`, `child_process`

## Project Structure

```text
whatsapp-sound-bot-baileys/
├── auth_info/        # WhatsApp multi-file session state (auto-created, gitignored)
├── tmp/              # Temporary media & encoded files (auto-created, gitignored)
├── cover.png         # Optional cover image used for audio-only sound stickers
├── index.js          # Main bot logic, FFmpeg pipeline, EXIF & protobuf encoder
├── package.json      # Project manifest and dependencies
├── package-lock.json # Locked dependency versions
├── .gitignore        # Excludes node_modules, auth_info, tmp, and logs
└── README.md         # Project documentation
Prerequisites
Node.js installed on your machine.

FFmpeg installed and added to your system PATH (verify by running ffmpeg -version in your terminal).

WhatsApp on a mobile device to scan the pairing QR code.

Installation & Setup
Clone the repository and open the project folder:

Bash
git clone [https://github.com/](https://github.com/)<your-username>/<your-repo-name>.git
cd whatsapp-sound-bot-baileys
Install Node.js dependencies:

Bash
npm install
(Optional) Place a cover.png file in the root project folder if you want to generate sound stickers from audio-only messages.

Ensure .gitignore includes:

Plaintext
node_modules/
auth_info/
tmp/
*.log
Running the Bot
Start the bot from the project directory:

Bash
node index.js
On the first run:

A QR code will appear in the terminal.

Open WhatsApp > Linked Devices > Link a Device on your phone and scan the QR code.

Session credentials will be saved locally inside auth_info/.

Usage
Send a video or audio message with the caption below:

Plaintext
!soundsticker
Media Processing Rules
Duration cap: Both video and audio inputs are trimmed to 5 seconds (-t 5).

Sticker format: 512x512 WebP (15 fps with loop 0 for animated videos; static WebP for cover.png).

Audio format: libopus, 48000 Hz sample rate, 1 mono channel, 64k bitrate (capped below 950000 bytes).
