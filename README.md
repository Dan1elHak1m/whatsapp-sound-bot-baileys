# WhatsApp Sound Sticker Bot (Baileys)

An end-to-end Node.js WhatsApp bot built with `@whiskeysockets/baileys` and `FFmpeg` that converts short videos or audio clips into `512x512` WebP stickers paired with `48kHz` mono Opus audio (`sound-sha256` embedded in a WebP `EXIF` chunk with custom tag `0x5741`) and transmits them using custom protobuf wire encoding (`field 134` wrapping `stickerMessage` field `26` and `AudioMessage` field `26`).

---

## Table of Contents

1. [How the Code Works (A to Z)](#how-the-code-works-a-to-z)
2. [Project File & Folder Structure](#project-file--folder-structure)
3. [Prerequisites & System Setup (Windows)](#prerequisites--system-setup-windows)
4. [Installation & Configuration](#installation--configuration)
5. [Running & Pairing the Bot](#running--pairing-the-bot)
6. [Commands & Media Rules](#commands--media-rules)
7. [Why Group vs. Personal Chat & Saving Behave This Way](#why-group-vs-personal-chat--saving-behave-this-way)
8. [Troubleshooting Guide](#troubleshooting-guide)
9. [Pushing to GitHub Safely](#pushing-to-github-safely)

---

## How the Code Works (A to Z)

### 1. Paths & Directory Initialization
At startup, the bot defines paths under `BASE_DIR` (`D:\whatsapp-sound-bot-baileys` by default) and ensures required folders exist:
- `AUTH_DIR` (`auth_info`): Stores multi-file Baileys session credentials via `useMultiFileAuthState`.
- `TMP_DIR` (`tmp`): Holds temporary input files, intermediate `_raw.webp` files, and encoded `.ogg` Opus files during processing.
- `COVER_PATH` (`cover.png`): Static fallback image used when `!soundsticker` is sent with an audio-only message instead of a video.

`fs.mkdirSync(..., { recursive: true })` runs at startup so `auth_info` and `tmp` are created automatically if missing.

### 2. FFmpeg Execution & File Cleanup
- `runFfmpeg(args)`: Spawns `ffmpeg` using `child_process.execFile` with the given argument array. If `ffmpeg` exits with an error, it rejects with `${err.message} | ${stderr || ''}`.
- `safeUnlink(filePath)`: Safely deletes a file if it exists on disk, preventing `ENOENT` errors during `finally` cleanup.

### 3. Manual Protobuf Wire Encoders
Because the bot constructs a custom wire payload around `StickerMessage` and `field 134`, it includes low-level protobuf helpers:
- `encodeVarint(val)`: Encodes an integer or `BigInt` into base-128 varint bytes (`0x80` continuation bit).
- `encodeFieldVarint(fieldNum, val)`: Encodes a wire-type `0` (varint) field using `(fieldNum << 3) | 0`.
- `encodeFieldBytes(fieldNum, buf)`: Encodes a wire-type `2` (length-delimited bytes/string) field using `(fieldNum << 3) | 2` followed by the byte length varint and raw bytes.

### 4. WebP EXIF Metadata (`sound-sha256` & `0x5741`)
WhatsApp links sound stickers to their audio payload using a `sound-sha256` hash inside a WebP `EXIF` chunk:
- `buildWaExifChunk(metadataObj)`:
  - Serializes `metadataObj` (such as `{ 'sound-sha256': soundSha256, emojis: ['🔊'] }`) as UTF-8 JSON.
  - Builds a big-endian TIFF header (`MM`, magic `0x002a`, IFD offset `8`) with 1 IFD entry using custom tag `0x5741`, type `1` (BYTE), count equal to the JSON byte length, and value offset `26` (`8 + 2 + 12 + 4`), followed by the JSON bytes.
- `attachExifToWebp(webpBuffer, exifPayload, isAnimated)`:
  - Validates the `RIFF` / `WEBP` header.
  - Iterates through existing RIFF chunks (accounting for 2-byte padding when `chunkSize` is odd) and strips any old `EXIF` or `VP8X` chunks.
  - Creates a padded `EXIF` chunk containing `exifPayload`.
  - Creates an 18-byte `VP8X` extended WebP header (`10` payload bytes): flags set to `0x12` for animated stickers or `0x10` for static stickers, and canvas dimensions encoded as `511` (`512 - 1` in 24-bit little-endian).
  - Reassembles the `RIFF` container with updated total byte size (`body.length + 4`).

### 5. Media Encoding Pipeline (`buildSoundStickerAssets`)
Given `stickerSourcePath`, `audioSourcePath`, `isVideoSticker`, and `id`:
1. **Sticker WebP generation (`_raw.webp`):**
   - Uses filter `scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000` so the image fits inside `512x512` while preserving aspect ratio and padding empty space with transparent RGBA (`0x00000000`).
   - **If `isVideoSticker` is `true`:** Trims to 5 seconds (`-t 5`), drops video audio (`-an`), sets `fps=15`, encodes with `libwebp`, `-loop 0` (infinite loop), and `-q:v 55`.
   - **If `isVideoSticker` is `false`:** Encodes `cover.png` as a static `libwebp` sticker at `-q:v 75`.
2. **Audio Opus generation (`.ogg`):**
   - Trims to 5 seconds (`-t 5`), strips video (`-vn`), maps first audio stream (`-map 0:a:0`), encodes with `libopus` at `48000 Hz` (`-ar 48000`), mono (`-ac 1`), and `64k` bitrate (`-b:a 64k`).
3. **Size check & EXIF tagging:**
   - Reads the `.ogg` file into `audioBuffer` and throws an error if `audioBuffer.length > 950000` (~950 KB).
   - Computes Base64 SHA-256 (`crypto.createHash('sha256').update(audioBuffer).digest('base64')`), builds the EXIF chunk, attaches it to `_raw.webp`, deletes `_raw.webp`, and returns `{ stickerBuffer, audioBuffer, opusPath }`.

### 6. Custom Wire Relay (`sendNativeSoundSticker`)
1. Uploads `stickerBuffer` (`isAnimated`) and `audioBuffer` (`mimetype: 'audio/ogg; codecs=opus'`, `ptt: false`) to WhatsApp media servers via `prepareWAMessageMedia(..., { upload: sock.waUploadToServer })`.
2. Encodes `stickerMedia.stickerMessage` and `audioMedia.audioMessage` into protobuf byte buffers using `proto.Message.StickerMessage.encode(...).finish()` and `proto.Message.AudioMessage.encode(...).finish()`.
3. Appends extra fields to `stickerBytes`:
   - Field `24` (varint `0`)
   - Field `25` (bytes `'🔊'` in UTF-8)
   - Field `26` (bytes `audioBytes`)
4. Wraps `extendedStickerBytes` in field `26` (`innerMessageBytes`), wraps that in field `1` (`field134Payload`), and wraps that in field `134`, followed by an encoded `proto.Message` containing `messageContextInfo` (`deviceListMetadata: {}`, `deviceListMetadataVersion: 2`).
5. Generates a message scaffold with `generateWAMessageFromContent`, attaches `rawWireMessage` under `Symbol.for('customWireBytes')`, temporarily patches `proto.Message.encode` so Baileys writes `rawWireMessage` directly to the wire, calls `sock.relayMessage(jid, waMsg.message, { messageId: waMsg.key.id })`, and restores `proto.Message.encode` in `finally`.

### 7. Message Parsing & Event Loop (`startBot`)
- Connects using `makeWASocket({ auth: state, logger: pino({ level: 'silent' }) })`.
- Persists credential updates via `sock.ev.on('creds.update', saveCreds)`.
- Handles `connection.update`: prints a small QR code via `qrcode-terminal` when needed, logs connection open, and reconnects automatically on close unless `statusCode === DisconnectReason.loggedOut`.
- Listens to `messages.upsert` (`type === 'notify'`):
  - Ignores empty messages and `status@broadcast`.
  - Unwraps `ephemeralMessage` or `viewOnceMessage` via `unwrapMessage`.
  - Extracts caption/text via `extractText`, checks `videoMessage` and `audioMessage`, and logs `[MSG]`.
  - Triggers only when trimmed text starts with `!soundsticker` (case-insensitive).
  - Validates that media is present (and `cover.png` exists for audio-only input), downloads media with `downloadMediaMessage`, runs `buildSoundStickerAssets`, calls `sendNativeSoundSticker`, sends a standard `{ sticker: assets.stickerBuffer }` copy to `<your_number>@s.whatsapp.net` when `jid` differs so you can save it to your own sticker tray, and cleans up temporary input and `.ogg` files in `finally`.

---

## Project File & Folder Structure

```text
D:\whatsapp-sound-bot-baileys\
├── index.js          # Full bot source code
├── package.json      # Project metadata, scripts, and npm packages
├── package-lock.json # Exact locked dependency tree (generated by npm install)
├── .gitignore        # Prevents committing node_modules, auth_info, tmp, and logs
├── cover.png         # Optional cover image required for audio-only !soundsticker
├── auth_info/        # Local WhatsApp session keys (auto-created, DO NOT commit)
└── tmp/              # Temporary media & audio files (auto-created, DO NOT commit)
