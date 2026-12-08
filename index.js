const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    downloadMediaMessage,
    prepareWAMessageMedia,
    generateWAMessageFromContent,
    proto
} = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');
const pino = require('pino');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');

const BASE_DIR = 'D:\\whatsapp-sound-bot-baileys';
const AUTH_DIR = path.join(BASE_DIR, 'auth_info');
const TMP_DIR = path.join(BASE_DIR, 'tmp');
const COVER_PATH = path.join(BASE_DIR, 'cover.png');

const PACK_NAME = 'SoundSticker';
const PACK_AUTHOR = 'DanielBot';
const MAX_STICKER_BYTES = 950000;
const MAX_AUDIO_BYTES = 950000;

fs.mkdirSync(AUTH_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

function runFfmpeg(args) {
    return new Promise((resolve, reject) => {
        execFile('ffmpeg', args, (err, stdout, stderr) => {
            if (err) {
                reject(new Error(`${err.message} | ${stderr || ''}`));
            } else {
                resolve();
            }
        });
    });
}

function safeUnlink(filePath) {
    if (filePath && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
    }
}

function encodeVarint(val) {
    const out = [];
    let n = BigInt(val);
    while (n >= 0x80n) {
        out.push(Number((n & 0x7fn) | 0x80n));
        n >>= 7n;
    }
    out.push(Number(n));
    return Buffer.from(out);
}

function encodeFieldVarint(fieldNum, val) {
    const key = encodeVarint((BigInt(fieldNum) << 3n) | 0n);
    return Buffer.concat([key, encodeVarint(val)]);
}

function encodeFieldBytes(fieldNum, buf) {
    const bytes = Buffer.isBuffer(buf) ? buf : Buffer.from(buf, 'utf8');
    const key = encodeVarint((BigInt(fieldNum) << 3n) | 2n);
    return Buffer.concat([key, encodeVarint(bytes.length), bytes]);
}

function buildWaExifChunk(metadataObj) {
    const jsonBytes = Buffer.from(JSON.stringify(metadataObj), 'utf8');
    // Standard WhatsApp sticker EXIF header (little-endian, tag 0x5741, JSON at offset 22)
    const header = Buffer.from([
        0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
        0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x16, 0x00, 0x00, 0x00
    ]);
    header.writeUInt32LE(jsonBytes.length, 14);
    return Buffer.concat([header, jsonBytes]);
}

function attachExifToWebp(webpBuffer, exifPayload, isAnimated) {
    if (webpBuffer.toString('ascii', 0, 4) !== 'RIFF' || webpBuffer.toString('ascii', 8, 12) !== 'WEBP') {
        throw new Error('Invalid WebP buffer');
    }

    const chunks = [];
    let offset = 12;

    while (offset + 8 <= webpBuffer.length) {
        const fourCC = webpBuffer.toString('ascii', offset, offset + 4);
        const chunkSize = webpBuffer.readUInt32LE(offset + 4);
        const paddedSize = chunkSize + (chunkSize % 2);
        const chunkEnd = offset + 8 + paddedSize;

        if (fourCC !== 'EXIF' && fourCC !== 'VP8X') {
            chunks.push(webpBuffer.subarray(offset, Math.min(chunkEnd, webpBuffer.length)));
        }
        offset = chunkEnd;
    }

    const exifDataPaddedSize = exifPayload.length + (exifPayload.length % 2);
    const exifChunk = Buffer.alloc(8 + exifDataPaddedSize);
    exifChunk.write('EXIF', 0, 'ascii');
    exifChunk.writeUInt32LE(exifPayload.length, 4);
    exifPayload.copy(exifChunk, 8);

    const vp8xChunk = Buffer.alloc(18);
    vp8xChunk.write('VP8X', 0, 'ascii');
    vp8xChunk.writeUInt32LE(10, 4);
    // 0x10 = alpha, 0x08 = has EXIF, 0x02 = animated
    vp8xChunk.writeUInt8(isAnimated ? 0x1a : 0x18, 8);
    vp8xChunk.writeUIntLE(511, 12, 3);
    vp8xChunk.writeUIntLE(511, 15, 3);

    // EXIF must come after the image data
    const body = Buffer.concat([vp8xChunk, ...chunks, exifChunk]);
    const riffHeader = Buffer.alloc(12);
    riffHeader.write('RIFF', 0, 'ascii');
    riffHeader.writeUInt32LE(body.length + 4, 4);
    riffHeader.write('WEBP', 8, 'ascii');

    return Buffer.concat([riffHeader, body]);
}

async function buildSoundStickerAssets(stickerSourcePath, audioSourcePath, isVideoSticker, id) {
    const rawWebpPath = path.join(TMP_DIR, `${id}_raw.webp`);
    const opusPath = path.join(TMP_DIR, `${id}.ogg`);

    const scalePadFilter =
        "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000";

    if (isVideoSticker) {
        await runFfmpeg([
            '-y',
            '-t', '5',
            '-i', stickerSourcePath,
            '-an',
            '-vf', `fps=12,${scalePadFilter}`,
            '-vcodec', 'libwebp',
            '-loop', '0',
            '-q:v', '45',
            '-compression_level', '4',
            rawWebpPath
        ]);
    } else {
        await runFfmpeg([
            '-y',
            '-i', stickerSourcePath,
            '-vf', scalePadFilter,
            '-vcodec', 'libwebp',
            '-q:v', '75',
            '-compression_level', '4',
            rawWebpPath
        ]);
    }

    await runFfmpeg([
        '-y',
        '-t', '5',
        '-i', audioSourcePath,
        '-vn',
        '-map', '0:a:0',
        '-c:a', 'libopus',
        '-ar', '48000',
        '-ac', '1',
        '-b:a', '64k',
        '-avoid_negative_ts', 'make_zero',
        opusPath
    ]);

    const audioBuffer = fs.readFileSync(opusPath);
    if (audioBuffer.length > MAX_AUDIO_BYTES) {
        throw new Error('Encoded Opus audio exceeds ~950 KB limit');
    }

    const soundSha256 = crypto.createHash('sha256').update(audioBuffer).digest('base64');
    const packId = crypto.createHash('sha256').update(`${PACK_NAME}:${PACK_AUTHOR}:${id}`).digest('hex').slice(0, 24);

    const exifChunk = buildWaExifChunk({
        'sticker-pack-id': packId,
        'sticker-pack-name': PACK_NAME,
        'sticker-pack-publisher': PACK_AUTHOR,
        'sound-sha256': soundSha256,
        emojis: ['🔊']
    });

    const taggedWebpBuffer = attachExifToWebp(fs.readFileSync(rawWebpPath), exifChunk, isVideoSticker);
    safeUnlink(rawWebpPath);

    if (taggedWebpBuffer.length > MAX_STICKER_BYTES) {
        throw new Error('Encoded WebP sticker exceeds ~950 KB limit');
    }

    return {
        stickerBuffer: taggedWebpBuffer,
        audioBuffer,
        opusPath
    };
}

async function sendNativeSoundSticker(sock, jid, stickerBuffer, audioBuffer, isAnimated) {
    const stickerMedia = await prepareWAMessageMedia(
        {
            sticker: stickerBuffer,
            isAnimated,
            width: 512,
            height: 512
        },
        { upload: sock.waUploadToServer }
    );
    const audioMedia = await prepareWAMessageMedia(
        {
            audio: audioBuffer,
            mimetype: 'audio/ogg; codecs=opus',
            ptt: false,
            seconds: 5
        },
        { upload: sock.waUploadToServer }
    );

    const stickerMsgObj = {
        ...stickerMedia.stickerMessage,
        isAnimated,
        width: 512,
        height: 512
    };

    const stickerBytes = Buffer.from(proto.Message.StickerMessage.encode(stickerMsgObj).finish());
    const audioBytes = Buffer.from(proto.Message.AudioMessage.encode(audioMedia.audioMessage).finish());

    const extendedStickerBytes = Buffer.concat([
        stickerBytes,
        encodeFieldVarint(24, 0),
        encodeFieldBytes(25, Buffer.from('🔊', 'utf8')),
        encodeFieldBytes(26, audioBytes)
    ]);

    const innerMessageBytes = encodeFieldBytes(26, extendedStickerBytes);
    const field134Payload = encodeFieldBytes(1, innerMessageBytes);
    const rawWireMessage = Buffer.concat([
        encodeFieldBytes(134, field134Payload),
        Buffer.from(proto.Message.encode({
            messageContextInfo: {
                deviceListMetadata: {},
                deviceListMetadataVersion: 2
            }
        }).finish())
    ]);

    const customSymbol = Symbol.for('customWireBytes');
    const waMsg = generateWAMessageFromContent(jid, {}, { userJid: sock.user.id });
    waMsg.message = {
        ...waMsg.message,
        // Lets Baileys label the outgoing message as a sticker (mediatype="sticker").
        // The bytes actually sent still come from rawWireMessage.
        stickerMessage: stickerMsgObj,
        [customSymbol]: rawWireMessage
    };

    const origEncode = proto.Message.encode;
    proto.Message.encode = function patchedEncode(msgObj, writer) {
        if (msgObj && msgObj[customSymbol]) {
            const bytes = msgObj[customSymbol];
            if (writer) {
                // Nested encode (copy sent to your own devices): append as-is,
                // because the caller already adds the length prefix.
                writer._push((val, buf, pos) => buf.set(val, pos), bytes.length, bytes);
                return writer;
            }
            return { finish: () => bytes };
        }
        return origEncode.call(this, msgObj, writer);
    };

    try {
        const relayResult = await sock.relayMessage(jid, waMsg.message, { messageId: waMsg.key.id });
        console.log('relayMessage returned:', relayResult);
    } finally {
        proto.Message.encode = origEncode;
    }
}

function extractText(m) {
    return (
        m?.conversation ||
        m?.extendedTextMessage?.text ||
        m?.videoMessage?.caption ||
        m?.audioMessage?.caption ||
        m?.ephemeralMessage?.message?.videoMessage?.caption ||
        m?.ephemeralMessage?.message?.conversation ||
        ''
    );
}

function unwrapMessage(m) {
    return m?.ephemeralMessage?.message || m?.viewOnceMessage?.message || m;
}

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);

    const sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'silent' })
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
            qrcode.generate(qr, { small: true });
            console.log('Scan this QR code in WhatsApp > Linked Devices');
        }

        if (connection === 'open') {
            console.log('Baileys sound sticker bot connected! User ID:', sock.user?.id);
        }

        if (connection === 'close') {
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
            console.log('Connection closed. Reconnecting:', shouldReconnect);
            if (shouldReconnect) {
                startBot();
            }
        }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;

        for (const rawMsg of messages) {
            if (!rawMsg?.message || rawMsg.key.remoteJid === 'status@broadcast') continue;

            const inner = unwrapMessage(rawMsg.message);
            const text = extractText(rawMsg.message).trim();
            const hasVideo = Boolean(inner?.videoMessage);
            const hasAudio = Boolean(inner?.audioMessage);

            console.log('[MSG]', {
                fromMe: rawMsg.key.fromMe,
                jid: rawMsg.key.remoteJid,
                text,
                hasVideo,
                hasAudio
            });

            if (!text.toLowerCase().startsWith('!soundsticker')) continue;
            if (rawMsg.key.fromMe && !hasVideo && !hasAudio) continue;

            const jid = rawMsg.key.remoteJid;

            if (!hasVideo && !hasAudio) {
                await sock.sendMessage(jid, {
                    text: 'Send a video or audio clip with caption *!soundsticker*.'
                });
                continue;
            }

            if (!hasVideo && !fs.existsSync(COVER_PATH)) {
                await sock.sendMessage(jid, {
                    text: 'Place `cover.png` in `D:\\whatsapp-sound-bot-baileys` when sending audio-only with `!soundsticker`.'
                });
                continue;
            }

            const msgToDownload = { ...rawMsg, message: inner };
            const id = `${Date.now()}`;
            const inputPath = path.join(TMP_DIR, `${id}_input${hasVideo ? '.mp4' : '.bin'}`);
            let assets = null;

            try {
                console.log('Downloading media...');
                const mediaBuf = await downloadMediaMessage(msgToDownload, 'buffer', {}, {
                    logger: pino({ level: 'silent' }),
                    reuploadRequest: sock.updateMediaMessage
                });
                fs.writeFileSync(inputPath, mediaBuf);

                console.log('Encoding WebP sticker + Opus audio with FFmpeg...');
                assets = await buildSoundStickerAssets(
                    hasVideo ? inputPath : COVER_PATH,
                    inputPath,
                    hasVideo,
                    id
                );

                console.log('Sending combined sound sticker to', jid);
                await sendNativeSoundSticker(
                    sock,
                    jid,
                    assets.stickerBuffer,
                    assets.audioBuffer,
                    hasVideo
                );

                console.log('Done sending!');
            } catch (err) {
                console.error('Error sending sound sticker:', err);
                await sock.sendMessage(jid, {
                    text: `Error: ${err.message}`
                });
            } finally {
                safeUnlink(inputPath);
                if (assets) safeUnlink(assets.opusPath);
            }
        }
    });
}

startBot();
