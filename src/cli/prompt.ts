import { createInterface } from 'node:readline';

export interface Prompter {
  ask(question: string): Promise<string>;
  close(): void;
}

/**
 * Asks questions on the terminal. Lines that arrive before a question is asked, as with piped
 * input, are kept for the next question. When the input ends, every later answer is empty, so a
 * script that pipes too few lines never hangs.
 */
export function createPrompter(
  input: NodeJS.ReadableStream = process.stdin,
  output: NodeJS.WritableStream = process.stdout,
): Prompter {
  const lines = createInterface({ input, output });
  const waiting: string[] = [];
  let listener: ((answer: string) => void) | undefined;
  let closed = false;
  lines.on('line', (line) => {
    if (listener) {
      const resolve = listener;
      listener = undefined;
      resolve(line);
    } else {
      waiting.push(line);
    }
  });
  lines.once('close', () => {
    closed = true;
    listener?.('');
    listener = undefined;
  });
  return {
    ask: (question) => {
      const queued = waiting.shift();
      if (queued !== undefined) return Promise.resolve(queued);
      if (closed) return Promise.resolve('');
      lines.setPrompt(question);
      lines.prompt();
      return new Promise((resolve) => {
        listener = resolve;
      });
    },
    close: () => {
      lines.close();
    },
  };
}
