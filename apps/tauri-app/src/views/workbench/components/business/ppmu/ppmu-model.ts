import type { PpmuPinOption } from './ppmu.types'
import { isObject } from '@/core/table-columns'

export const PPMU_CURRENT_RANGES = [
  '200.00 n',
  '2.0000 µ',
  '20.000 µ',
  '200.00 µ',
  '2.0000 m',
  '20.000 m',
  '200.00 m',
  '1.0000',
  '2.0000',
]

export const PPMU_VOLTAGE_RANGES = ['200.00 m', '2.0000', '6.0000', '20.000', '60.000', '100.00']

export const DEFAULT_PPMU_PINS: PpmuPinOption[] = [
  { pin: 'dir', channel: '16.ab422 (16.ch10)' },
  { pin: 'vcc', channel: '16.ab423 (16.ch11)' },
  { pin: 'vdd', channel: '16.ab424 (16.ch12)' },
  { pin: 'clk', channel: '16.ab425 (16.ch13)' },
]

/** 从工程的 channelmap 中提取管脚与站点通道，若无则回退默认列表。 */
export function readPpmuPinOptions(rawJson: unknown): PpmuPinOption[] {
  if (isObject(rawJson) && Array.isArray(rawJson.definitions)) {
    for (const def of rawJson.definitions) {
      if (!isObject(def) || String(def.type ?? '').toLowerCase() !== 'channelmap')
        continue
      const content = isObject(def.content) ? def.content : {}
      const rows = Array.isArray(content.data) ? content.data : []
      const options = rows
        .filter(isObject)
        .filter(row => typeof row.pinName === 'string' && row.pinName.trim())
        .slice(0, 40)
        .map(row => ({
          pin: String(row.pinName).trim(),
          channel: String(row.site_0 ?? row.site_1 ?? '—').trim() || '—',
        }))
      if (options.length)
        return options
    }
  }
  return DEFAULT_PPMU_PINS
}
