// NOT USED: old real-estate page, not part of the tax app or its build. Listings are invented samples; replace the Unsplash photos before any use.
// @ts-nocheck
// M33 live voice agent: persona settings + a browser test call through LiveKit (mic in, agent voice out, live transcript).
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

  const field = (label, el) => <label style={{ display: 'block', fontSize: 11, marginBottom: 8 }}><b>{label}</b><div style={{ marginTop: 4 }}>{el}</div></label>;
  return (
    <div className="panel" id="live-agent" style={{ gridColumn: '1 / -1' }}>
      <div className="panel-top"><h2 className="panel-title">Live voice agent</h2><span className="pill">{ready ? 'Ready' : 'Needs LiveKit keys'}</span></div>
      <p style={{ fontSize: 11, color: '#777', margin: '0 0 12px' }}>Talks with callers in real time: answers questions, finds listings, and hands over to a person when asked. It always says it is an AI.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 12 }}>
        <div>
          {field('Agent name', <input className="search" style={{ width: '100%' }} aria-label="Agent name" value={f.name || ''} onChange={(e) => set('name', e.target.value)} />)}
          {field('Language', <select aria-label="Language" value={f.language || 'en'} onChange={(e) => setF({ ...f, language: e.target.value, voice: VOICES[e.target.value][0] })}><option value="en">English</option><option value="ar">Arabic (Gulf)</option></select>)}
          {field('Voice', <select aria-label="Voice" value={f.voice || ''} onChange={(e) => set('voice', e.target.value)}>{VOICES[f.language || 'en'].map((v) => <option key={v} value={v}>{v}</option>)}</select>)}
          {field('Style', <select aria-label="Style" value={f.style || 'warm'} onChange={(e) => set('style', e.target.value)}><option value="warm">Warm and natural</option><option value="formal">Formal</option><option value="brief">Brief</option></select>)}
        </div>
        <div>
          {field('Greeting', <textarea className="search" rows={3} style={{ width: '100%' }} aria-label="Greeting" value={f.greeting || ''} onChange={(e) => set('greeting', e.target.value)} />)}
          {field('Handover line', <input className="search" style={{ width: '100%' }} aria-label="Handover line" value={f.handoffMessage || ''} onChange={(e) => set('handoffMessage', e.target.value)} />)}
          {field('Max call length (minutes)', <input className="search" type="number" min={1} max={30} style={{ width: 90 }} aria-label="Max call length" value={f.maxMinutes || 10} onChange={(e) => set('maxMinutes', Number(e.target.value))} />)}
          <div className="row" style={{ fontSize: 11 }}><b>Caller can interrupt the agent</b><button className="btn light" role="switch" aria-checked={!!f.interruptions} onClick={() => set('interruptions', !f.interruptions)}>{f.interruptions ? 'On' : 'Off'}</button></div>
        </div>
        <div>
          <b style={{ fontSize: 11 }}>Test call</b>
          <div className="actions" style={{ margin: '8px 0' }}>
            {state === 'live' ? <button className="btn light" onClick={stop}>End call</button>
              : <button className="btn" disabled={!ready || state === 'connecting'} onClick={() => void start()}>{state === 'connecting' ? 'Connecting…' : 'Start live call'}</button>}
          </div>
          <div ref={audio} style={{ display: 'none' }} />
          <div aria-live="polite" data-testid="live-transcript" style={{ fontSize: 11, maxHeight: 180, overflowY: 'auto', background: '#f7f4f9', borderRadius: 8, padding: 8, minHeight: 60 }}>
            {lines.length ? lines.map((l) => <div key={l.id}><b>{l.who === 'agent' ? (f.name || 'Agent') : 'You'}:</b> {l.text}</div>) : <span style={{ color: '#999' }}>{ready ? 'Start a call and speak; the transcript appears here.' : 'Add LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET to enable calls.'}</span>}
          </div>
        </div>
      </div>
      <div className="actions" style={{ marginTop: 12 }}><button className="btn light" onClick={() => void save({ liveAgent: { name: f.name, voice: f.voice, language: f.language, style: f.style, greeting: f.greeting, interruptions: !!f.interruptions, maxMinutes: f.maxMinutes, handoffMessage: f.handoffMessage } }, 'Live agent saved.')}>Save live agent</button></div>
    </div>
  );
}
