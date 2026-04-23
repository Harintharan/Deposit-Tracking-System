import prisma from '../src/db/prisma.client';
import { pollOnce, loadConfig, WorkerConfig } from '../src/worker/outbox.worker';
import request from 'supertest';
import app from '../src/server';


jest.mock('../src/dispatcher', () => ({
  dispatcher: { dispatch: jest.fn() },
}));
import { dispatcher } from '../src/dispatcher';
const mockDispatch = dispatcher.dispatch as jest.Mock;


const TEST_CONFIG: WorkerConfig = {
  ...loadConfig(),
  maxRetries:     2,
  backoffBaseSec: 60,
  jitterMaxMs:    0,
};


async function makeRetryEligible(id: number) {
  await prisma.outbox.update({
    where: { id },
    data: { nextRetryAt: new Date() },
  });
}


async function seedEvent(wallet: string, tx: string) {
  return prisma.outbox.create({
    data: {
      eventType:  'DEPOSIT_RECEIVED',
      payload:    { wallet_address: wallet, transaction_hash: tx, amount: 1.0 },
      status:     'PENDING',
      retryCount: 0,
    },
  });
}



beforeEach(() => mockDispatch.mockReset()); // reset mock only — no DB wipe

afterAll(async () => { await prisma.$disconnect(); });

// ═══════════════════════════════════════════════════════════════════════
// RETRY LOGIC — 5 distinct scenarios, each with its own unique tx hash
// After tests run, pgAdmin (port 5434) shows all 5 rows with different
// status + retryCount values — proving each path works correctly.
// ═══════════════════════════════════════════════════════════════════════

describe('Outbox worker — retry logic', () => {

  // Row 1 in pgAdmin: status=DONE, retryCount=0
  it('DONE retryCount=0 — dispatch succeeds first time', async () => {
    mockDispatch.mockResolvedValueOnce(undefined);
    const event = await seedEvent('0xRetryWallet_Success', '0xRetryTx_Success');
    await pollOnce(TEST_CONFIG);

    const row = await prisma.outbox.findUniqueOrThrow({ where: { id: event.id } });
    expect(row.status).toBe('DONE');
    expect(row.retryCount).toBe(0);
  });

  // Row 2 in pgAdmin: status=PENDING, retryCount=1
  it('PENDING retryCount=1 — first dispatch fails, retry scheduled', async () => {
    mockDispatch.mockRejectedValueOnce(new Error('Network error'));
    const event = await seedEvent('0xRetryWallet_Fail1', '0xRetryTx_Fail1');
    await pollOnce(TEST_CONFIG);

    const row = await prisma.outbox.findUniqueOrThrow({ where: { id: event.id } });
    expect(row.status).toBe('PENDING');
    expect(row.retryCount).toBe(1);
    expect(row.nextRetryAt).not.toBeNull();
  });

  // Row 3 in pgAdmin: status=PENDING, retryCount=2
  it('PENDING retryCount=2 — two failures, retry scheduled again', async () => {
    mockDispatch
      .mockRejectedValueOnce(new Error('fail 1'))
      .mockRejectedValueOnce(new Error('fail 2'));
    const event = await seedEvent('0xRetryWallet_Fail2', '0xRetryTx_Fail2');

    await pollOnce(TEST_CONFIG);             // attempt 1 → retryCount=1
    await makeRetryEligible(event.id);       // advance time → eligible again
    await pollOnce(TEST_CONFIG);             // attempt 2 → retryCount=2

    const row = await prisma.outbox.findUniqueOrThrow({ where: { id: event.id } });
    expect(row.status).toBe('PENDING');
    expect(row.retryCount).toBe(2);
  });

  // Row 4 in pgAdmin: status=FAILED, retryCount=3
  it('FAILED retryCount=3 — dead-lettered after maxRetries exhausted', async () => {
    mockDispatch.mockRejectedValue(new Error('always fails'));
    const event = await seedEvent('0xRetryWallet_Dead', '0xRetryTx_Dead');

    await pollOnce(TEST_CONFIG);             // attempt 1 → retryCount=1
    await makeRetryEligible(event.id);
    await pollOnce(TEST_CONFIG);             // attempt 2 → retryCount=2
    await makeRetryEligible(event.id);
    await pollOnce(TEST_CONFIG);             // attempt 3 → FAILED

    const row = await prisma.outbox.findUniqueOrThrow({ where: { id: event.id } });
    expect(row.status).toBe('FAILED');
    expect(row.retryCount).toBe(3);
  });

  // Row 5 in pgAdmin: status=DONE, retryCount=1
  it('DONE retryCount=1 — failed once then recovered', async () => {
    mockDispatch
      .mockRejectedValueOnce(new Error('temporary error'))
      .mockResolvedValueOnce(undefined);
    const event = await seedEvent('0xRetryWallet_Recover', '0xRetryTx_Recover');

    await pollOnce(TEST_CONFIG);             // attempt 1 → fail → retryCount=1
    await makeRetryEligible(event.id);
    await pollOnce(TEST_CONFIG);             // attempt 2 → success → DONE

    const row = await prisma.outbox.findUniqueOrThrow({ where: { id: event.id } });
    expect(row.status).toBe('DONE');
    expect(row.retryCount).toBe(1);
  });

});

// ═══════════════════════════════════════════════════════════════════════
// E2E FLOW — deposit via HTTP API → worker → DB state verified
// Row 6: status=DONE,    retryCount=0  (success)
// Row 7: status=PENDING, retryCount=1  (failure)
// ═══════════════════════════════════════════════════════════════════════

describe('Outbox worker — E2E full flow (API → worker → DB)', () => {

  // Row 6 in pgAdmin: status=DONE, retryCount=0
  it('DONE — deposit via API, worker processes it successfully', async () => {
    mockDispatch.mockResolvedValue(undefined);

    await request(app).post('/api/wallets').send({ address: '0xE2EWallet_Success' });
    const res = await request(app).post('/api/deposits').send({
      wallet_address:   '0xE2EWallet_Success',
      transaction_hash: '0xE2ETx_Success',
      amount:           2.5,
    });
    expect(res.status).toBe(201);

    const outboxId = res.body.data.outbox_event_id;

    // Starts as PENDING
    const before = await prisma.outbox.findUniqueOrThrow({ where: { id: outboxId } });
    expect(before.status).toBe('PENDING');

    await pollOnce(TEST_CONFIG); // worker processes it

    // Ends as DONE
    const after = await prisma.outbox.findUniqueOrThrow({ where: { id: outboxId } });
    expect(after.status).toBe('DONE');
    expect(after.retryCount).toBe(0);
  });

  // Row 7 in pgAdmin: status=PENDING, retryCount=1
  it('PENDING retryCount=1 — deposit via API, worker fails, retry scheduled', async () => {
    mockDispatch.mockRejectedValueOnce(new Error('callback server down'));

    await request(app).post('/api/wallets').send({ address: '0xE2EWallet_Fail' });
    const res = await request(app).post('/api/deposits').send({
      wallet_address:   '0xE2EWallet_Fail',
      transaction_hash: '0xE2ETx_Fail',
      amount:           1.0,
    });
    expect(res.status).toBe(201);

    const outboxId = res.body.data.outbox_event_id;
    await pollOnce(TEST_CONFIG); // worker fails → retry scheduled

    const after = await prisma.outbox.findUniqueOrThrow({ where: { id: outboxId } });
    expect(after.status).toBe('PENDING');
    expect(after.retryCount).toBe(1);
    expect(after.nextRetryAt).not.toBeNull();
  });

});
