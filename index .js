const { default: makeWASocket, useMultiFileAuthState, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const pino = require('pino');

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('./session');
  const { version } = await fetchLatestBaileysVersion();
  
  const sock = makeWASocket({
    version,
    auth: state.auth,
    logger: pino({ level: 'silent' }),
    printQRInTerminal: true
  });

  sock.evt.on('creds.update', saveCreds);

  // ALWAYS ONLINE
  sock.evt.on('connection.update', async (update) => {
    const { connection } = update;
    if (connection === 'open') {
      await sock.sendPresenceUpdate('available');
      console.log('Online sasa');
      setInterval(async () => {
        try { await sock.sendPresenceUpdate('available'); } catch(e) {}
      }, 10000);
    }
  });

  sock.evt.on('messages.upsert', async ({ messages }) => {
    const msg = messages[0];
    if (!msg.message) return;
    
    // AUTO VIEW + LIKE STATUS
    if (msg.key.remoteJid === 'status@broadcast' && !msg.message.protocolMessage) {
      await sock.readMessages([msg.key]);
      try { await sock.sendMessage(msg.key.remoteJid, { react: { key: msg.key, text: '❤️' } }); } catch(e) {}
      return;
    }

    // ANTI-EDIT
    if (msg.message.protocolMessage && msg.message.protocolMessage.type === 0) {
      const editedMsg = msg.message.protocolMessage.editedMessage;
      if (editedMsg) {
        const newText = editedMsg.conversation || editedMsg.extendedTextMessage?.text || 'Media / Sticker';
        const fromUser = msg.message.protocolMessage.key?.remoteJid || msg.key.remoteJid;
        await sock.sendMessage(sock.user.id + '@s.whatsapp.net', { 
          text: `✏️ *MESSAGE EDITED*\n\nFrom: ${fromUser}\nNew: ${newText}` 
        });
      }
      return;
    }

    // ANTI-DELETE + ANTI-DELETE STATUS
    if (msg.message.protocolMessage && msg.message.protocolMessage.type === 14) {
      const deletedMsg = msg.message.protocolMessage.revokeMessage;
      if (deletedMsg && deletedMsg.message) {
        const isStatus = deletedMsg.key.remoteJid === 'status@broadcast';
        const deletedText = deletedMsg.message.conversation || deletedMsg.message.extendedTextMessage?.text || deletedMsg.message.imageMessage?.caption || 'Media / Photo / Video Status';
        const fromUser = deletedMsg.key.participant || deletedMsg.key.remoteJid;
        
        await sock.sendMessage(sock.user.id + '@s.whatsapp.net', { 
          text: isStatus 
            ? `🚨 *STATUS DELETED RECOVERED*\n\nFrom: ${fromUser}\nStatus: ${deletedText}` 
            : `🚨 *MESSAGE DELETED RECOVERED*\n\nFrom: ${fromUser}\nMessage: ${deletedText}` 
        });
      }
      return;
    }

    const text = msg.message.conversation || msg.message.extendedTextMessage?.text || '';
    const from = msg.key.remoteJid;
    
    console.log('New message:', text);

    if (text.toLowerCase() === 'hi' || text.toLowerCase() === 'hello') {
      await sock.sendMessage(from, { text: 'Hello! Bot yako iko online 🔥' });
    }
    if (text.toLowerCase() === 'ping') {
      await sock.sendMessage(from, { text: 'Pong! 🏓' });
    }
  });

  console.log('Bot inaanza... subiri QR code');
}

start();
