# WhatsApp Sound Sticker Bot (Baileys)

A Node.js WhatsApp bot built with `@whiskeysockets/baileys` and `FFmpeg` that converts short videos or audio clips into `512x512` WebP stickers paired with `48kHz` mono Opus audio (`sound-sha256` EXIF metadata with tag `0x5741` and custom protobuf `field 134` wire encoding).

---

## What This Bot Does

- **Video to Sound Sticker:** Trims incoming video up to 5 seconds, encodes a `512x512` animated WebP sticker (`12 fps`, transparent padding), and pairs it with `48kHz` mono Opus audio.
- **Audio + Cover to Sound Sticker:** Trims incoming audio up to 5 seconds, encodes `48kHz` mono Opus audio, and pairs it with a static `512x512` WebP sticker created from `cover.png`.
- **EXIF & Protobuf Encoding:** Embeds `sound-sha256` and sticker pack metadata in the WebP `EXIF` chunk and relays the combined payload using custom protobuf encoding (`field 134` + `stickerMessage` field `26`).
- **Auto Temp Cleanup:** Removes temporary files in `tmp/` after each request finishes or errors.

---

## What You Need to Install (Windows)

### 1. Install Node.js
1. Download and install the LTS version of **Node.js** from `https://nodejs.org/`.
2. Open **Command Prompt** (`cmd`) and check the installation:
   ```dos
   node -v
   npm -v
   ```

### 2. Install FFmpeg and Add to `PATH`
1. Download a release build of **FFmpeg** for Windows (for example from `https://www.gyan.dev/ffmpeg/builds/`).
2. Extract it to a folder such as `C:\ffmpeg`.
3. Check that `C:\ffmpeg\bin\ffmpeg.exe` exists.
4. Add `C:\ffmpeg\bin` to Windows **Environment Variables > System variables > Path**.
5. Open a **new** Command Prompt window and verify:
   ```dos
   ffmpeg -version
   ```

### 3. Install Git
1. Download and install **Git for Windows** from `https://git-scm.com/`.
2. Open Command Prompt and verify:
   ```dos
   git --version
   ```

---

## Project Setup & Installation

1. Open Command Prompt and navigate to your project folder:
   ```dos
   cd /d D:\whatsapp-sound-bot-baileys
   ```
2. Create `package.json` if you do not already have one:
   ```json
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
   ```
3. Install the npm packages:
   ```dos
   npm install
   ```
4. *(Optional)* Place a `cover.png` image inside `D:\whatsapp-sound-bot-baileys\cover.png` if you want to convert audio-only clips into sound stickers.
5. Create `.gitignore` inside `D:\whatsapp-sound-bot-baileys\.gitignore`:
   ```text
   node_modules/
   auth_info/
   tmp/
   *.log
   ```

---

## How to Run & Connect WhatsApp

1. Start the bot from the project directory:
   ```dos
   node index.js
   ```
   *(or `npm start`)*
2. Wait for the QR code to appear in the terminal.
3. On your phone, open **WhatsApp > Settings (or three dots) > Linked Devices > Link a Device** and scan the QR code.
4. Once connected, session files save locally in `auth_info/` and the terminal displays:
   ```text
   Baileys sound sticker bot connected! User ID: ...
   ```
   Later restarts reuse `auth_info/` automatically unless you log out or delete the folder.

---

## How to Use

1. Send a **video** or **audio** message in a WhatsApp chat with the caption:
   ```text
   !soundsticker
   ```
2. Wait while the bot downloads the media, runs FFmpeg to encode the `512x512` WebP sticker and `48kHz` mono Opus audio (capped at 5 seconds and ~950 KB), and sends the sound sticker.

---

## Important Behavior & Troubleshooting

- **Client rendering & saving:** Because WhatsApp's own client controls how unofficial `field 134` sound-sticker stanzas are rendered and saved, behavior can differ between group chats, personal chats, sender vs. recipient views, and WhatsApp Web vs. mobile builds.
- **Missing `cover.png`:** If you send an audio-only clip with `!soundsticker` and have no `cover.png` in the project folder, the bot will prompt you to add `cover.png`.
- **Audio size limit:** If encoded Opus audio exceeds `950000` bytes (~950 KB), shorten or trim the source audio clip.
- **`ffmpeg` not found:** Make sure `C:\ffmpeg\bin` is added to Windows `Path` and open a fresh Command Prompt window.
- **Session logged out:** If `DisconnectReason.loggedOut` happens, delete `auth_info/` and run `node index.js` to scan a new QR code.

---

## How to Push to GitHub

1. Create a new repository on GitHub.
2. Run these commands in Command Prompt inside your project folder:
   ```dos
   cd /d D:\whatsapp-sound-bot-baileys
   git init
   git add .
   git status
   git commit -m "Initial commit: WhatsApp sound sticker bot"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo-name>.git
   git push -u origin main
   ```
3. Check `git status` before committing to be sure `node_modules/`, `auth_info/`, and `tmp/` are not staged. Never share or commit `auth_info/`.