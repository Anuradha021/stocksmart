export interface Choice<Value> {
  label: string;
  value: Value;
}

// Thrown when the user picks [B] Back or types "b"; the menu that opened the screen catches it.
export class GoBack extends Error {
  constructor() {
    super('Back');
    this.name = 'GoBack';
  }
}

export const BACK_KEY = 'b';
export const BACK_LABEL = '[B] Back';

// Every question the console client asks goes through this interface, so screens do not depend on
// the prompt library and tests can answer the questions from a script.
export interface IPrompter {
  /** Adds a back option at the end; choosing it throws GoBack. */
  choose<Value>(message: string, choices: Choice<Value>[], backLabel?: string): Promise<Value>;
  askText(message: string): Promise<string>;
  /** An empty answer gives undefined. */
  askOptionalText(message: string): Promise<string | undefined>;
  askNumber(message: string): Promise<number>;
  /** An empty answer gives undefined. */
  askOptionalNumber(message: string): Promise<number | undefined>;
  askPassword(message: string): Promise<string>;
  confirm(message: string, defaultAnswer?: boolean): Promise<boolean>;
}
