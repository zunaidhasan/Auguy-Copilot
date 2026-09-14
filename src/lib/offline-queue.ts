import type { TimelineEvent } from '@/types';

const KEY = 'auguy.offline.queue.v1';

export type QueuedAction =
  | { kind: 'photo'; missionId: string; localDataUrl: string; comment?: string }
  | { kind: 'complete'; missionId: string; comment?: string };

type Queue = QueuedAction[];

export function loadQueue(): Queue {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Queue;
  } catch {
    return [];
  }
}

function saveQueue(q: Queue) {
  localStorage.setItem(KEY, JSON.stringify(q));
}

export function enqueue(action: QueuedAction): Queue {
  const q = [...loadQueue(), action];
  saveQueue(q);
  return q;
}

export function dequeue(action: QueuedAction): Queue {
  const q = loadQueue().filter((a) => a !== action);
  saveQueue(q);
  return q;
}

export function queueSize(): number {
  return loadQueue().length;
}

/**
 * Flush pending actions through the given executor.
 * Executor receives actions one by one; on success the action is removed.
 * On failure (offline / server error) the action stays queued for the next attempt.
 */
export async function flushQueue(
  executor: (action: QueuedAction) => Promise<void>,
): Promise<{ sent: number; remaining: number }> {
  const q = loadQueue();
  let sent = 0;
  for (const action of q) {
    try {
      await executor(action);
      dequeue(action);
      sent += 1;
    } catch {
      break; // keep remaining items for next flush
    }
  }
  return { sent, remaining: queueSize() };
}
