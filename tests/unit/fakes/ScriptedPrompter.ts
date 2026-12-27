import { BACK_KEY, GoBack, type Choice, type IPrompter } from '../../../src/cli/ui/prompter';

export const BACK = Symbol('back');
type Answer = string | number | boolean | typeof BACK;

// Answers the console client's questions from a script, in order. A choice is picked by a piece of
// its label, so a test reads like what the user would type: 'New Sale', 'Milk', 'UPI'.
export class ScriptedPrompter implements IPrompter {
  readonly questions: string[] = [];

  constructor(private readonly answers: Answer[]) {}

  async choose<Value>(message: string, choices: Choice<Value>[]): Promise<Value> {
    const answer = this.next(message);
    if (answer === BACK) throw new GoBack();
    const choice = choices.find(({ label }) => label.includes(String(answer)));
    if (!choice) {
      const labels = choices.map(({ label }) => label).join(' | ');
      throw new Error(`Script error: no choice containing "${String(answer)}" for "${message}": ${labels}`);
    }
    return choice.value;
  }

  async askText(message: string): Promise<string> {
    return this.nextText(message);
  }

  async askOptionalText(message: string): Promise<string | undefined> {
    return (await this.nextText(message)) || undefined;
  }

  async askNumber(message: string): Promise<number> {
    return Number(await this.nextText(message));
  }

  async askOptionalNumber(message: string): Promise<number | undefined> {
    const answer = await this.nextText(message);
    return answer === '' ? undefined : Number(answer);
  }

  async askPassword(message: string): Promise<string> {
    return this.nextText(message);
  }

  async confirm(message: string): Promise<boolean> {
    return this.next(message) === true;
  }

  hasAnswersLeft(): boolean {
    return this.answers.length > 0;
  }

  private async nextText(message: string): Promise<string> {
    const answer = this.next(message);
    if (answer === BACK || answer === BACK_KEY) throw new GoBack();
    return String(answer);
  }

  private next(message: string): Answer {
    this.questions.push(message);
    const answer = this.answers.shift();
    if (answer === undefined) throw new Error(`Script error: no answer left for "${message}"`);
    return answer;
  }
}
