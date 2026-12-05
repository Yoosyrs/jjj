// Ciudades con coordenadas y zona horaria para calcular distancia y diferencia de hora.
// Sin servicios externos: funciona igual aunque no haya conexión a APIs de terceros.
export const CITIES = [
  { name: 'Madrid', country: 'España', lat: 40.4168, lng: -3.7038, tz: 'Europe/Madrid' },
  { name: 'Barcelona', country: 'España', lat: 41.3874, lng: 2.1686, tz: 'Europe/Madrid' },
  { name: 'Valencia', country: 'España', lat: 39.4699, lng: -0.3763, tz: 'Europe/Madrid' },
  { name: 'Sevilla', country: 'España', lat: 37.3891, lng: -5.9845, tz: 'Europe/Madrid' },
  { name: 'Bilbao', country: 'España', lat: 43.263, lng: -2.935, tz: 'Europe/Madrid' },
  { name: 'Las Palmas', country: 'España', lat: 28.1235, lng: -15.4363, tz: 'Atlantic/Canary' },
  { name: 'Lisboa', country: 'Portugal', lat: 38.7223, lng: -9.1393, tz: 'Europe/Lisbon' },
  { name: 'Ciudad de México', country: 'México', lat: 19.4326, lng: -99.1332, tz: 'America/Mexico_City' },
  { name: 'Guadalajara', country: 'México', lat: 20.6597, lng: -103.3496, tz: 'America/Mexico_City' },
  { name: 'Monterrey', country: 'México', lat: 25.6866, lng: -100.3161, tz: 'America/Monterrey' },
  { name: 'Puebla', country: 'México', lat: 19.0414, lng: -98.2063, tz: 'America/Mexico_City' },
  { name: 'Tijuana', country: 'México', lat: 32.5149, lng: -117.0382, tz: 'America/Tijuana' },
  { name: 'Bogotá', country: 'Colombia', lat: 4.711, lng: -74.0721, tz: 'America/Bogota' },
  { name: 'Medellín', country: 'Colombia', lat: 6.2442, lng: -75.5812, tz: 'America/Bogota' },
  { name: 'Cali', country: 'Colombia', lat: 3.4516, lng: -76.532, tz: 'America/Bogota' },
  { name: 'Quito', country: 'Ecuador', lat: -0.1807, lng: -78.4678, tz: 'America/Guayaquil' },
  { name: 'Guayaquil', country: 'Ecuador', lat: -2.1709, lng: -79.9224, tz: 'America/Guayaquil' },
  { name: 'Lima', country: 'Perú', lat: -12.0464, lng: -77.0428, tz: 'America/Lima' },
  { name: 'Arequipa', country: 'Perú', lat: -16.409, lng: -71.5375, tz: 'America/Lima' },
  { name: 'Santiago', country: 'Chile', lat: -33.4489, lng: -70.6693, tz: 'America/Santiago' },
  { name: 'Valparaíso', country: 'Chile', lat: -33.0472, lng: -71.6127, tz: 'America/Santiago' },
  { name: 'Buenos Aires', country: 'Argentina', lat: -34.6037, lng: -58.3816, tz: 'America/Argentina/Buenos_Aires' },
  { name: 'Córdoba', country: 'Argentina', lat: -31.4201, lng: -64.1888, tz: 'America/Argentina/Cordoba' },
  { name: 'Rosario', country: 'Argentina', lat: -32.9468, lng: -60.6393, tz: 'America/Argentina/Cordoba' },
  { name: 'Mendoza', country: 'Argentina', lat: -32.8895, lng: -68.8458, tz: 'America/Argentina/Mendoza' },
  { name: 'Montevideo', country: 'Uruguay', lat: -34.9011, lng: -56.1645, tz: 'America/Montevideo' },
  { name: 'Asunción', country: 'Paraguay', lat: -25.2637, lng: -57.5759, tz: 'America/Asuncion' },
  { name: 'La Paz', country: 'Bolivia', lat: -16.4897, lng: -68.1193, tz: 'America/La_Paz' },
  { name: 'Santa Cruz', country: 'Bolivia', lat: -17.7833, lng: -63.1821, tz: 'America/La_Paz' },
  { name: 'Caracas', country: 'Venezuela', lat: 10.4806, lng: -66.9036, tz: 'America/Caracas' },
  { name: 'Maracaibo', country: 'Venezuela', lat: 10.6544, lng: -71.6408, tz: 'America/Caracas' },
  { name: 'San José', country: 'Costa Rica', lat: 9.9281, lng: -84.0907, tz: 'America/Costa_Rica' },
  { name: 'Ciudad de Panamá', country: 'Panamá', lat: 8.9824, lng: -79.5199, tz: 'America/Panama' },
  { name: 'Ciudad de Guatemala', country: 'Guatemala', lat: 14.6349, lng: -90.5069, tz: 'America/Guatemala' },
  { name: 'San Salvador', country: 'El Salvador', lat: 13.6929, lng: -89.2182, tz: 'America/El_Salvador' },
  { name: 'Tegucigalpa', country: 'Honduras', lat: 14.0723, lng: -87.1921, tz: 'America/Tegucigalpa' },
  { name: 'Managua', country: 'Nicaragua', lat: 12.115, lng: -86.2362, tz: 'America/Managua' },
  { name: 'La Habana', country: 'Cuba', lat: 23.1136, lng: -82.3666, tz: 'America/Havana' },
  { name: 'Santo Domingo', country: 'Rep. Dominicana', lat: 18.4861, lng: -69.9312, tz: 'America/Santo_Domingo' },
  { name: 'San Juan', country: 'Puerto Rico', lat: 18.4655, lng: -66.1057, tz: 'America/Puerto_Rico' },
  { name: 'São Paulo', country: 'Brasil', lat: -23.5505, lng: -46.6333, tz: 'America/Sao_Paulo' },
  { name: 'Río de Janeiro', country: 'Brasil', lat: -22.9068, lng: -43.1729, tz: 'America/Sao_Paulo' },
  { name: 'Brasilia', country: 'Brasil', lat: -15.7939, lng: -47.8828, tz: 'America/Sao_Paulo' },
  { name: 'Salvador', country: 'Brasil', lat: -12.9777, lng: -38.5016, tz: 'America/Bahia' },
  { name: 'Fortaleza', country: 'Brasil', lat: -3.7319, lng: -38.5267, tz: 'America/Fortaleza' },
  { name: 'Porto Alegre', country: 'Brasil', lat: -30.0346, lng: -51.2177, tz: 'America/Sao_Paulo' },
  { name: 'Miami', country: 'EE. UU.', lat: 25.7617, lng: -80.1918, tz: 'America/New_York' },
  { name: 'Nueva York', country: 'EE. UU.', lat: 40.7128, lng: -74.006, tz: 'America/New_York' },
  { name: 'Chicago', country: 'EE. UU.', lat: 41.8781, lng: -87.6298, tz: 'America/Chicago' },
  { name: 'Houston', country: 'EE. UU.', lat: 29.7604, lng: -95.3698, tz: 'America/Chicago' },
  { name: 'Los Ángeles', country: 'EE. UU.', lat: 34.0522, lng: -118.2437, tz: 'America/Los_Angeles' },
  { name: 'San Francisco', country: 'EE. UU.', lat: 37.7749, lng: -122.4194, tz: 'America/Los_Angeles' },
  { name: 'Seattle', country: 'EE. UU.', lat: 47.6062, lng: -122.3321, tz: 'America/Los_Angeles' },
  { name: 'Toronto', country: 'Canadá', lat: 43.6532, lng: -79.3832, tz: 'America/Toronto' },
  { name: 'Montreal', country: 'Canadá', lat: 45.5019, lng: -73.5674, tz: 'America/Toronto' },
  { name: 'Vancouver', country: 'Canadá', lat: 49.2827, lng: -123.1207, tz: 'America/Vancouver' },
  { name: 'París', country: 'Francia', lat: 48.8566, lng: 2.3522, tz: 'Europe/Paris' },
  { name: 'Londres', country: 'Reino Unido', lat: 51.5074, lng: -0.1278, tz: 'Europe/London' },
  { name: 'Berlín', country: 'Alemania', lat: 52.52, lng: 13.405, tz: 'Europe/Berlin' },
  { name: 'Múnich', country: 'Alemania', lat: 48.1351, lng: 11.582, tz: 'Europe/Berlin' },
  { name: 'Roma', country: 'Italia', lat: 41.9028, lng: 12.4964, tz: 'Europe/Rome' },
  { name: 'Milán', country: 'Italia', lat: 45.4642, lng: 9.19, tz: 'Europe/Rome' },
  { name: 'Ámsterdam', country: 'Países Bajos', lat: 52.3676, lng: 4.9041, tz: 'Europe/Amsterdam' },
  { name: 'Bruselas', country: 'Bélgica', lat: 50.8503, lng: 4.3517, tz: 'Europe/Brussels' },
  { name: 'Zúrich', country: 'Suiza', lat: 47.3769, lng: 8.5417, tz: 'Europe/Zurich' },
  { name: 'Viena', country: 'Austria', lat: 48.2082, lng: 16.3738, tz: 'Europe/Vienna' },
  { name: 'Estocolmo', country: 'Suecia', lat: 59.3293, lng: 18.0686, tz: 'Europe/Stockholm' },
  { name: 'Oslo', country: 'Noruega', lat: 59.9139, lng: 10.7522, tz: 'Europe/Oslo' },
  { name: 'Copenhague', country: 'Dinamarca', lat: 55.6761, lng: 12.5683, tz: 'Europe/Copenhagen' },
  { name: 'Dublín', country: 'Irlanda', lat: 53.3498, lng: -6.2603, tz: 'Europe/Dublin' },
  { name: 'Varsovia', country: 'Polonia', lat: 52.2297, lng: 21.0122, tz: 'Europe/Warsaw' },
  { name: 'Praga', country: 'Chequia', lat: 50.0755, lng: 14.4378, tz: 'Europe/Prague' },
  { name: 'Atenas', country: 'Grecia', lat: 37.9838, lng: 23.7275, tz: 'Europe/Athens' },
  { name: 'Estambul', country: 'Turquía', lat: 41.0082, lng: 28.9784, tz: 'Europe/Istanbul' },
  { name: 'Dubái', country: 'Emiratos Á. U.', lat: 25.2048, lng: 55.2708, tz: 'Asia/Dubai' },
  { name: 'Tokio', country: 'Japón', lat: 35.6762, lng: 139.6503, tz: 'Asia/Tokyo' },
  { name: 'Seúl', country: 'Corea del Sur', lat: 37.5665, lng: 126.978, tz: 'Asia/Seoul' },
  { name: 'Shanghái', country: 'China', lat: 31.2304, lng: 121.4737, tz: 'Asia/Shanghai' },
  { name: 'Bangkok', country: 'Tailandia', lat: 13.7563, lng: 100.5018, tz: 'Asia/Bangkok' },
  { name: 'Singapur', country: 'Singapur', lat: 1.3521, lng: 103.8198, tz: 'Asia/Singapore' },
  { name: 'Manila', country: 'Filipinas', lat: 14.5995, lng: 120.9842, tz: 'Asia/Manila' },
  { name: 'Yakarta', country: 'Indonesia', lat: -6.2088, lng: 106.8456, tz: 'Asia/Jakarta' },
  { name: 'Sídney', country: 'Australia', lat: -33.8688, lng: 151.2093, tz: 'Australia/Sydney' },
  { name: 'Melbourne', country: 'Australia', lat: -37.8136, lng: 144.9631, tz: 'Australia/Melbourne' },
  { name: 'Auckland', country: 'Nueva Zelanda', lat: -36.8485, lng: 174.7633, tz: 'Pacific/Auckland' },
  { name: 'El Cairo', country: 'Egipto', lat: 30.0444, lng: 31.2357, tz: 'Africa/Cairo' },
  { name: 'Casablanca', country: 'Marruecos', lat: 33.5731, lng: -7.5898, tz: 'Africa/Casablanca' },
  { name: 'Lagos', country: 'Nigeria', lat: 6.5244, lng: 3.3792, tz: 'Africa/Lagos' },
  { name: 'Nairobi', country: 'Kenia', lat: -1.2921, lng: 36.8219, tz: 'Africa/Nairobi' },
  { name: 'Johannesburgo', country: 'Sudáfrica', lat: -26.2041, lng: 28.0473, tz: 'Africa/Johannesburgo' },
];

export const cityLabel = (city) => (city ? `${city.name}, ${city.country}` : '');

export function findCityByLabel(label) {
  return CITIES.find((city) => cityLabel(city) === label) || null;
}

export function distanceKm(a, b) {
  if (!a || !b) return null;
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

/** Diferencia horaria real (en horas) entre dos zonas IANA, sin librerías. */
export function hourOffset(fromTz, toTz) {
  if (!fromTz || !toTz) return null;
  try {
    const now = new Date();
    const get = (tz) => {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hour12: false,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).formatToParts(now);
      const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
      return Date.UTC(Number(map.year), Number(map.month) - 1, Number(map.day), Number(map.hour) % 24, Number(map.minute));
    };
    return Math.round((get(toTz) - get(fromTz)) / 3600000);
  } catch {
    return null;
  }
}
