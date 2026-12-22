export function describeCurrentDevice() {
  const agent = typeof navigator === 'undefined' ? '' : navigator.userAgent;

  let browser = 'Browser';
  if (/Edg\//.test(agent)) browser = 'Edge';
  else if (/OPR\//.test(agent)) browser = 'Opera';
  else if (/Firefox\//.test(agent)) browser = 'Firefox';
  else if (/Chrome\//.test(agent)) browser = 'Chrome';
  else if (/Safari\//.test(agent)) browser = 'Safari';

  let system = 'this device';
  if (/Windows/.test(agent)) system = 'Windows';
  else if (/iPhone|iPad/.test(agent)) system = 'iOS';
  else if (/Android/.test(agent)) system = 'Android';
  else if (/Mac OS X/.test(agent)) system = 'macOS';
  else if (/Linux/.test(agent)) system = 'Linux';

  return `${browser} on ${system}`;
}