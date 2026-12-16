import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import type { TokenService } from '@nestjs/authentication';
import { ConfigService } from '@nestjs/config';
import { AuthSettings } from './auth-settings.js';
import { AuthService } from './auth.service.js';

function setup(settings: Record<string, string>) {
  const tokens = { issue: vi.fn().mockResolvedValue({ accessToken: 'jwt', expiresIn: 3600 }) };
  const service = new AuthService(new AuthSettings(new ConfigService(settings)), tokens as unknown as TokenService);
  return { tokens, service };
}

const lockedSettings = { APP_PASSWORD: 'a long password', AUTH_SECRET: 's'.repeat(32) };

describe('AuthService', () => {
  it('gives a token for the owner for the right password', async () => {
    const { tokens, service } = setup(lockedSettings);

    await expect(service.login('a long password')).resolves.toEqual({ accessToken: 'jwt', expiresIn: 3600 });
    expect(tokens.issue).toHaveBeenCalledWith('owner', { method: 'password' });
  });

  it('answers 401 for a wrong password, also one of another length', async () => {
    const { tokens, service } = setup(lockedSettings);

    await expect(service.login('a long passworD')).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(service.login('x')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(tokens.issue).not.toHaveBeenCalled();
  });

  it('answers 400 on an open backend: there is nothing to sign in to', async () => {
    const { tokens, service } = setup({});

    await expect(service.login('anything')).rejects.toBeInstanceOf(BadRequestException);
    expect(tokens.issue).not.toHaveBeenCalled();
  });
});
