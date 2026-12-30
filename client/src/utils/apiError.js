export function parseApiError(err, fallback = 'Kuch galat ho gaya. Dobara koshish karein.') {
  const data = err?.response?.data;
  if (!data) {
    if (err?.code === 'ECONNABORTED' || err?.message?.includes('Network Error')) {
      return {
        summary: 'Server se connection nahi ho pa raha. Internet ya server status check karein.',
        fieldErrors: {},
      };
    }
    return { summary: err?.message || fallback, fieldErrors: {} };
  }

  const fieldErrors = {};
  const details = [];

  if (Array.isArray(data.errors) && data.errors.length > 0) {
    for (const item of data.errors) {
      const path = item.path || 'field';
      const msg = item.message || 'Invalid value';
      fieldErrors[path] = msg;
      details.push(`${path}: ${msg}`);
    }
  }

  const baseMessage = data.message || fallback;
  const summary =
    details.length > 0
      ? `${baseMessage} — ${details.join(' | ')}`
      : baseMessage;

  return { summary, fieldErrors };
}
