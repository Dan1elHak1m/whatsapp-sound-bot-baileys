Markdown
# WhatsApp Sound Sticker Bot (Baileys)

A Node.js WhatsApp bot built with `@whiskeysockets/baileys` and `FFmpeg` that converts short video or audio clips into animated or static WebP stickers paired with Opus audio (`sound-sha256` EXIF metadata and custom protobuf wire encoding).

## Prerequisites

- **Node.js** (v18+ or v20+)
- **FFmpeg** installed and available in system `PATH`
- **WhatsApp account** to link via QR code

## Setup

1. Clone the repository and enter the project directory:
   ```bash
   git clone <your-repo-url>
   cd whatsapp-sound-bot-baileys
Install dependencies:

Bash
npm install
(Optional) Place a cover.png file in the root directory if you plan to convert audio-only files into sound stickers.

Running the Bot
Bash
node index.js
Scan the QR code in WhatsApp under Linked Devices on first run. Session credentials are stored locally in auth_info/ (ignored by Git).

Usage
Send a video or audio clip with the caption !soundsticker in a chat.

Media is trimmed up to 5 seconds, converted to a 512x512 WebP sticker and 48kHz mono Opus audio, and sent via Baileys.

Notes
Keep auth_info/ private—anyone with those session files can access your linked WhatsApp session.

Client rendering and saving behavior for custom sound-sticker stanzas can vary between group chats, personal chats, and WhatsApp app versions.
