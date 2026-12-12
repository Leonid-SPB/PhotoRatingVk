/// <reference lib="webworker" />
import type { WorkerInboundMessage, WorkerOutboundMessage } from './protocol';

const activeTimers = new Map<number, ReturnType<typeof setTimeout>>();

function post(msg: WorkerOutboundMessage): void {
  self.postMessage(msg);
}

self.onmessage = (event: MessageEvent<WorkerInboundMessage>) => {
  const msg = event.data;
  switch (msg.type) {
    case 'SET_TIMER': {
      const existing = activeTimers.get(msg.id);
      if (existing !== undefined) {
        clearTimeout(existing);
      }
      const handle = setTimeout(() => {
        activeTimers.delete(msg.id);
        post({ type: 'TIMER_FIRED', id: msg.id });
      }, Math.max(0, msg.delayMs));
      activeTimers.set(msg.id, handle);
      break;
    }
    case 'CLEAR_TIMER': {
      const handle = activeTimers.get(msg.id);
      if (handle !== undefined) {
        clearTimeout(handle);
        activeTimers.delete(msg.id);
      }
      break;
    }
  }
};
