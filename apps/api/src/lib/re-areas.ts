// M28 broker map: approximate centres of common Dubai communities, so listings can be placed on a map without a geocoding service.
// shortcut: static table, Dubai only; add a geocoder (or lat/lng on properties) for other cities.
const AREAS: [string[], number, number][] = [
  [["dubai marina", "marina"], 25.0805, 55.1403], [["jbr", "jumeirah beach residence"], 25.0781, 55.1330], [["downtown"], 25.1972, 55.2744],
  [["business bay"], 25.1850, 55.2650], [["palm jumeirah", "the palm"], 25.1124, 55.1390], [["dubai hills"], 25.1050, 55.2440],
  [["arabian ranches"], 25.0530, 55.2680], [["jvc", "jumeirah village circle"], 25.0600, 55.2100], [["jlt", "jumeirah lake towers"], 25.0690, 55.1450],
  [["dubai harbour", "emaar beachfront"], 25.0930, 55.1420], [["difc"], 25.2110, 55.2800], [["city walk"], 25.2070, 55.2610],
  [["al barsha", "barsha"], 25.1120, 55.1960], [["damac hills"], 25.0250, 55.2500], [["mirdif"], 25.2180, 55.4200],
  [["creek harbour", "dubai creek"], 25.2000, 55.3450], [["meydan"], 25.1600, 55.3000], [["mbr city", "mohammed bin rashid city"], 25.1700, 55.3200],
  [["dubai south"], 24.9000, 55.1700], [["motor city"], 25.0450, 55.2350], [["sports city"], 25.0380, 55.2200], [["town square"], 25.0080, 55.2950],
  [["al furjan", "furjan"], 25.0270, 55.1500], [["discovery gardens"], 25.0400, 55.1400], [["international city"], 25.1640, 55.4100],
  [["silicon oasis"], 25.1200, 55.3800], [["bluewaters"], 25.0800, 55.1200], [["tilal al ghaf"], 25.0500, 55.2300], [["jumeirah"], 25.2050, 55.2420],
];
export function areaPoint(area: string): { lat: number; lng: number } | null {
  const a = area.toLowerCase(); const hit = AREAS.find(([names]) => names.some((n) => a.includes(n)));
  return hit ? { lat: hit[1], lng: hit[2] } : null;
}
