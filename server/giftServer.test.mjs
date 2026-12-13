import { generateKeyPairSync } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseGiftSite, signGiftToken } from './giftSignatures.mjs';
import { createGiftServer } from './giftServer.mjs';

describe('gift delivery authorization', () => {
  it('requires a site-bound signature for the document and a valid cookie for its assets', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'christmas-gift-test-'));
    const keys = generateKeyPairSync('ed25519');
    const otherKeys = generateKeyPairSync('ed25519');
    const site = parseGiftSite('https://gifts.example.test/');
    let server;
    try {
      await mkdir(join(directory, 'assets'));
      await mkdir(join(directory, 'scenes'));
      const scenes = ['cabin-light.png'];
      const models = new Map([
        ['crown.glb', 'model/gltf-binary'],
        ['window.ktx2', 'image/ktx2'],
      ]);
      for (const name of models.keys()) await writeFile(join(directory, 'scenes', name), name);
      for (const name of scenes) await writeFile(join(directory, 'scenes', name), name);
      await writeFile(join(directory, 'index.html'), '<!doctype html><title>Gift</title>');
      await writeFile(join(directory, 'assets', 'sample.wasm'), 'z'.repeat(4096));
      await writeFile(join(directory, 'assets', 'gift.js'), 'export const gift = true;');
      server = createGiftServer({ directory, site, publicKey: keys.publicKey });
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const origin = `http://127.0.0.1:${server.address().port}`;
      const request = (path, options = {}) =>
        new Promise((resolve, reject) => {
          httpRequest(
            origin + path,
            {
              ...options,
              headers: { Host: site.host, ...options.headers },
            },
            (response) => {
              const chunks = [];
              response.on('data', (chunk) => chunks.push(chunk));
              response.on('error', reject);
              response.on('end', () => {
                const headers = new Headers();
                for (const [name, values] of Object.entries(response.headers)) {
                  for (const value of Array.isArray(values) ? values : [values]) headers.append(name, value);
                }
                resolve(new Response(Buffer.concat(chunks), { status: response.statusCode, headers }));
              });
            }
          )
            .on('error', reject)
            .end();
        });
      const token = 'Z2lmdC1wYXlsb2Fk';
      const signature = signGiftToken(site, token, keys.privateKey);
      const good = `/?g=${token}&sig=${signature}`;
      const wrongSite = signGiftToken(parseGiftSite('https://other.example.test/'), token, keys.privateKey);
      const wrongKey = signGiftToken(site, token, otherKeys.privateKey);
      for (const path of [
        '/',
        `/#g=${token}`,
        `/?g=${token}`,
        `/?g=${token}&sig=${wrongSite}`,
        `/?g=${token}&sig=${wrongKey}`,
        `/?g=${token}a&sig=${signature}`,
        `${good}&g=${token}`,
        `${good}&to=Someone`,
        `/index.html?g=${token}&sig=${signature}`,
        '/assets/gift.js',
      ])
        expect((await request(path)).status, path).toBe(403);
      expect((await request(good, { headers: { Host: 'wrong.example.test' } })).status).toBe(403);

      const received = await request(good);
      expect(received.status).toBe(200);
      expect(await received.text()).toContain('<title>Gift</title>');
      const sessionCookie = received.headers.get('set-cookie');
      expect(sessionCookie).toContain('HttpOnly; SameSite=Lax');
      expect(sessionCookie).toContain('Secure');
      expect(received.headers.get('cache-control')).toBe('private, no-store');
      expect(received.headers.get('referrer-policy')).toBe('no-referrer');
      const headers = { Cookie: sessionCookie.split(';', 1)[0] };
      for (const [name, type] of models) {
        const path = '/scenes/' + name;
        expect((await request(path)).status).toBe(403);
        const model = await request(path, { headers });
        expect(model.status).toBe(200);
        expect(model.headers.get('content-type')).toBe(type);
        expect(await model.text()).toBe(name);
      }
      const wasm = await request('/assets/sample.wasm', {
        headers: { ...headers, 'Accept-Encoding': 'gzip, br' },
      });
      expect(wasm.headers.get('content-encoding')).toBe('br');
      expect(wasm.headers.get('vary')).toBe('Accept-Encoding');
      expect(Number(wasm.headers.get('content-length'))).toBeLessThan(4096);
      const raw = await request('/assets/sample.wasm', {
        headers: { ...headers, 'Accept-Encoding': 'br;q=0' },
      });
      expect((await raw.text()).length).toBe(4096);
      expect((await request('/assets/sample.wasm')).status).toBe(403);
      const assets = await request('/assets/gift.js', { headers });
      expect(assets.status).toBe(200);
      expect(await assets.text()).toBe('export const gift = true;');
      expect(
        (await request('/assets/gift.js', { headers, method: 'HEAD' })).headers.get('content-length')
      ).toBe('25');
      for (const name of scenes) {
        const path = '/scenes/' + name;
        expect((await request(path)).status).toBe(403);
        const image = await request(path, { headers });
        expect(image.status).toBe(200);
        expect(image.headers.get('content-type')).toBe(name.endsWith('.jpg') ? 'image/jpeg' : 'image/png');
        expect(await image.text()).toBe(name);
      }
      expect((await request('/scenes/missing.png', { headers })).status).toBe(404);
      expect((await request('/', { headers })).status).toBe(403);
      expect((await request('/studio/', { headers })).status).toBe(403);
    } finally {
      if (server?.listening) await new Promise((resolve) => server.close(resolve));
      await rm(directory, { recursive: true, force: true });
    }
  });
});
