/** 示例配置，不连接真实设备，也不代表特定厂商的内部布局。 */
export interface InstrumentCard {
  id: string
  name: string
  kind: string
  channels: number
  color: string
  description: string
  signal: string
}

export const instrumentCards: InstrumentCard[] = [
  { id: 'DIG-01', name: '数字通道板 A', kind: 'Digital', channels: 128, color: '#67c6bd', description: '提供数字激励与响应采集。板上逻辑、连接器及通道数均为演示配置。', signal: 'Pattern / Capture' },
  { id: 'DIG-02', name: '数字通道板 B', kind: 'Digital', channels: 128, color: '#67c6bd', description: '第二组数字通道，用于展示多板卡并行的模块化布局。', signal: 'Pattern / Capture' },
  { id: 'DPS-01', name: '器件电源板', kind: 'Power', channels: 32, color: '#e8b874', description: '为被测器件提供可编程电源。功率器件与散热片为结构示意。', signal: 'Force V / Measure I' },
  { id: 'PMU-01', name: '精密参数测量板', kind: 'Parametric', channels: 16, color: '#b8a0e2', description: '展示直流参数测量模块，可用于理解电压、电流激励与测量链路。', signal: 'DC Measurement' },
  { id: 'ANA-01', name: '混合信号板', kind: 'Analog', channels: 16, color: '#83b8df', description: '展示模拟激励和波形采集模块，包含信号处理和转换电路示意。', signal: 'AWG / Digitizer' },
  { id: 'RF-01', name: '射频测试板', kind: 'RF', channels: 8, color: '#db9c87', description: '展示屏蔽腔体与射频接口。模型不对应实际频率范围或测试指标。', signal: 'RF Source / Receive' },
  { id: 'CLK-01', name: '时钟同步板', kind: 'Timing', channels: 8, color: '#a9c982', description: '向示意系统分发时钟和触发信号，帮助理解板卡间的同步关系。', signal: 'Clock / Trigger' },
  { id: 'CTRL-01', name: '系统控制板', kind: 'Controller', channels: 0, color: '#91a5c4', description: '负责示意系统的控制和通信。当前页面只做三维浏览，不读写真实硬件。', signal: 'Control / Communication' },
]

export type CameraView = 'iso' | 'front' | 'top'
