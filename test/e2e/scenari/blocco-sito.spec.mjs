// Blocco con impronta, volto o PIN anche sul sito (passkey del dispositivo, blocco.js).
// Chromium ha un autenticatore virtuale (WebAuthn via CDP) che fa la parte dell'impronta.
import { test as base, expect } from '@playwright/test';
import { azzera, accedi } from '../aiuti.mjs';

const test = base.extend({
  page: async ({ page }, use) => {
    page.errori = [];
    page.on('pageerror', e => page.errori.push(e.message));
    page.on('dialog', d => d.accept().catch(() => {}));
    await use(page);
    expect(page.errori, 'errori JavaScript nella pagina').toEqual([]);
  },
});

// Le passkey vogliono un nome di dominio, non un indirizzo IP: qui il sito si apre da localhost.
test.use({ baseURL: 'http://localhost:8765' });

async function impronta(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: {
    protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true,
    isUserVerified: true, automaticPresenceSimulation: true } });
  return { cdp, authenticatorId };
}
const apriSicurezza = page => page.evaluate(() => openModal('modalImpostazioni'));
const coperto = page => page.locator('#blocco').evaluate(el => el.classList.contains('on'));

test('[BLW-01] si attiva dal sito, alla riapertura chiede lo sblocco, e si spegne', async ({ page }) => {
  const { cdp, authenticatorId } = await impronta(page);
  await azzera();
  await accedi(page);
  await apriSicurezza(page);
  await expect(page.locator('#titoloBlocco')).toHaveText('Blocca con impronta o volto');
  await expect(page.locator('#swBlocco')).toBeEnabled();
  await page.locator('#rigaBlocco').click();
  await expect(page.locator('#swBlocco')).toBeChecked();
  expect(await page.evaluate(() => [localStorage.getItem('farm_blocco'), !!localStorage.getItem('farm_blocco_web')])).toEqual(['1', true]);
  await expect(page.locator('#rigaAttesa')).toBeVisible();

  await page.reload();
  await expect.poll(() => coperto(page)).toBe(true);
  // Senza la verifica della persona non si apre.
  await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: false });
  await page.locator('#btnSblocca').click();
  await page.waitForTimeout(1500);
  expect(await coperto(page)).toBe(true);
  await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: true });
  await page.locator('#btnSblocca').click();
  await expect.poll(() => coperto(page)).toBe(false);

  await apriSicurezza(page);
  await expect(page.locator('#swBlocco')).toBeChecked();
  await page.locator('#rigaBlocco').click();
  await expect(page.locator('#swBlocco')).not.toBeChecked();
  expect(await page.evaluate(() => [localStorage.getItem('farm_blocco'), localStorage.getItem('farm_blocco_web')])).toEqual([null, null]);
  await page.reload();
  await page.waitForTimeout(1000);
  expect(await coperto(page)).toBe(false);
});

test('[BLW-02] senza impronta, volto o PIN sul dispositivo l\'interruttore resta spento', async ({ page }) => {
  await page.addInitScript(() => { if (window.PublicKeyCredential) PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => false; });
  await azzera();
  await accedi(page);
  await apriSicurezza(page);
  await expect(page.locator('#swBlocco')).toBeDisabled();
  await expect(page.locator('#subBlocco')).toContainText('non lo permette');
});
