import { confirm, input, password, select } from '@inquirer/prompts';
import { BACK_KEY, BACK_LABEL, GoBack, type Choice, type IPrompter } from './prompter';

const BACK_HINT = ` (${BACK_KEY} = back)`;
const BACK_CHOICE = Symbol('back');

// Adapter: the only file that knows the inquirer library.
export class InquirerPrompter implements IPrompter {
  async choose<Value>(message: string, choices: Choice<Value>[], backLabel = BACK_LABEL): Promise<Value> {
    const answer = await select<Value | typeof BACK_CHOICE>({
      message,
      choices: [
        ...choices.map(({ label, value }) => ({ name: label, value })),
        { name: backLabel, value: BACK_CHOICE },
      ],
      pageSize: 15,
    });
    if (answer === BACK_CHOICE) throw new GoBack();
    return answer;
  }

  async askText(message: string): Promise<string> {
    const answer = await this.askOptionalText(message);
    if (answer === undefined) return this.askText(message);
    return answer;
  }

  async askOptionalText(message: string): Promise<string | undefined> {
    const answer = (await input({ message: message + BACK_HINT })).trim();
    if (answer.toLowerCase() === BACK_KEY) throw new GoBack();
    return answer === '' ? undefined : answer;
  }

  async askNumber(message: string): Promise<number> {
    const answer = await this.askOptionalNumber(message);
    if (answer === undefined) return this.askNumber(message);
    return answer;
  }

  async askOptionalNumber(message: string): Promise<number | undefined> {
    const answer = await this.askOptionalText(message);
    if (answer === undefined) return undefined;
    const number = Number(answer);
    if (Number.isFinite(number)) return number;
    console.log(`  "${answer}" is not a number, please try again.`);
    return this.askOptionalNumber(message);
  }

  askPassword(message: string): Promise<string> {
    return password({ message, mask: '*' });
  }

  confirm(message: string, defaultAnswer = false): Promise<boolean> {
    return confirm({ message, default: defaultAnswer });
  }
}
