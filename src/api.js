import { io } from 'socket.io-client';

// Read server URL from Vercel / Vite environment variables (supports server_url, VITE_SERVER_URL, VITE_API_URL)
let rawServerUrl = 
  import.meta.env.VITE_SERVER_URL ||
  import.meta.env.server_url ||
  import.meta.env.SERVER_URL ||
  import.meta.env.VITE_API_URL ||
  (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'http://localhost:5000'
    : 'https://game-server-domu.onrender.com');

// If localhost was configured with https://, safely switch to http:// (local Node does not have SSL)
if (rawServerUrl.startsWith('https://localhost') || rawServerUrl.startsWith('https://127.0.0.1')) {
  rawServerUrl = rawServerUrl.replace('https://', 'http://');
}

// Cleanly strip any trailing slash to prevent double-slash formatting
export const API_BASE = rawServerUrl.replace(/\/+$/, '');
export const WS_BASE = API_BASE;

export function getToken() {
  const token = localStorage.getItem('skillsift_admin_token') || localStorage.getItem('kahoot_admin_token') || '';
  if (!token) return '';
  const payload = decodeJwtPayload(token);
  if (!payload || (payload.exp && payload.exp * 1000 < Date.now())) {
    clearToken();
    return '';
  }
  return token;
}

export function setToken(token) {
  if (token) {
    localStorage.setItem('skillsift_admin_token', token);
  } else {
    localStorage.removeItem('skillsift_admin_token');
    localStorage.removeItem('kahoot_admin_token');
  }
}

export function clearToken() {
  localStorage.removeItem('skillsift_admin_token');
  localStorage.removeItem('kahoot_admin_token');
}

function decodeJwtPayload(token) {
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length === 3) {
      let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      while (base64.length % 4 !== 0) {
        base64 += '=';
      }
      try {
        const jsonPayload = decodeURIComponent(atob(base64).split('').map(c => {
          return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
        }).join(''));
        return JSON.parse(jsonPayload);
      } catch (innerErr) {
        return JSON.parse(atob(base64));
      }
    }
  } catch (e) {
    return null;
  }
  return null;
}

export function getUserFromToken() {
  const token = getToken();
  return decodeJwtPayload(token);
}

export async function apiFetch(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    ...options,
    headers
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.includes('/login')) {
      clearToken();
      window.location.hash = '#/login';
    }
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }

  return data;
}

// Resolve base domain for QR Codes and direct participant links (from env or window.location)
export function getBaseDomain() {
  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    return window.location.origin.replace(/\/+$/, '');
  }

  const envDomain =
    import.meta.env.VITE_DOMAIN_URL ||
    import.meta.env.VITE_CLIENT_URL ||
    import.meta.env.VITE_BASE_URL ||
    import.meta.env.CLIENT_URL;

  if (envDomain && typeof envDomain === 'string' && envDomain.startsWith('http')) {
    return envDomain.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

// Generate direct scan/join URL (e.g., https://domain/quiz_participate/123456)
export function getParticipantJoinUrl(pinOrId) {
  const base = getBaseDomain();
  return `${base}/quiz_participate/${pinOrId}`;
}

let socketInstance = null;
export function getSocket() {
  if (!socketInstance) {
    socketInstance = io(WS_BASE, {
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: 25,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 15000
    });
  } else if (!socketInstance.connected) {
    socketInstance.connect();
  }
  return socketInstance;
}

