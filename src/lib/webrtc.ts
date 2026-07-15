import { supabase } from "@/integrations/supabase/client";
import type { RealtimeChannel } from "@supabase/supabase-js";

export type FileMeta = { id: string; name: string; size: number; type: string };

export type MemberInfo = { id: string; name: string; role: "host" | "guest" };

export type PeerSendStatus = "sending" | "done" | "failed";

export type MeshCallbacks = {
  onMembersChange: (members: MemberInfo[]) => void;
  onAnyConnected: () => void;
  onAllDisconnected: () => void;
  onIncomingFile: (fromId: string, fromName: string, meta: FileMeta) => void;
  onFileProgress: (fromId: string, id: string, received: number) => void;
  onFileComplete: (fromId: string, id: string, blob: Blob, checksum: string, checksumOk: boolean) => void;
  onSendStart: (id: string, name: string, size: number, targetIds: string[]) => void;
  onSendPeerProgress: (id: string, peerId: string, sent: number) => void;
  onSendPeerDone: (id: string, peerId: string) => void;
  onSendPeerFailed: (id: string, peerId: string, error: string) => void;
  onSendComplete: (id: string, checksum: string) => void;
};

type CtrlMsg =
  | { t: "meta"; id: string; name: string; size: number; type: string }
  | { t: "done"; id: string; sha?: string };

// Larger chunks give a big speed boost on LAN. 256 KiB is well under the
// default 262144 SCTP message size cap negotiated by modern browsers.
const CHUNK = 256 * 1024;
const BUFFER_HIGH = 16 * 1024 * 1024; // 16 MiB backpressure threshold
const BUFFER_LOW = 1 * 1024 * 1024;

async function sha256Hex(chunks: Uint8Array[]): Promise<string> {
  const total = chunks.reduce((n, c) => n + c.byteLength, 0);
  const buf = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) { buf.set(c, o); o += c.byteLength; }
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

type RemotePeer = {
  id: string;
  name: string;
  role: "host" | "guest";
  pc: RTCPeerConnection;
  ch?: RTCDataChannel;
  incoming: Map<string, { meta: FileMeta; received: number; chunks: Uint8Array[] }>;
  currentIn: string | null;
};

export class MeshConnection {
  code: string;
  myId: string;
  myName: string;
  myRole: "host" | "guest";
  signal: RealtimeChannel;
  cbs: MeshCallbacks;
  peers: Map<string, RemotePeer> = new Map();
  private anyConnected = false;

  constructor(code: string, myId: string, myName: string, myRole: "host" | "guest", cbs: MeshCallbacks) {
    this.code = code;
    this.myId = myId;
    this.myName = myName;
    this.myRole = myRole;
    this.cbs = cbs;
    this.signal = supabase.channel(`mesh:${code}`, {
      config: { broadcast: { self: false }, presence: { key: myId } },
    });
    this.signal
      .on("broadcast", { event: "sig" }, ({ payload }) => this.onSignal(payload))
      .on("presence", { event: "sync" }, () => this.onPresenceSync())
      .on("presence", { event: "leave" }, ({ key }) => this.dropPeer(key));
  }

  async start() {
    await new Promise<void>((res) => {
      this.signal.subscribe(async (s) => {
        if (s === "SUBSCRIBED") {
          await this.signal.track({ id: this.myId, name: this.myName, role: this.myRole });
          res();
        }
      });
    });
  }

  private membersFromPresence(): MemberInfo[] {
    const state = this.signal.presenceState() as Record<string, Array<MemberInfo>>;
    const out: MemberInfo[] = [];
    for (const arr of Object.values(state)) if (arr[0]) out.push(arr[0]);
    return out;
  }

  private onPresenceSync() {
    const members = this.membersFromPresence();
    this.cbs.onMembersChange(members);
    // establish connection with new members (deterministic offerer: smaller id offers)
    for (const m of members) {
      if (m.id === this.myId) continue;
      if (!this.peers.has(m.id)) {
        this.ensurePeer(m.id, m.name, m.role);
        if (this.myId < m.id) this.makeOffer(m.id);
      }
    }
    // remove peers no longer present
    for (const id of Array.from(this.peers.keys())) {
      if (!members.find((m) => m.id === id)) this.dropPeer(id);
    }
  }

  private ensurePeer(id: string, name: string, role: "host" | "guest"): RemotePeer {
    let p = this.peers.get(id);
    if (p) return p;
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
      ],
    });
    p = { id, name, role, pc, incoming: new Map(), currentIn: null };
    this.peers.set(id, p);
    pc.onicecandidate = (e) => {
      if (e.candidate) this.sendSig({ to: id, kind: "ice", c: e.candidate });
    };
    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === "connected") {
        this.anyConnected = true;
        this.cbs.onAnyConnected();
      } else if (st === "disconnected" || st === "failed" || st === "closed") {
        this.checkAllDown();
      }
    };
    pc.ondatachannel = (e) => { this.attachChannel(p!, e.channel); };
    // if we are the offerer, we create the data channel
    if (this.myId < id) {
      const dc = pc.createDataChannel("files");
      this.attachChannel(p, dc);
    }
    return p;
  }

  private attachChannel(p: RemotePeer, dc: RTCDataChannel) {
    p.ch = dc;
    dc.binaryType = "arraybuffer";
    try { dc.bufferedAmountLowThreshold = BUFFER_LOW; } catch {}
    dc.onopen = () => { this.anyConnected = true; this.cbs.onAnyConnected(); };
    dc.onclose = () => this.checkAllDown();
    dc.onmessage = (e) => this.onData(p, e.data);
  }

  private checkAllDown() {
    const anyOpen = Array.from(this.peers.values()).some((p) => p.ch?.readyState === "open");
    if (!anyOpen && this.anyConnected) {
      this.anyConnected = false;
      this.cbs.onAllDisconnected();
    }
  }

  private dropPeer(id: string) {
    const p = this.peers.get(id);
    if (!p) return;
    try { p.ch?.close(); } catch {}
    try { p.pc.close(); } catch {}
    this.peers.delete(id);
    this.cbs.onMembersChange(this.membersFromPresence().filter((m) => m.id !== id));
    this.checkAllDown();
  }

  private async makeOffer(id: string) {
    const p = this.peers.get(id);
    if (!p) return;
    const offer = await p.pc.createOffer();
    await p.pc.setLocalDescription(offer);
    this.sendSig({ to: id, kind: "offer", sdp: offer });
  }

  private async onSignal(payload: { from: string; to: string; kind: string; sdp?: RTCSessionDescriptionInit; c?: RTCIceCandidateInit; name?: string; role?: "host" | "guest" }) {
    if (payload.to !== this.myId) return;
    const p = this.ensurePeer(payload.from, payload.name ?? "peer", payload.role ?? "guest");
    try {
      if (payload.kind === "offer" && payload.sdp) {
        await p.pc.setRemoteDescription(payload.sdp);
        const ans = await p.pc.createAnswer();
        await p.pc.setLocalDescription(ans);
        this.sendSig({ to: payload.from, kind: "answer", sdp: ans });
      } else if (payload.kind === "answer" && payload.sdp) {
        await p.pc.setRemoteDescription(payload.sdp);
      } else if (payload.kind === "ice" && payload.c) {
        await p.pc.addIceCandidate(payload.c);
      }
    } catch {}
  }

  private sendSig(msg: Record<string, unknown>) {
    try {
      this.signal.send({ type: "broadcast", event: "sig", payload: { from: this.myId, name: this.myName, role: this.myRole, ...msg } });
    } catch {}
  }

  private onData(p: RemotePeer, data: unknown) {
    if (typeof data === "string") {
      const msg = JSON.parse(data) as CtrlMsg;
      if (msg.t === "meta") {
        const meta: FileMeta = { id: msg.id, name: msg.name, size: msg.size, type: msg.type };
        p.incoming.set(msg.id, { meta, received: 0, chunks: [] });
        p.currentIn = msg.id;
        this.cbs.onIncomingFile(p.id, p.name, meta);
      } else if (msg.t === "done") {
        const rec = p.incoming.get(msg.id);
        if (rec) {
          const blob = new Blob(rec.chunks as BlobPart[], { type: rec.meta.type || "application/octet-stream" });
          sha256Hex(rec.chunks).then((sha) => {
            const ok = msg.sha ? sha === msg.sha : true;
            this.cbs.onFileComplete(p.id, msg.id, blob, sha, ok);
          });
          p.incoming.delete(msg.id);
          if (p.currentIn === msg.id) p.currentIn = null;
        }
      }
      return;
    }
    const id = p.currentIn;
    if (!id) return;
    const rec = p.incoming.get(id);
    if (!rec) return;
    const buf = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data as ArrayBufferLike);
    rec.chunks.push(buf);
    rec.received += buf.byteLength;
    this.cbs.onFileProgress(p.id, id, rec.received);
  }

  connectedCount(): number {
    return Array.from(this.peers.values()).filter((p) => p.ch?.readyState === "open").length;
  }

  async sendFile(file: File, targetIds?: string[]): Promise<string> {
    const all = Array.from(this.peers.values()).filter((p) => p.ch && p.ch.readyState === "open");
    const active = targetIds && targetIds.length > 0
      ? all.filter((p) => targetIds.includes(p.id))
      : all;
    if (active.length === 0) throw new Error("no peers connected");
    const id = crypto.randomUUID();
    this.cbs.onSendStart(id, file.name, file.size, active.map((p) => p.id));
    const meta: CtrlMsg = { t: "meta", id, name: file.name, size: file.size, type: file.type };
    // Track per-peer send state — a peer whose channel closes mid-transfer is marked failed.
    const state = new Map<string, { p: RemotePeer; sent: number; failed: boolean }>();
    for (const p of active) {
      state.set(p.id, { p, sent: 0, failed: false });
      try { p.ch!.send(JSON.stringify(meta)); } catch (e) {
        state.get(p.id)!.failed = true;
        this.cbs.onSendPeerFailed(id, p.id, (e as Error).message);
      }
    }
    const reader = file.stream().getReader();
    const sentChunks: Uint8Array[] = [];
    const waitDrain = (p: RemotePeer) => new Promise<void>((res) => {
      const dc = p.ch!;
      const handler = () => { dc.removeEventListener("bufferedamountlow", handler); res(); };
      dc.addEventListener("bufferedamountlow", handler);
      // safety timeout in case event never fires
      setTimeout(() => { dc.removeEventListener("bufferedamountlow", handler); res(); }, 500);
    });
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      let start = 0;
      while (start < value.byteLength) {
        const end = Math.min(start + CHUNK, value.byteLength);
        const slice = value.slice(start, end);
        for (const s of state.values()) {
          if (s.failed) continue;
          const dc = s.p.ch;
          if (!dc || dc.readyState !== "open") {
            s.failed = true;
            this.cbs.onSendPeerFailed(id, s.p.id, "channel closed");
            continue;
          }
          // backpressure: if this peer is too full, wait for it before pushing more
          while (dc.bufferedAmount > BUFFER_HIGH && dc.readyState === "open") {
            await waitDrain(s.p);
          }
          try {
            dc.send(slice);
            s.sent += slice.byteLength;
            this.cbs.onSendPeerProgress(id, s.p.id, s.sent);
          } catch (e) {
            s.failed = true;
            this.cbs.onSendPeerFailed(id, s.p.id, (e as Error).message);
          }
        }
        sentChunks.push(slice);
        start = end;
      }
    }
    const sha = await sha256Hex(sentChunks);
    for (const s of state.values()) {
      if (s.failed) continue;
      try {
        s.p.ch!.send(JSON.stringify({ t: "done", id, sha } satisfies CtrlMsg));
        this.cbs.onSendPeerDone(id, s.p.id);
      } catch (e) {
        s.failed = true;
        this.cbs.onSendPeerFailed(id, s.p.id, (e as Error).message);
      }
    }
    this.cbs.onSendComplete(id, sha);
    return id;
  }

  close() {
    for (const p of this.peers.values()) {
      try { p.ch?.close(); } catch {}
      try { p.pc.close(); } catch {}
    }
    this.peers.clear();
    supabase.removeChannel(this.signal);
  }
}

export function humanSize(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}