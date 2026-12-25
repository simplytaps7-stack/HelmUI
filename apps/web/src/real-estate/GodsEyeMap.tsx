// NOT USED: old real-estate page, not part of the tax app or its build. Listings are invented samples; replace the Unsplash photos before any use.
// @ts-nocheck
// M31 broker god's-eye map: live portfolio map on the broker Overview (properties, hot leads, today's viewings, deal value heat, attention).
import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { api } from '../api';

type Layer = 'properties' | 'leads' | 'viewings' | 'deals' | 'attention';
const LAYERS: [Layer, string, string][] = [
  ['properties', 'Properties', '#2f7d5b'], ['leads', 'Leads (dark = hot)', '#6e4a7e'], ['viewings', "Viewings", '#d08a2e'], ['deals', 'Deal value heat', '#c9a7d8'], ['attention', 'Needs attention', '#b5543f'],
];
const REFRESH_MS = 20_000; // shortcut: polls every 20 s; switch to an SSE event stream if the map needs sub-second updates.
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[c]);
const aed = (n: number) => `AED ${Math.round(n).toLocaleString('en-US')}`;
const fc = (xs: any[], props: (x: any) => any) => ({ type: 'FeatureCollection', features: xs.map((x) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [x.lng, x.lat] }, properties: props(x) })) });

export default function GodsEyeMap() {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);
  const fitted = useRef(false);
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [f, setF] = useState({ stage: 'open', owner: 'all', sla: 'all', days: 1 });
  const [on, setOn] = useState<Record<Layer, boolean>>({ properties: true, leads: true, viewings: true, deals: true, attention: true });
  const [base, setBase] = useState<'plain' | 'street' | 'satellite'>('plain');
  const [ready, setReady] = useState(false);

  // data: initial + every 20 s + on filter change
  useEffect(() => {
    let live = true;
    const load = () => api.get<any>(`/v1/re/analytics/map?${new URLSearchParams(Object.entries(f).map(([k, v]) => [k, String(v)]))}`)
      .then((d) => { if (live) { setData(d); setErr(''); } }).catch((e: any) => live && setErr(e?.message || 'Map data unavailable'));
    void load(); const t = setInterval(load, REFRESH_MS); const vis = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', vis);
    return () => { live = false; clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, [f.stage, f.owner, f.sla, f.days]);

  // map: created once the first payload says which tile sources exist
  useEffect(() => {
    if (!data || map.current || !box.current) return;
    const sources: any = {}, layers: any[] = [{ id: 'bg', type: 'background', paint: { 'background-color': '#eef1f4' } }];
    if (data.map.tileUrl) { sources.street = { type: 'raster', tiles: [data.map.tileUrl], tileSize: 256, attribution: data.map.attribution }; layers.push({ id: 'street', type: 'raster', source: 'street', layout: { visibility: 'none' } }); }
    if (data.map.satelliteUrl) { sources.satellite = { type: 'raster', tiles: [data.map.satelliteUrl], tileSize: 256 }; layers.push({ id: 'satellite', type: 'raster', source: 'satellite', layout: { visibility: 'none' } }); }
    const m = new maplibregl.Map({ container: box.current, style: { version: 8, sources, layers }, center: [55.22, 25.12], zoom: 10, attributionControl: { compact: true }, dragRotate: false });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.touchZoomRotate.disableRotation();
    m.on('load', () => {
      const empty = { type: 'FeatureCollection', features: [] } as any;
      for (const s of ['properties', 'leads', 'viewings', 'deals']) m.addSource(s, { type: 'geojson', data: empty });
      m.addLayer({ id: 'deals', type: 'heatmap', source: 'deals', paint: { 'heatmap-weight': ['get', 'w'], 'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 9, 25, 14, 60], 'heatmap-opacity': 0.55,
        'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(201,167,216,0)', 0.3, '#e3cfee', 0.7, '#b98bcf', 1, '#6e4a7e'] } });
      m.addLayer({ id: 'properties', type: 'circle', source: 'properties', paint: { 'circle-radius': 6, 'circle-color': ['case', ['get', 'available'], '#2f7d5b', '#8c8494'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
      m.addLayer({ id: 'attention', type: 'circle', source: 'leads', filter: ['get', 'attention'], paint: { 'circle-radius': 13, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#b5543f', 'circle-stroke-width': 2.5 } });
      m.addLayer({ id: 'leads', type: 'circle', source: 'leads', paint: { 'circle-radius': ['interpolate', ['linear'], ['get', 'score'], 0, 5, 100, 10], 'circle-color': ['case', ['get', 'hot'], '#6e4a7e', '#c9a7d8'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
      m.addLayer({ id: 'viewings', type: 'circle', source: 'viewings', paint: { 'circle-radius': 8, 'circle-color': '#d08a2e', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
      for (const id of ['properties', 'leads', 'viewings', 'attention']) {
        m.on('click', id, (e: any) => { const p = e.features[0].properties; new maplibregl.Popup({ closeButton: false, maxWidth: '240px' }).setLngLat(e.lngLat).setHTML(`<b>${esc(p.title)}</b><br/><span style="color:#6b6470">${esc(p.detail)}</span>`).addTo(m); });
        m.on('mouseenter', id, () => { m.getCanvas().style.cursor = 'pointer'; }); m.on('mouseleave', id, () => { m.getCanvas().style.cursor = ''; });
      }
      setReady(true);
    });
    map.current = m;
    return () => { m.remove(); map.current = null; setReady(false); };
  }, [!!data]);

  // data -> sources, area labels, first fit
  useEffect(() => {
    const m = map.current; if (!m || !ready || !data) return;
    const L = data.layers, maxV = Math.max(1, ...L.deals.map((d: any) => d.valueAed || 0));
    (m.getSource('properties') as any).setData(fc(L.properties, (p) => ({ title: p.title, available: p.status === 'available', detail: `${p.area} · ${p.status}${p.priceAed ? ` · ${aed(p.priceAed)}` : ''}` })));
    (m.getSource('leads') as any).setData(fc(L.leads, (l) => ({ title: l.name, hot: !!l.hot, score: l.score ?? 0, attention: !!l.attention,
      detail: `${l.stage} · score ${l.score ?? '-'} · ${l.owner}${l.attention === 'sla_breached' ? ' · first reply overdue' : l.attention === 'follow_up_overdue' ? ' · follow-up overdue' : ''}${l.nextAction ? ` · next: ${l.nextAction}` : ''}` })));
    (m.getSource('viewings') as any).setData(fc(L.viewings, (v) => ({ title: v.title, detail: new Date(v.startAt).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: data.timezone }) })));
    (m.getSource('deals') as any).setData(fc(L.deals, (d) => ({ w: 0.2 + 0.8 * (d.valueAed || 0) / maxV })));
    markers.current.forEach((k) => k.remove());
    markers.current = data.areas.map((a: any) => { const el = document.createElement('div'); el.textContent = a.area; el.style.cssText = 'font:600 10px/1 system-ui,sans-serif;color:#4b3553;background:rgba(255,255,255,.85);padding:3px 6px;border-radius:8px;pointer-events:none;white-space:nowrap'; return new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -16] }).setLngLat([a.lng, a.lat]).addTo(m); });
    if (!fitted.current) { const pts = [...data.areas, ...L.leads, ...L.viewings]; if (pts.length) { const b = new maplibregl.LngLatBounds(); pts.forEach((p: any) => b.extend([p.lng, p.lat])); m.fitBounds(b, { padding: 60, maxZoom: 13, duration: 0 }); fitted.current = true; } }
  }, [data, ready]);

  // layer toggles + basemap
  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    for (const [id] of LAYERS) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', on[id] ? 'visible' : 'none');
    for (const b of ['street', 'satellite']) if (m.getLayer(b)) m.setLayoutProperty(b, 'visibility', base === b ? 'visible' : 'none');
  }, [on, base, ready]);

  const c = data?.counts, off = data ? data.unplaced.leads + data.unplaced.properties + data.unplaced.viewings : 0;
  const sel = { border: '1px solid #e3dbe4', borderRadius: 10, padding: '5px 8px', fontSize: 11, background: '#fff', maxWidth: 150 };
  return <div className="panel" id="gods-eye-map" style={{ marginBottom: 18 }}>
    <div className="panel-top"><h2 className="panel-title">God's-eye portfolio map</h2>
      <span className="pill green" aria-live="polite">{err ? 'Offline' : data ? `Live · ${new Date(data.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : 'Loading…'}</span></div>
    {c && <p style={{ fontSize: 11, color: '#6b6470', margin: '0 0 10px' }}>{c.properties} properties · {c.leads} leads ({c.hotLeads} hot) · {c.attention} need attention · {c.viewings} viewing{c.viewings === 1 ? '' : 's'} · {c.openDeals} open deals · {aed(c.dealValueAed)} pipeline</p>}
    <div className="row" style={{ flexWrap: 'wrap', gap: 6, justifyContent: 'flex-start', marginBottom: 8 }}>
      {LAYERS.map(([id, label, col]) => <button key={id} aria-pressed={on[id]} className={'pill ' + (on[id] ? 'purple' : '')} style={{ cursor: 'pointer', border: '1px solid #e3dbe4', opacity: on[id] ? 1 : 0.55 }} onClick={() => setOn({ ...on, [id]: !on[id] })}>
        <span aria-hidden style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 8, background: col, marginRight: 5 }} />{id === 'viewings' ? (f.days === 1 ? "Today's viewings" : `Viewings (${f.days} days)`) : label}</button>)}
    </div>
    <div className="row" style={{ flexWrap: 'wrap', gap: 6, justifyContent: 'flex-start', marginBottom: 10 }}>
      <label style={{ fontSize: 11 }}>Stage <select aria-label="Stage filter" style={sel} value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })}>{['open', 'all', 'new', 'contacting', 'contacted', 'qualified', 'nurturing', 'viewing', 'offer', 'closing'].map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
      <label style={{ fontSize: 11 }}>Owner <select aria-label="Owner filter" style={sel} value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })}><option value="all">everyone</option><option value="unassigned">unassigned</option>{(data?.owners || []).map((o: any) => <option key={o.userId} value={o.userId}>{o.name}</option>)}</select></label>
      <label style={{ fontSize: 11 }}>SLA <select aria-label="SLA filter" style={sel} value={f.sla} onChange={(e) => setF({ ...f, sla: e.target.value })}><option value="all">all</option><option value="breached">breached only</option></select></label>
      <label style={{ fontSize: 11 }}>Viewings <select aria-label="Viewing date filter" style={sel} value={f.days} onChange={(e) => setF({ ...f, days: Number(e.target.value) })}><option value={1}>today</option><option value={7}>next 7 days</option><option value={30}>next 30 days</option></select></label>
      <label style={{ fontSize: 11 }}>Map <select aria-label="Base map" style={sel} value={base} onChange={(e) => setBase(e.target.value as any)}><option value="plain">plain</option><option value="street" disabled={!data?.map.tileUrl}>street{data?.map.tileUrl ? '' : ' (needs tiles)'}</option><option value="satellite" disabled={!data?.map.satelliteUrl}>satellite{data?.map.satelliteUrl ? '' : ' (needs tiles)'}</option></select></label>
    </div>
    <div ref={box} role="region" aria-label="Broker portfolio map: drag to move, scroll or pinch to zoom, click a dot for details" style={{ height: 380, borderRadius: 14, overflow: 'hidden', border: '1px solid #e3dbe4' }} />
    {err && <p style={{ fontSize: 11, color: '#b5543f', margin: '8px 0 0' }}>{err}</p>}
    {off > 0 && <p style={{ fontSize: 10, color: '#8a808d', margin: '8px 0 0' }}>{off} record{off === 1 ? '' : 's'} not on the map: no known Dubai area in the listing or lead details.</p>}
  </div>;
}
