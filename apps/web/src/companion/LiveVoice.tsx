// @ts-nocheck
import { useEffect, useState } from 'react';
import { api } from '../api';
import LiveAgentPanel from '../real-estate/LiveAgentPanel';
import { errText } from './tabs';

export default function LiveVoice({ notify }) {
  const [cfg, setCfg] = useState(null);
  useEffect(() => { api.get('/v1/re/settings').then(setCfg).catch((e) => notify(errText(e))); }, []);
  const save = async (patch, msg = 'Saved.') => { try { setCfg(await api.patch('/v1/re/settings', patch)); notify(msg); } catch (e) { notify(errText(e)); } };
  return cfg ? <LiveAgentPanel cfg={cfg} save={save} toast={notify} /> : <p className="hd-muted">Loading…</p>;
}
