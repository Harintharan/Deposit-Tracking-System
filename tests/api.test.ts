

import request from 'supertest';
import app from '../src/server';
import prisma from '../src/db/prisma.client';

const WALLET_ADDR = '0xTestWalletAddress123456789';
const TX_HASH     = '0xTestTransactionHash123456789';




afterAll(async () => {
  await prisma.$disconnect();
});



describe('POST /api/wallets — core flows', () => {
  it('201 — creates a wallet successfully', async () => {
    const res = await request(app)
      .post('/api/wallets')
      .send({ address: WALLET_ADDR });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.address).toBe(WALLET_ADDR);
  });

  it('409 — rejects duplicate wallet creation', async () => {
    const res = await request(app)
      .post('/api/wallets')
      .send({ address: WALLET_ADDR });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBe('DUPLICATE_WALLET');
  });
});



describe('POST /api/wallets — validation', () => {
  it('400 — missing address field', async () => {
    const res = await request(app)
      .post('/api/wallets')
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(res.body.details).toHaveProperty('address');
  });

  it('400 — address too short (under 10 chars)', async () => {
    const res = await request(app)
      .post('/api/wallets')
      .send({ address: '0xShort' }); 

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(res.body.details.address).toMatch(/at least 10/);
  });

  it('400 — address missing 0x prefix', async () => {
    const res = await request(app)
      .post('/api/wallets')
      .send({ address: 'AbCdEf1234567890AbCdEf' }); 

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(res.body.details.address).toMatch(/0x/);
  });

  it('400 — address too long (over 255 chars)', async () => {
    const res = await request(app)
      .post('/api/wallets')
      .send({ address: '0x' + 'a'.repeat(260) }); 

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(res.body.details.address).toMatch(/at most 255/);
  });
});



describe('POST /api/deposits — core flows', () => {
  it('201 — creates a deposit for a known wallet', async () => {
    const res = await request(app)
      .post('/api/deposits')
      .send({
        wallet_address:   WALLET_ADDR,
        transaction_hash: TX_HASH,
        amount:           1.5,
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.transaction).toBeDefined();
    expect(res.body.data.outbox_event_id).toBeDefined();
  });

  it('409 — rejects duplicate transaction hash (idempotency)', async () => {
    const res = await request(app)
      .post('/api/deposits')
      .send({
        wallet_address:   WALLET_ADDR,
        transaction_hash: TX_HASH,
        amount:           1.5,
      });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBe('DUPLICATE_TRANSACTION');
  });

  it('404 — rejects deposit for unknown wallet', async () => {
    const res = await request(app)
      .post('/api/deposits')
      .send({
        wallet_address:   '0xNonExistentWalletAddress999',
        transaction_hash: '0xUniqueHashForUnknownWallet',
        amount:           0.5,
      });

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBe('WALLET_NOT_FOUND');
  });
});



describe('POST /api/deposits — validation', () => {
  it('400 — missing all fields', async () => {
    const res = await request(app)
      .post('/api/deposits')
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
   
    expect(res.body.details).toHaveProperty('wallet_address');
    expect(res.body.details).toHaveProperty('transaction_hash');
    expect(res.body.details).toHaveProperty('amount');
  });

  it('400 — wallet_address missing 0x prefix', async () => {
    const res = await request(app)
      .post('/api/deposits')
      .send({
        wallet_address:   'NoPrefix1234567890',  
        transaction_hash: '0xValidHash1234567890',
        amount:           1.0,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(res.body.details.wallet_address).toMatch(/0x/);
  });

  it('400 — transaction_hash missing 0x prefix', async () => {
    const res = await request(app)
      .post('/api/deposits')
      .send({
        wallet_address:   '0xValidWallet1234567890',
        transaction_hash: 'NoPrefix1234567890',  
        amount:           1.0,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(res.body.details.transaction_hash).toMatch(/0x/);
  });

  it('400 — negative amount', async () => {
    const res = await request(app)
      .post('/api/deposits')
      .send({
        wallet_address:   '0xValidWallet1234567890',
        transaction_hash: '0xValidHash1234567890',
        amount:           -50,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(res.body.details.amount).toMatch(/greater than 0/);
  });

  it('400 — zero amount', async () => {
    const res = await request(app)
      .post('/api/deposits')
      .send({
        wallet_address:   '0xValidWallet1234567890',
        transaction_hash: '0xValidHash1234567890',
        amount:           0,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(res.body.details.amount).toMatch(/greater than 0/);
  });

  it('400 — amount as string instead of number', async () => {
    const res = await request(app)
      .post('/api/deposits')
      .send({
        wallet_address:   '0xValidWallet1234567890',
        transaction_hash: '0xValidHash1234567890',
        amount:           'one',   
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(res.body.details.amount).toMatch(/must be a number/);
  });
});
