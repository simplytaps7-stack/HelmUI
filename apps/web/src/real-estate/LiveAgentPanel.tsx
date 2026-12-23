// @ts-nocheck
// M33 live voice agent: voice choices + a browser call through LiveKit (mic in, agent voice out, live transcript).
import { useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track } from 'livekit-client';
import { api } from '../api';

const VOICES = { en: ['hannah', 'diana', 'autumn', 'austin', 'daniel', 'troy'], ar: ['noura', 'lulwa', 'abdullah', 'fahad', 'sultan'] };

export default function LiveAgentPanel({ cfg, save, toast }) {
  const live = cfg?.settings?.liveAgent || {};
  const ready = cfg?.channels?.liveAgent === 'configured';
  const [f, setF] = useState(live);
  const [state, setState] = useState('idle'); // idle | connecting | live
  const [lines, setLines] = useState([]);
  const room = useRef(null), audio = useRef(null);
  useEffect(() => { setF(live); }, [JSON.stringify(live)]);
  useEffect(() => () => { room.current?.disconnect(); }, []);
  const set = (k, v) => setF({ ...f, [k]: v });

  const start = async () => {
    setState('connecting'); setLines([]);
    try {
      const s = await api.post('/v1/re/settings/live-session', {});
      const r = new Room({ adaptiveStream: true }); room.current = r;
      r.on(RoomEvent.TrackSubscribed, (t) => { if (t.kind === Track.Kind.Audio) audio.current?.appendChild(t.attach()); });
      // Final transcript segments from both sides; interim updates replace the same segment id.
      r.on(RoomEvent.TranscriptionReceived, (segs, p) => setLines((ls) => { const out = [...ls];
        for (const g of segs) { const who = p?.isAgent || p?.identity?.startsWith('agent') ? 'agent' : 'you'; const i = out.findIndex((x) => x.id === g.id);
          const row = { id: g.id, who, text: g.text }; if (i >= 0) out[i] = row; else out.push(row); } return out.slice(-30); }));
      r.on(RoomEvent.Disconnected, () => { setState('idle'); room.current = null; });
      await r.connect(s.url, s.token); await r.localParticipant.setMicrophoneEnabled(true); setState('live');
    } catch (e) { setState('idle'); room.current?.disconnect(); toast(e?.message || 'Could not start the live call.'); }
  };
  const stop = () => { room.current?.disconnect(); setState('idle'); };

  const pick = (label, k, options, on = (v) => set(k, v)) => <div className="field"><label htmlFor={`live-${k}`}>{label}</label><select id={`live-${k}`} className="input" value={f[k] || options[0][0]} onChange={(e) => on(e.target.value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>;
  return (
    <div className="hd-two" id="live-agent">
      <div className="hd-card hd-section">
        <div className="hd-head"><h3>Talk with Helm</h3><span className={`hd-pill ${ready ? 'hd-green' : ''}`}>{ready ? 'Ready' : 'Not set up yet'}</span></div>
        <p className="hd-muted">A spoken conversation, like a phone call. Helm always says it is an AI, and the words are not saved.</p>
        <div className="hd-buttons">
          {state === 'live' ? <button className="hd-danger hd-big" onClick={stop}>End the call</button>
            : <button className="hd-primary hd-big" disabled={!ready || state === 'connecting'} onClick={() => void start()}>{state === 'connecting' ? 'Connecting…' : 'Start talking'}</button>}
        </div>
        <div ref={audio} style={{ display: 'none' }} />
        <div aria-live="polite" data-testid="live-transcript" style={{ maxHeight: 320, overflowY: 'auto', marginTop: 14 }}>
          {lines.map((l) => <p key={l.id}><strong>{l.who === 'agent' ? 'Helm' : 'You'}:</strong> {l.text}</p>)}
          {!lines.length && <p className="hd-muted">{ready ? 'Press the button and speak. What you both say appears here.' : 'Voice calls need the LiveKit keys on the server. Until then, use the microphone in Chat.'}</p>}
        </div>
      </div>
      <form className="hd-card hd-section hd-form" onSubmit={(e) => { e.preventDefault(); void save({ liveAgent: { voice: f.voice, language: f.language, style: f.style, interruptions: !!f.interruptions } }, 'Your voice choices are saved.'); }}>
        <h3>Voice</h3>
        {pick('Call language', 'language', [['en', 'English'], ['ar', 'Arabic']], (v) => setF({ ...f, language: v, voice: VOICES[v][0] }))}
        {pick('Voice', 'voice', VOICES[f.language || 'en'].map((v) => [v, v[0].toUpperCase() + v.slice(1)]))}
        {pick('Style', 'style', [['warm', 'Warm and natural'], ['formal', 'Formal'], ['brief', 'Brief']])}
        <button className="hd-soft">Save</button>
      </form>
    </div>
  );
}
