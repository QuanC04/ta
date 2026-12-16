import { containing } from './transcripts.repository.js';

describe('containing', () => {
  it('finds the text anywhere in a line', () => {
    expect(containing('ticket')).toBe('%ticket%');
  });

  it('takes % and _ (and the escape itself) literally', () => {
    expect(containing('50%_off\\')).toBe('%50\\%\\_off\\\\%');
  });
});
