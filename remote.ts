export type IRProtocol = 'NEC' | 'RC5' | 'RC6' | 'SIRC' | 'RAW';

export type ButtonActionRole =
  | 'power'
  | 'speed_up'
  | 'speed_down'
  | 'speed_1'
  | 'speed_2'
  | 'speed_3'
  | 'speed_4'
  | 'speed_5'
  | 'speed_6'
  | 'turbo'
  | 'smart'
  | 'oscillate'
  | 'mode'
  | 'sleep'
  | 'breeze'
  | 'eco_30w'
  | 'timer'
  | 'timer_1h'
  | 'timer_4h'
  | 'timer_8h'
  | 'light'
  | 'ionizer'
  | 'custom';

export type ButtonIconKey =
  | 'power'
  | 'plus'
  | 'minus'
  | 'wind'
  | 'rotate'
  | 'timer'
  | 'sun'
  | 'sparkles'
  | 'moon'
  | 'gauge'
  | 'zap';

export interface RemoteButtonConfig {
  id: string;
  label: string;
  role: ButtonActionRole;
  icon: ButtonIconKey;
  protocol: IRProtocol;
  hexCode: string;
  rawTimings: string;
  customFreqKhz: number | null;
  repeatCount: number;
  isCustomized: boolean;
  isCustomAdded?: boolean;
  updatedAt?: number;
}

export interface FanProfile {
  id: string;
  name: string;
  room: string;
  carrierFreqKhz: number;
  dutyCyclePct: number;
  defaultProtocol: IRProtocol;
  isFrequencyCalibrated: boolean;
  buttons: RemoteButtonConfig[];
}

export type FanMode = 'normal' | 'natural' | 'sleep' | 'smart' | 'eco30w';

export interface FanState {
  powered: boolean;
  speed: number;
  maxSpeed: number;
  turbo: boolean;
  oscillating: boolean;
  mode: FanMode;
  timerHours: number;
  lightOn: boolean;
  ionizerOn: boolean;
}

export type OutputChannel = 'visual' | 'android_bridge' | 'audio_ir' | 'web_serial';

export interface TransmissionRecord {
  id: string;
  timestamp: number;
  buttonId: string;
  buttonLabel: string;
  freqKhz: number;
  protocol: IRProtocol;
  hexCode: string;
  pulseCount: number;
  totalDurationMs: number;
  prontoHex: string;
  channel: OutputChannel;
}
