// lib/webrtcDirectService.js — role-aware + resettable
let pc = null;
let dc = null;
let listeners = new Map(); // topic -> Set<handler>
let role = null; // 'A' (initiator) | 'B' (receiver) | null

function publish(topic, payload) {
  const set = listeners.get(topic);
  if (set) set.forEach(fn => fn(payload));
}

function wireDC() {
  if (!dc) return;
  dc.onopen = () => { console.log('DataChannel open'); publish('__dc-open'); };
  dc.onmessage = (e) => {
    try {
      const obj = JSON.parse(e.data);
      const set = listeners.get(obj.topic);
      if (set) set.forEach(fn => fn(obj.payload, 'peer'));
    } catch (err) { console.error('DC message parse error', err); }
  };
  dc.onerror = (e) => console.error('DC error', e);
  dc.onclose = () => console.log('DataChannel closed');
}

function ensurePC() {
  if (pc) return pc;
  pc = new RTCPeerConnection({
    iceServers: [{ urls: ['stun:stun.l.google.com:19302'] }]
  });
  pc.onicecandidate = () => { /* no trickle */ };
  pc.ondatachannel = (e) => { dc = e.channel; wireDC(); };
  pc.onconnectionstatechange = () => console.log('PC state:', pc.connectionState);
  return pc;
}

async function waitIceGatheringComplete(pc) {
  if (pc.iceGatheringState === 'complete') return;
  await new Promise(resolve => {
    const check = () => {
      if (pc.iceGatheringState === 'complete') {
        pc.removeEventListener('icegatheringstatechange', check);
        resolve();
      }
    };
    pc.addEventListener('icegatheringstatechange', check);
  });
}

export const WebRTCDirectService = {
  getRole() { return role; },

  reset(nextRole = null) {
    try { if (dc) dc.close(); } catch {}
    try { if (pc) pc.close(); } catch {}
    pc = null; dc = null; role = nextRole;
    console.log('[RTC] reset; nextRole=', nextRole);
  },

  async beginInitiator() {
    this.reset('A');
    ensurePC();
    // Initiator creates the DataChannel immediately
    dc = pc.createDataChannel('chat', { ordered: true });
    wireDC();
  },

  async beginReceiver() {
    this.reset('B');
    ensurePC();
    // Receiver waits for ondatachannel
  },

  // Backward-compat createNode (kept but role-neutral). Prefer beginInitiator/beginReceiver.
  async createNode() {
    ensurePC();
    if (!dc && role !== 'B') { // default to initiator if no explicit role set
      role = role || 'A';
      dc = pc.createDataChannel('chat', { ordered: true });
      wireDC();
    }
    return pc;
  },

  async createOffer() {
    if (role !== 'A') throw new Error('createOffer appelé côté non-initiator');
    const offer = await pc.createOffer({ offerToReceiveAudio: false, offerToReceiveVideo: false });
    await pc.setLocalDescription(offer);
    await waitIceGatheringComplete(pc);
    return btoa(JSON.stringify(pc.localDescription));
  },

  async handleOffer(offerB64) {
    // If role not set, act as receiver
    if (!role) await this.beginReceiver();
    if (role !== 'B') throw new Error('handleOffer doit être appelé côté receveur (B)');
    const remote = JSON.parse(atob(offerB64));
    ensurePC();
    await pc.setRemoteDescription(remote);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitIceGatheringComplete(pc);
    return btoa(JSON.stringify(pc.localDescription));
  },

  async applyAnswer(answerB64) {
    if (role !== 'A') throw new Error('applyAnswer doit être appelé côté initiateur (A)');
    const remote = JSON.parse(atob(answerB64));
    await pc.setRemoteDescription(remote);
  },

  async send(topic, msg) {
    if (!dc || dc.readyState !== 'open') throw new Error('Canal non ouvert');
    dc.send(JSON.stringify({ topic, payload: msg }));
  },

  on(topic, handler) {
    if (!listeners.has(topic)) listeners.set(topic, new Set());
    listeners.get(topic).add(handler);
    return () => listeners.get(topic).delete(handler);
  }
};
