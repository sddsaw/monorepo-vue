export type PpmuMode = 'ForceIMeasureV' | 'ForceVMeasureI' | 'HighImpedance'

export interface PpmuCircuitState {
  mode: PpmuMode
  voltage: string
  current: string
  forceCurrentRange: string
  measureCurrentRange: string
  measuredResult: string
  isReading: boolean
  clampVHi: string
  clampVLo: string
  upperRelay: boolean
  pin: string
  pinChannel: string
  dgs: string
  iHi: string
  iLo: string
  vHi: string
  vLo: string
  evalStatus: 'PASS' | 'FAIL'
}

export interface PpmuForceSetup {
  activeTab: 'ForceI' | 'ForceV'
  forceI: {
    current: string
    range: string
    vHi: string
    vLo: string
  }
  forceV: {
    voltage: string
    range: string
    iHi: string
    iLo: string
  }
}

export interface PpmuPinOption {
  pin: string
  channel: string
}
