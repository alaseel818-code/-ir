import {
  ButtonActionRole,
  ButtonIconKey,
  FanProfile,
  IRProtocol,
  RemoteButtonConfig,
} from '../types/remote';

function inferRoleAndIcon(name: string): {
  role: ButtonActionRole;
  icon: ButtonIconKey;
} {
  const lower = name.toLowerCase();
  if (lower.includes('power') || lower.includes('on/off') || lower.includes('تشغيل')) {
    return {role: 'power', icon: 'power'};
  }
  if (lower.includes('speed_up') || lower.includes('speed+') || lower.includes('plus') || lower.includes('+')) {
    return {role: 'speed_up', icon: 'plus'};
  }
  if (lower.includes('speed_down') || lower.includes('speed-') || lower.includes('minus') || lower.includes('-')) {
    return {role: 'speed_down', icon: 'minus'};
  }
  if (lower.includes('osc') || lower.includes('swing') || lower.includes('rotate') || lower.includes('تأرجح')) {
    return {role: 'oscillate', icon: 'rotate'};
  }
  if (lower.includes('timer') || lower.includes('مؤقت')) {
    return {role: 'timer', icon: 'timer'};
  }
  if (lower.includes('mode') || lower.includes('breeze') || lower.includes('sleep')) {
    return {role: 'mode', icon: 'wind'};
  }
  if (lower.includes('light') || lower.includes('lamp') || lower.includes('led')) {
    return {role: 'light', icon: 'sun'};
  }
  if (lower.includes('ion') || lower.includes('mist')) {
    return {role: 'ionizer', icon: 'sparkles'};
  }
  if (/speed\s*1|low|^1$/i.test(lower)) return {role: 'speed_1', icon: 'gauge'};
  if (/speed\s*2|med|^2$/i.test(lower)) return {role: 'speed_2', icon: 'gauge'};
  if (/speed\s*3|high|^3$/i.test(lower)) return {role: 'speed_3', icon: 'gauge'};
  if (/speed\s*4|turbo|^4$/i.test(lower)) return {role: 'speed_4', icon: 'zap'};
  return {role: 'custom', icon: 'zap'};
}

function mapFlipperProtocol(proto: string): IRProtocol {
  const p = proto.toUpperCase();
  if (p.includes('NEC')) return 'NEC';
  if (p === 'RC5' || p === 'RC5X') return 'RC5';
  if (p === 'RC6') return 'RC6';
  if (p.includes('SIRC') || p.includes('SONY')) return 'SIRC';
  return 'NEC';
}

function parseHexBytesTo32Bit(addressStr: string, commandStr: string): string {
  const addrBytes = addressStr
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((b) => Number.parseInt(b, 16) & 0xff);
  const cmdBytes = commandStr
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((b) => Number.parseInt(b, 16) & 0xff);

  const b0 = addrBytes[0] ?? 0x00;
  const b1 = addrBytes[1] ?? (~b0 & 0xff);
  const b2 = cmdBytes[0] ?? 0x00;
  const b3 = cmdBytes[1] ?? (~b2 & 0xff);

  const combined = ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0;
  return '0x' + combined.toString(16).toUpperCase().padStart(8, '0');
}

/**
 * Parses a standard Flipper Zero IRDB `.ir` file into a FanProfile ready for the remote.
 */
export function parseFlipperIrFile(
  content: string,
  fileName = 'ملف IRDB مستورد'
): FanProfile {
  const blocks = content.split(/^#\s*$/m);
  const buttons: RemoteButtonConfig[] = [];
  let detectedFreqKhz = 38.0;
  let detectedProtocol: IRProtocol = 'NEC';

  for (const block of blocks) {
    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#') && !l.startsWith('Filetype:') && !l.startsWith('Version:'));

    if (lines.length === 0) continue;

    const record: Record<string, string> = {};
    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0) {
        const key = line.slice(0, colonIdx).trim().toLowerCase();
        const val = line.slice(colonIdx + 1).trim();
        record[key] = val;
      }
    }

    if (!record.name) continue;
    const {role, icon} = inferRoleAndIcon(record.name);

    if (record.type === 'raw' && record.data) {
      const freqHz = Number.parseInt(record.frequency || '38000', 10);
      const freqKhz = Number.isNaN(freqHz)
        ? 38.0
        : Math.max(20, Math.min(60, Math.round((freqHz / 1000) * 10) / 10));
      detectedFreqKhz = freqKhz;
      detectedProtocol = 'RAW';

      const timings = record.data
        .split(/\s+/)
        .map((n) => Number.parseInt(n, 10))
        .filter((n) => !Number.isNaN(n) && n > 0)
        .join(', ');

      buttons.push({
        id: `ir-raw-${buttons.length}-${Date.now()}`,
        label: record.name,
        role,
        icon,
        protocol: 'RAW',
        hexCode: '0x00000000',
        rawTimings: timings || '9000, 4500, 560, 560',
        customFreqKhz: freqKhz,
        repeatCount: 1,
        isCustomized: true,
        isCustomAdded: true,
      });
    } else if (record.type === 'parsed' && record.protocol) {
      const proto = mapFlipperProtocol(record.protocol);
      detectedProtocol = proto;
      const hex = parseHexBytesTo32Bit(
        record.address || '00 00 00 00',
        record.command || '00 00 00 00'
      );

      buttons.push({
        id: `ir-parsed-${buttons.length}-${Date.now()}`,
        label: record.name,
        role,
        icon,
        protocol: proto,
        hexCode: hex,
        rawTimings: '9000, 4500, 560, 560, 560, 1690, 560, 560',
        customFreqKhz: null,
        repeatCount: 1,
        isCustomized: true,
        isCustomAdded: buttons.length >= 10,
      });
    }
  }

  if (buttons.length === 0) {
    throw new Error('لم يتم العثور على أزرار أو أكواد IR صالحة داخل الملف.');
  }

  return {
    id: `fan-irdb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: fileName.replace(/\.ir$/i, ''),
    room: 'مستورد من IRDB',
    carrierFreqKhz: detectedFreqKhz,
    dutyCyclePct: 33,
    defaultProtocol: detectedProtocol,
    isFrequencyCalibrated: false,
    buttons,
  };
}
