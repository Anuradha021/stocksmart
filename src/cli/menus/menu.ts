import { ApiError } from '../api/apiClient';
import type { ScreenContext } from '../screens/screenContext';
import { BACK_LABEL, GoBack } from '../ui/prompter';

export interface MenuItem {
  label: string;
  run(context: ScreenContext): Promise<void>;
}

// Shows the menu until the user goes back. A screen that fails with a server error (for example
// "not enough stock") shows the message and returns to this menu instead of closing the program.
export async function runMenu(
  context: ScreenContext,
  title: string,
  items: MenuItem[],
  backLabel = BACK_LABEL,
): Promise<void> {
  const choices = items.map((item, index) => ({ label: `${index + 1}. ${item.label}`, value: item }));
  for (;;) {
    let chosenItem: MenuItem;
    try {
      chosenItem = await context.prompter.choose(title, choices, backLabel);
    } catch (error) {
      if (error instanceof GoBack) return;
      throw error;
    }
    await runScreen(context, chosenItem);
  }
}

export function subMenu(label: string, items: MenuItem[]): MenuItem {
  return { label, run: (context) => runMenu(context, label, items) };
}

async function runScreen(context: ScreenContext, item: MenuItem): Promise<void> {
  try {
    context.output.title(item.label);
    await item.run(context);
  } catch (error) {
    if (error instanceof GoBack) return;
    if (error instanceof ApiError && !error.isSessionExpired()) {
      showApiError(context, error);
      return;
    }
    throw error;
  }
}

function showApiError(context: ScreenContext, error: ApiError): void {
  context.output.error(error.message);
  if (Array.isArray(error.details)) {
    for (const issue of error.details as { path?: string; message?: string }[]) {
      context.output.error(`  ${issue.path || 'request'}: ${issue.message}`);
    }
  }
}
