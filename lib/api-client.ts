export function getApiHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (typeof window !== 'undefined') {
    const customKey = localStorage.getItem('status_pulse_custom_api_key');
    if (customKey && customKey.trim().length > 5) {
      headers['x-gemini-api-key'] = customKey.trim();
    }
  }
  return headers;
}
