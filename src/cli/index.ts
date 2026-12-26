import { FetchApiClient } from './api/fetchApiClient';
import { CliApp } from './app';
import { InquirerPrompter } from './ui/inquirerPrompter';
import { ConsoleOutput } from './ui/output';

const DEFAULT_API_URL = 'http://localhost:3000/api';
const API_URL_OPTION = '--api';

// The server address can be changed with: npm run cli -- --api http://other-host:3000/api
function readApiUrl(commandLineArguments: string[]): string {
  const optionIndex = commandLineArguments.indexOf(API_URL_OPTION);
  if (optionIndex === -1) return DEFAULT_API_URL;
  return commandLineArguments[optionIndex + 1] ?? DEFAULT_API_URL;
}

// Ctrl+C inside a question is a normal way to quit, not a crash.
function isUserQuit(error: unknown): boolean {
  return error instanceof Error && error.name === 'ExitPromptError';
}

async function main(): Promise<void> {
  const apiUrl = readApiUrl(process.argv);
  const app = new CliApp({
    api: new FetchApiClient(apiUrl),
    prompter: new InquirerPrompter(),
    output: new ConsoleOutput(),
  });
  try {
    await app.run();
  } catch (error) {
    if (!isUserQuit(error)) throw error;
  }
  console.log('Goodbye!');
}

void main();
