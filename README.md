Here is the cleaned-up README.md with your requested sections included and unnecessary filler removed.

Markdown
# WhatsApp Sound Sticker Bot (Baileys)

A Node.js WhatsApp bot built with `@whiskeysockets/baileys` and `FFmpeg` that converts short videos or audio clips into `512x512` WebP stickers paired with `48kHz` mono Opus audio (`sound-sha256` EXIF metadata with tag `0x5741` and custom protobuf `field 134` wire encoding).

---

## Prerequisites & System Setup (Windows)

### Step 1: Install Node.js
1. Download and install the LTS version of Node.js from https://nodejs.org/.
2. Open Command Prompt (`cmd`) and verify:
   ```dos
   node -v
   npm -v
Step 2: Install FFmpeg and Add to PATH
Download a release build of FFmpeg for Windows (for example from https://www.gyan.dev/ffmpeg/builds/).

Extract it to a folder such as C:\ffmpeg.

Confirm C:\ffmpeg\bin\ffmpeg.exe exists.

Add C:\ffmpeg\bin to Windows Environment Variables > System variables > Path.

Open a new Command Prompt window and verify:

DOS
ffmpeg -version
Step 3: Install Git
Download and install Git for Windows from https://git-scm.com/.

Verify in Command Prompt:

DOS
git --version
Installation & Configuration
Open Command Prompt and go to the project folder:

DOS
cd /d D:\whatsapp-sound-bot-baileys
If you do not have package.json yet, create one:

JSON
{
  "name": "whatsapp-sound-bot-baileys",
  "version": "1.0.0",
  "description": "WhatsApp sound sticker bot using Baileys and FFmpeg",
  "main": "index.js",
  "scripts": {
    "start": "node index.js"
  },
  "dependencies": {
    "@whiskeysockets/baileys": "^6.7.0",
    "pino": "^9.0.0",
    "qrcode-terminal": "^0.12.0"
  }
}
Install dependencies:

DOS
npm install
(Optional) Add a cover.png file in D:\whatsapp-sound-bot-baileys\cover.png if you want to send audio messages with !soundsticker.

Create .gitignore in D:\whatsapp-sound-bot-baileys\.gitignore:

Plaintext
node_modules/
auth_info/
tmp/
*.log
Running & Pairing the Bot
Run the bot:

DOS
node index.js
(or npm start)

When qr is emitted, a QR code appears in the terminal.

On your phone, open WhatsApp > Settings (or three dots) > Linked Devices > Link a Device and scan the QR code.

Once paired, auth_info/ is saved locally and the console prints:

Plaintext
Baileys sound sticker bot connected! User ID: ...
Future restarts reuse auth_info/ without scanning the QR code again unless logged out.

How index.js Works
Paths & folders: Uses D:\whatsapp-sound-bot-baileys for auth_info/, tmp/, and optional cover.png.

FFmpeg conversion (buildSoundStickerAssets):

Trims video or audio to 5 seconds (-t 5).

Converts video (15 fps, loop 0, -q:v 55) or cover.png (-q:v 75) to a 512x512 transparent-padded WebP sticker.

Converts audio to libopus (48000 Hz, mono -ac 1, -b:a 64k) and checks that it stays under 950000 bytes.

EXIF metadata (buildWaExifChunk, attachExifToWebp): Embeds { 'sound-sha256': soundSha256, emojis: ['🔊'] } in a VP8X + EXIF WebP chunk with TIFF tag 0x5741.

Custom protobuf wire send (sendNativeSoundSticker): Uploads sticker and audio via prepareWAMessageMedia, attaches fields 24, 25, and 26 to StickerMessage, wraps inside field 134, and relays via sock.relayMessage.

Self-chat sticker copy: Sends a standard { sticker: assets.stickerBuffer } copy to <your_number>@s.whatsapp.net when ownJid !== jid so you can save it to your sticker tray.

Cleanup: Deletes temporary input and .ogg files in finally.

Usage & Notes
Send a video or audio clip with caption !soundsticker.

Group chats (@g.us) render the custom field 134 sound sticker most reliably; personal chats (@s.whatsapp.net or @lid) and sender views depend on WhatsApp client behavior.

Never commit auth_info/ or node_modules/.
