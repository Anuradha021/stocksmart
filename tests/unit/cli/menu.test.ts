import { ApiError } from '../../../src/cli/api/apiClient';
import { runMenu, type MenuItem } from '../../../src/cli/menus/menu';
import type { ScreenContext } from '../../../src/cli/screens/screenContext';
import { BACK, ScriptedPrompter } from '../fakes/ScriptedPrompter';
import { RecordingOutput } from '../fakes/RecordingOutput';

function buildContext(answers: ConstructorParameters<typeof ScriptedPrompter>[0]) {
  const output = new RecordingOutput();
  const prompter = new ScriptedPrompter(answers);
  return { context: { prompter, output } as unknown as ScreenContext, output, prompter };
}

function failingItem(error: Error): MenuItem {
  return {
    label: 'Sell',
    run: async () => {
      throw error;
    },
  };
}

describe('runMenu', () => {
  it('runs the chosen screen and returns when the user goes back', async () => {
    const { context, output } = buildContext(['Hello', BACK]);
    const hello: MenuItem = { label: 'Hello', run: async ({ output: screen }) => screen.info('Hi!') };

    await runMenu(context, 'Main', [hello]);

    expect(output.lines).toContain('Hi!');
  });

  it('shows a server error and keeps the menu open', async () => {
    const { context, output, prompter } = buildContext(['Sell', BACK]);
    const outOfStock = new ApiError(422, 'INSUFFICIENT_STOCK', 'Only 5 of "Milk 1L" available');

    await runMenu(context, 'Main', [failingItem(outOfStock)]);

    expect(output.lines).toContain('ERROR Only 5 of "Milk 1L" available');
    expect(prompter.hasAnswersLeft()).toBe(false);
  });

  it('shows each validation problem on its own line', async () => {
    const { context, output } = buildContext(['Sell', BACK]);
    const invalid = new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed', [
      { path: 'items.0.quantity', message: 'Must be greater than zero' },
    ]);

    await runMenu(context, 'Main', [failingItem(invalid)]);

    expect(output.lines).toContain('ERROR   items.0.quantity: Must be greater than zero');
  });

  it('passes an expired session up, so the app can ask for a new login', async () => {
    const { context } = buildContext(['Sell']);
    const expired = new ApiError(401, 'UNAUTHORIZED', 'Session expired');

    await expect(runMenu(context, 'Main', [failingItem(expired)])).rejects.toBe(expired);
  });
});
