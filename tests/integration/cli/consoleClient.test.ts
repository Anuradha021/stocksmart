import type { Server } from 'http';
import type { AddressInfo } from 'net';
import { Role } from '@prisma/client';
import { createApp } from '../../../src/app';
import { disconnectDatabase } from '../../../src/backend/config/database';
import { FetchApiClient } from '../../../src/cli/api/fetchApiClient';
import { CliApp } from '../../../src/cli/app';
import { createMilkProduct } from '../../helpers/catalogue';
import { resetDatabase } from '../../helpers/database';
import { daysFromToday } from '../../helpers/purchases';
import { getBatchQuantities, stockProduct } from '../../helpers/sales';
import { TEST_PASSWORD, createTestUser } from '../../helpers/users';
import { BACK, ScriptedPrompter } from '../../unit/fakes/ScriptedPrompter';
import { RecordingOutput } from '../../unit/fakes/RecordingOutput';

// These tests run the real console client against a real server on a free port, with a script
// typing the answers. They check that the screens and the REST API fit together.
let server: Server;
let apiUrl: string;

beforeAll((done) => {
  server = createApp().listen(0, () => {
    apiUrl = `http://localhost:${(server.address() as AddressInfo).port}/api`;
    done();
  });
});
beforeEach(resetDatabase);
afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  await disconnectDatabase();
});

async function runConsole(answers: ConstructorParameters<typeof ScriptedPrompter>[0]) {
  const output = new RecordingOutput();
  const prompter = new ScriptedPrompter(answers);
  await new CliApp({ api: new FetchApiClient(apiUrl), prompter, output }).run();
  return { output: output.text(), prompter };
}

const logInAs = (username: string) => [username, TEST_PASSWORD];
const EXIT = 'b';

describe('Console client', () => {
  it('lets a cashier sell 3 packets of milk with a 5% discount and prints the bill', async () => {
    await createTestUser({ username: 'cashier1', role: Role.STAFF });
    const milk = await createMilkProduct();
    await stockProduct(milk, [{ batchNumber: 'A', quantity: 20, expiresOn: daysFromToday(30) }]);

    const { output } = await runConsole([
      ...logInAs('cashier1'),
      'New Sale',
      'milk',
      'Milk 1L',
      '3',
      false,
      'Percentage',
      '5',
      'UPI',
      BACK,
      EXIT,
    ]);

    expect(output).toContain('TOTAL           Rs 171.00   (UPI)');
    expect(output).toContain('CGST            Rs 4.07');
    expect(await getBatchQuantities(milk.id)).toEqual({ A: 17 });
  });

  it('shows the reason and keeps the menu open when the stock is not enough', async () => {
    await createTestUser({ username: 'cashier1', role: Role.STAFF });
    await createMilkProduct();

    const { output, prompter } = await runConsole([
      ...logInAs('cashier1'),
      'New Sale',
      '',
      'Milk 1L',
      '3',
      false,
      'No discount',
      'CASH',
      'View Stock',
      BACK,
      EXIT,
    ]);

    expect(output).toContain('ERROR Only 0 of "Milk 1L" available, but 3 requested');
    expect(output).toContain('=== View Stock ===');
    expect(prompter.hasAnswersLeft()).toBe(false);
  });

  it('S3: makes a new user choose a password before showing the menu', async () => {
    await createTestUser({ username: 'newstaff', role: Role.STAFF, mustChangePassword: true });

    const { output, prompter } = await runConsole([...logInAs('newstaff'), 'NewPassword456', BACK, EXIT]);

    expect(output).toContain('OK Password changed');
    expect(prompter.questions).toContain('Main menu (STAFF)');
  });

  it('asks again after a wrong password', async () => {
    await createTestUser({ username: 'owner1', role: Role.OWNER });

    const { output } = await runConsole(['owner1', 'wrong-password', ...logInAs('owner1'), BACK, EXIT]);

    expect(output).toContain('ERROR Invalid username or password');
    expect(output).toContain('Welcome, owner1 (test) (OWNER)');
  });

  it('lets the owner add a category and a product, with the price shown in the list', async () => {
    await createTestUser({ username: 'owner1', role: Role.OWNER });

    const { output } = await runConsole([
      ...logInAs('owner1'),
      'Manage Products',
      'Add category',
      'Bakery',
      '5',
      true,
      'Add product',
      'BAKERY',
      'BREAD-400G',
      'Bread 400g',
      'PACKET',
      '45',
      '',
      true,
      '',
      '1',
      '5',
      'List / search products',
      'bread',
      BACK,
      BACK,
      EXIT,
    ]);

    expect(output).toContain('OK Added BREAD-400G Bread 400g');
    expect(output).toMatch(/BREAD-400G\s+Bread 400g\s+BAKERY\s+PACKET\s+Rs 45.00/);
  });

  it('lets a manager see a low-stock alert on the dashboard, acknowledge it and open the sales report', async () => {
    await createTestUser({ username: 'manager1', role: Role.MANAGER });
    const milk = await createMilkProduct();
    await stockProduct(milk, [{ batchNumber: 'A', quantity: 5, expiresOn: daysFromToday(30) }]);

    const { output } = await runConsole([
      ...logInAs('manager1'),
      'Alerts',
      'Run alert checks now',
      'Acknowledge',
      'LOW_STOCK',
      BACK,
      'Dashboard',
      'Reports',
      'Sales report',
      '',
      '',
      BACK,
      BACK,
      EXIT,
    ]);

    expect(output).toContain('OK 1 new alerts, 0 resolved');
    expect(output).toContain('OK Acknowledged: Milk 1L is low on stock: 5 PACKET left (limit 10)');
    expect(output).toContain('Low or out of stock: 1');
    expect(output).toMatch(/0 bills, Rs 0.00/);
  });
});
