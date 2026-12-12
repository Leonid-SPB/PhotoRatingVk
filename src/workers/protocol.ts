export type WorkerInboundMessage =
  | { type: 'SET_TIMER'; id: number; delayMs: number }
  | { type: 'CLEAR_TIMER'; id: number };

export type WorkerOutboundMessage = { type: 'TIMER_FIRED'; id: number };
