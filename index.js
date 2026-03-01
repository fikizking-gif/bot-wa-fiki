const { default: makeWASocket, useMultiFileAuthState } = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');
const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const port = process.env.PORT || 3000;

// Buat folder tmp
if (!fs.existsSync('./tmp')) fs.mkdirSync('./tmp');
if (!fs.existsSync('./sessions')) fs.mkdirSync('./sessions');

// Store QR code
let currentQR = null;
let botStatus = 'starting';

app.get('/', (req, res) => {
    res.send(`
    <html>
        <head>
            <title>Bot WA Bos Fiki</title>
            <style>
                body { font-family: Arial; text-align: center; padding: 50px; background: #1a1a1a; color: white; }
                .qr { margin: 20px; padding: 20px; background: white; display: inline-block; border-radius: 10px; }
                .status { color: #00ff00; }
                .warning { color: #ff0000; }
            </style>
        </head>
        <body>
            <h1>🔥 BOT WHATSAPP BOS FIKI 🔥</h1>
            <h2>Status: <span class="status">${botStatus}</span></h2>
            ${currentQR ? `<div class="qr"><pre>${currentQR}</pre></div>` : '<p>QR Code belum tersedia atau sudah discan</p>'}
            <p>Dibuat oleh RianModss untuk Bos Fiki</p>
        </body>
    </html>
    `);
});

app.listen(port, () => {
    console.log(`🖥️  Server jalan di port ${port}`);
    console.log(`📱 Buka URL: https://localhost:${port} buat liat QR`);
});

// Database spam sederhana
const spamQueue = {};

async function startBot() {
    console.log('🚀 Memulai bot Bos Fiki di Render...');
    botStatus = 'connecting';

    const { state, saveCreds } = await useMultiFileAuthState('./sessions');

    const sock = makeWASocket({
        auth: state,
        printQRInTerminal: false,
        browser: ['Bos Fiki Bot', 'Chrome', 'Render'],
        syncFullHistory: false,
        markOnlineOnConnect: false,
    });

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
            // Convert QR ke ASCII buat ditampilkan di web
            qrcode.toString(qr, { type: 'terminal', small: true }, (err, qrString) => {
                if (!err) {
                    currentQR = qrString;
                    botStatus = 'waiting_scan';
                    console.log('\n📱 QR CODE BARU TERSEDIA!');
                    console.log('🔗 Buka URL Render buat scan');
                }
            });
            
            // Tampilkan juga di terminal
            console.log('\n📱 SCAN QR CODE INI:');
            qrcode.generate(qr, { small: true });
        }

        if (connection === 'open') {
            currentQR = null;
            botStatus = 'online';
            console.log('\n✅ BOT BOS FIKI ONLINE!');
            console.log(`📱 Nomor: ${sock.user.id.split(':')[0]}`);
        }

        if (connection === 'close') {
            botStatus = 'reconnecting';
            console.log('⚠️ Koneksi putus, reconnect dalam 10 detik...');
            setTimeout(() => {
                startBot();
            }, 10000);
        }
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;

        const m = messages[0];
        if (!m.message || m.key.fromMe) return;

        const from = m.key.remoteJid;
        const body = m.message.conversation || 
                     m.message.extendedTextMessage?.text || 
                     '';

        console.log(`📨 ${from}: ${body}`);

        // MENU
        if (body === '.menu' || body === '!menu') {
            await sock.sendMessage(from, { text: `╔══════════════════════╗
║   🔥 BOT BOS FIKI 🔥  ║
╠══════════════════════╣
║ • .menu
║ • .spam [nomor] [jumlah] [pesan]
║ • .stopspam [nomor]
║ • .stopallspam
║ • .ping
║ • .status
║
║ 📍 *HOSTING: RENDER.COM*
║ 👑 BOS FIKI PUNYA
╚══════════════════════╝` });
        }

        // STATUS
        else if (body === '.status' || body === '!status') {
            const uptime = process.uptime();
            const hours = Math.floor(uptime / 3600);
            const minutes = Math.floor((uptime % 3600) / 60);
            
            await sock.sendMessage(from, { text: `📊 *STATUS BOT*
┌────────────────
│ Status: Online ✅
│ Host: Render.com
│ Uptime: ${hours} jam ${minutes} menit
│ Platform: Cloud
└────────────────` });
        }

        // SPAM
        else if (body.startsWith('.spam') || body.startsWith('!spam')) {
            const args = body.split(' ');
            if (args.length >= 3) {
                let target = args[1].replace(/[^0-9]/g, '');
                if (target.startsWith('0')) target = '62' + target.substring(1);
                if (!target.startsWith('62')) target = '62' + target;
                target = target + '@s.whatsapp.net';

                const jumlah = parseInt(args[2]) || 10;
                const teks = args.slice(3).join(' ') || 'SPAM BOS FIKI!';

                await sock.sendMessage(from, { text: `🚀 Spam ke ${args[1]} ${jumlah}x via Render.com` });

                if (spamQueue[target]) clearInterval(spamQueue[target].interval);

                let count = 0;
                const interval = setInterval(async () => {
                    if (count >= jumlah) {
                        clearInterval(interval);
                        delete spamQueue[target];
                        await sock.sendMessage(from, { text: `✅ Selesai spam ke ${args[1]}` });
                        return;
                    }
                    await sock.sendMessage(target, { text: `${teks} (${count+1}/${jumlah}) - Bos Fiki` });
                    count++;
                }, 2000);

                spamQueue[target] = { interval };
            } else {
                await sock.sendMessage(from, { text: '❌ Format: .spam 08123456789 10 Halo' });
            }
        }

        // STOP SPAM
        else if (body.startsWith('.stopspam') || body.startsWith('!stopspam')) {
            const args = body.split(' ');
            if (args.length >= 2) {
                let target = args[1].replace(/[^0-9]/g, '') + '@s.whatsapp.net';
                if (spamQueue[target]) {
                    clearInterval(spamQueue[target].interval);
                    delete spamQueue[target];
                    await sock.sendMessage(from, { text: `🛑 Spam ke ${args[1]} dihentikan` });
                }
            }
        }

        // STOP ALL SPAM
        else if (body === '.stopallspam' || body === '!stopallspam') {
            let count = 0;
            for (let target in spamQueue) {
                clearInterval(spamQueue[target].interval);
                delete spamQueue[target];
                count++;
            }
            await sock.sendMessage(from, { text: `🛑 Semua spam (${count} target) dihentikan` });
        }

        // PING
        else if (body === '.ping' || body === '!ping') {
            await sock.sendMessage(from, { text: '🏓 Pong! - Bot Render Bos Fiki' });
        }
    });
}

// Bersihin file sessions setiap 6 jam biar gak numpuk
setInterval(() => {
    const sessionsDir = './sessions';
    if (fs.existsSync(sessionsDir)) {
        const files = fs.readdirSync(sessionsDir);
        console.log(`📁 Sessions files: ${files.length}`);
    }
}, 21600000);

// Start bot
startBot().catch(err => {
    console.log('❌ Error fatal:', err);
    botStatus = 'error';
    setTimeout(() => process.exit(1), 10000);
});
