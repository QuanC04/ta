/** The only account: whoever knows APP_PASSWORD. */
export interface Owner {
  id: 'owner';
}

export const OWNER: Owner = { id: 'owner' };

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: Owner;
    // Tokens last long and there is no refresh: the app asks for the password again when one expires.
    refreshTokens: false;
  }
}
