import { createInterface } from 'node:readline';
import type { Interface } from 'node:readline';

export interface StdinPrompt {
  prompt(message: string): Promise<string>;
  close(): void;
}

/** Read answers from standard input, one line at a time. End of input returns an empty line. */
export function createStdinPrompt(onPrompt?: (message: string) => void): StdinPrompt {
  let reader: Interface | null = null;
  let closed = false;
  const lines: string[] = [];
  const waiters: Array<(line: string) => void> = [];

  const ensureReader = () => {
    if (reader !== null) return;
    reader = createInterface({ input: process.stdin, crlfDelay: Infinity });
    reader.on('line', (line) => {
      const waiter = waiters.shift();
      if (waiter) waiter(line);
      else lines.push(line);
    });
    reader.on('close', () => {
      closed = true;
      while (waiters.length > 0) waiters.shift()!('');
    });
  };

  return {
    async prompt(message: string): Promise<string> {
      onPrompt?.(String(message ?? ''));
      ensureReader();
      if (lines.length > 0) return lines.shift()!;
      if (closed) return '';
      return new Promise<string>((resolve) => waiters.push(resolve));
    },
    close() {
      if (reader === null) return;
      const current = reader;
      reader = null;
      current.close();
    },
  };
}
